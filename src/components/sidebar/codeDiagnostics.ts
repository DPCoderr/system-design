import type { Diagnostic as CmDiagnostic } from '@codemirror/lint';
import type { Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../schema/types';

function clampLine(doc: Text, rawLine: number): number {
  if (!Number.isFinite(rawLine) || rawLine < 1) {
    return 1;
  }
  return Math.min(Math.floor(rawLine), doc.lines);
}

/**
 * Converts 1-indexed schema/YAML diagnostics into CodeMirror character ranges.
 * Clamps out-of-bounds line and column numbers so malformed EOF errors never throw.
 */
export function mapDiagnosticsToCodeMirror(doc: Text, diagnostics: Diagnostic[]): CmDiagnostic[] {
  return diagnostics.map((diag) => {
    const lineNum = clampLine(doc, diag.line);
    const lineInfo = doc.line(lineNum);
    const colOffset = Math.max(0, Math.floor((diag.col || 1) - 1));
    const clampedFrom = Math.min(lineInfo.from + colOffset, lineInfo.to);

    let from = clampedFrom;
    let to = lineInfo.to;

    // If the diagnostic points at the end of a non-empty line, highlight the whole line.
    if (from === to && lineInfo.length > 0) {
      from = lineInfo.from;
    }

    // For completely empty lines, keep a zero-width marker within document bounds.
    if (to < from) {
      to = from;
    }

    return {
      from,
      to,
      severity: diag.severity,
      message: diag.message,
    };
  });
}

export function jumpToDiagnostic(view: EditorView, diagnostic: Diagnostic): void {
  const doc = view.state.doc;
  const lineNum = clampLine(doc, diagnostic.line);
  const lineInfo = doc.line(lineNum);
  const colOffset = Math.max(0, Math.floor((diagnostic.col || 1) - 1));
  const anchor = Math.min(lineInfo.from + colOffset, lineInfo.to);

  view.dispatch({
    selection: { anchor, head: lineInfo.to },
    effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
  });
  view.focus();
}
