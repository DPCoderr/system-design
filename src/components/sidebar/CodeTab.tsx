import { useEffect, useRef, useState } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { yaml } from '@codemirror/lang-yaml';
import { bracketMatching, foldGutter, foldKeymap, indentOnInput } from '@codemirror/language';
import { lintGutter, linter, setDiagnostics } from '@codemirror/lint';
import { Annotation, Compartment, EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { AlertTriangle, Check, Copy, Lock } from 'lucide-react';
import { parseYamlDocument } from '../../schema/yamlSync';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { jumpToDiagnostic, mapDiagnosticsToCodeMirror } from './codeDiagnostics';
import { codeEditorThemeExtensions } from './codeEditorTheme';

export const CODE_SYNC_DEBOUNCE_MS = 300;

const ExternalSyncAnnotation = Annotation.define<boolean>();

export function CodeTab() {
  const yamlSource = useDesignStore((s) => s.yamlSource);
  const nodeCount = useDesignStore((s) => s.document.nodes.length);
  const edgeCount = useDesignStore((s) => s.document.connections.length);
  const diagnostics = useDesignStore((s) => s.diagnostics);
  const hasYamlErrors = useDesignStore((s) => s.hasYamlErrors);
  const syncConflict = useDesignStore((s) => s.syncConflict);
  const setYamlFromEditor = useDesignStore((s) => s.setYamlFromEditor);
  const resolveSyncConflict = useDesignStore((s) => s.resolveSyncConflict);

  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const isReadOnly = mode === 'simulate';

  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const readOnlyCompartmentRef = useRef<Compartment>(new Compartment());
  const debounceTimerRef = useRef<number | null>(null);
  const pendingTextRef = useRef<string | null>(null);

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const initialYaml = useDesignStore.getState().yamlSource;
    const initialReadOnly = useUiStore.getState().mode === 'simulate';
    const readOnlyCompartment = readOnlyCompartmentRef.current;

    const yamlLinter = linter(
      (view) => {
        const parsed = parseYamlDocument(view.state.doc.toString());
        return mapDiagnosticsToCodeMirror(view.state.doc, parsed.diagnostics);
      },
      { delay: CODE_SYNC_DEBOUNCE_MS },
    );

    const updateListener = EditorView.updateListener.of((update) => {
      if (!update.docChanged) {
        return;
      }
      if (update.transactions.some((tr) => tr.annotation(ExternalSyncAnnotation))) {
        return;
      }

      const nextText = update.state.doc.toString();
      pendingTextRef.current = nextText;

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        const textToSync = pendingTextRef.current;
        pendingTextRef.current = null;
        if (textToSync !== null) {
          useDesignStore.getState().setYamlFromEditor(textToSync);
        }
      }, CODE_SYNC_DEBOUNCE_MS);
    });

    const state = EditorState.create({
      doc: initialYaml,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        foldGutter(),
        indentOnInput(),
        bracketMatching(),
        yaml(),
        lintGutter(),
        yamlLinter,
        keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
        readOnlyCompartment.of([
          EditorState.readOnly.of(initialReadOnly),
          EditorView.editable.of(!initialReadOnly),
        ]),
        EditorView.contentAttributes.of({ 'aria-label': 'YAML architecture editor' }),
        ...codeEditorThemeExtensions,
        updateListener,
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    const initialDiags = useDesignStore.getState().diagnostics;
    if (initialDiags.length > 0) {
      view.dispatch(setDiagnostics(view.state, mapDiagnosticsToCodeMirror(view.state.doc, initialDiags)));
    }

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      // Flush unsynced typing when switching tabs so recent edits are not dropped.
      if (pendingTextRef.current !== null) {
        const flushText = pendingTextRef.current;
        pendingTextRef.current = null;
        setYamlFromEditor(flushText);
      }
      view.destroy();
      viewRef.current = null;
    };
  }, [setYamlFromEditor]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }

    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure([
        EditorState.readOnly.of(isReadOnly),
        EditorView.editable.of(!isReadOnly),
      ]),
    });
  }, [isReadOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }

    const currentText = view.state.doc.toString();
    if (currentText === yamlSource) {
      return;
    }

    // Store updated externally (canvas edit, undo/redo, template load, or conflict resolution).
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingTextRef.current = null;

    const prevSelection = view.state.selection.main;
    const nextLength = yamlSource.length;
    const anchor = Math.min(prevSelection.anchor, nextLength);
    const head = Math.min(prevSelection.head, nextLength);

    view.dispatch({
      changes: { from: 0, to: currentText.length, insert: yamlSource },
      selection: { anchor, head },
      annotations: ExternalSyncAnnotation.of(true),
    });

    const latestDiags = useDesignStore.getState().diagnostics;
    view.dispatch(
      setDiagnostics(view.state, mapDiagnosticsToCodeMirror(view.state.doc, latestDiags)),
    );
  }, [yamlSource]);

  const handleCopy = async () => {
    const text = viewRef.current?.state.doc.toString() ?? yamlSource;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const errors = diagnostics.filter((d) => d.severity === 'error');
  const warnings = diagnostics.filter((d) => d.severity === 'warning');
  const primaryDiagnostic = errors[0] ?? warnings[0] ?? null;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
        <span className="text-[11px] text-text-secondary">
          Real-time two-way sync with canvas
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-[11px] font-medium text-text-primary transition-colors hover:border-accent-blue"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-status-healthy" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copy YAML
            </>
          )}
        </button>
      </div>

      {isReadOnly && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 border-b border-border-subtle bg-card/80 px-3 py-1.5 text-[11px] text-text-secondary"
        >
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3 w-3 text-status-warning" aria-hidden="true" />
            Read-only in Simulate mode
          </span>
          <button
            type="button"
            onClick={() => setMode('design')}
            className="rounded border border-accent-blue/60 bg-accent-blue/15 px-2 py-0.5 text-[11px] font-medium text-text-primary transition-colors hover:bg-accent-blue/25"
          >
            Switch to Design
          </button>
        </div>
      )}

      {syncConflict && (
        <div
          role="alert"
          className="flex flex-col gap-2 border-b border-status-warning/40 bg-status-warning/10 px-3 py-2 text-[11px] text-text-primary"
        >
          <div className="flex items-start gap-1.5">
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning"
              aria-hidden="true"
            />
            <span>
              Code has syntax errors. Canvas edit ({syncConflict.description}) will overwrite
              invalid text.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => resolveSyncConflict('revert_code')}
              className="rounded border border-border-subtle bg-card px-2 py-1 text-[11px] font-medium text-text-primary transition-colors hover:border-slate-400"
            >
              Revert Code
            </button>
            <button
              type="button"
              onClick={() => resolveSyncConflict('overwrite_canvas')}
              className="rounded border border-status-warning/60 bg-status-warning/20 px-2 py-1 text-[11px] font-medium text-status-warning transition-colors hover:bg-status-warning/30"
            >
              Apply Canvas Change
            </button>
          </div>
        </div>
      )}

      <div ref={hostRef} className="min-h-0 flex-1 overflow-hidden bg-canvas" />

      <div className="flex items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3 py-2 text-[11px]">
        <span className="shrink-0 font-mono text-text-secondary">
          {nodeCount} {nodeCount === 1 ? 'node' : 'nodes'}, {edgeCount}{' '}
          {edgeCount === 1 ? 'edge' : 'edges'}
        </span>

        {primaryDiagnostic ? (
          <button
            type="button"
            onClick={() => {
              if (viewRef.current) {
                jumpToDiagnostic(viewRef.current, primaryDiagnostic);
              }
            }}
            title={primaryDiagnostic.message}
            className={`min-w-0 truncate text-right font-medium underline-offset-2 hover:underline ${
              hasYamlErrors || primaryDiagnostic.severity === 'error'
                ? 'text-status-critical'
                : 'text-status-warning'
            }`}
          >
            Line {primaryDiagnostic.line}: {primaryDiagnostic.message}
            {errors.length > 1 ? ` (+${errors.length - 1} more)` : ''}
          </button>
        ) : (
          <span className="font-medium text-status-healthy">Valid YAML</span>
        )}
      </div>
    </div>
  );
}
