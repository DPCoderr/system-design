import { EditorState, Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeTab, CODE_SYNC_DEBOUNCE_MS } from '../../src/components/sidebar/CodeTab';
import { mapDiagnosticsToCodeMirror } from '../../src/components/sidebar/codeDiagnostics';
import { LeftSidebar } from '../../src/components/sidebar/LeftSidebar';
import { GRID_SIZE } from '../../src/schema/defaults';
import { useDesignStore } from '../../src/store/useDesignStore';
import { useUiStore } from '../../src/store/useUiStore';

const BASE_COMMENTED_YAML = `# Architecture comment
version: "1.0"
system:
  name: CodeTab Test System
nodes:
  - id: clients
    type: client
    label: Web Clients
  - id: api
    type: microservice
    label: Core API
connections:
  - from: clients
    to: api
    protocol: http
layout:
  direction: LR
  nodes:
    clients: { x: 40, y: 80 }
    api: { x: 260, y: 80 }
`;

function getCodeMirrorView(container: HTMLElement): EditorView {
  const cmEditor = container.querySelector('.cm-editor');
  if (!cmEditor) {
    throw new Error('Expected .cm-editor element in DOM');
  }
  const view = EditorView.findFromDOM(cmEditor as HTMLElement);
  if (!view) {
    throw new Error('Expected EditorView instance attached to .cm-editor');
  }
  return view;
}

function replaceEditorText(view: EditorView, nextText: string): void {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: nextText },
  });
}

describe('mapDiagnosticsToCodeMirror (T5.1)', () => {
  it('maps valid lines and safely clamps out-of-range or empty-line diagnostics', () => {
    const doc = Text.of(['version: "1.0"', 'nodes:', '', '  - id: bad']);

    const mapped = mapDiagnosticsToCodeMirror(doc, [
      { line: 4, col: 9, message: 'Invalid ID', severity: 'error' },
      { line: 3, col: 1, message: 'Empty line warning', severity: 'warning' },
      { line: 999, col: 50, message: 'EOF error', severity: 'error' },
      { line: 0, col: 0, message: 'Zero line', severity: 'error' },
    ]);

    expect(mapped).toHaveLength(4);
    expect(mapped[0]).toMatchObject({ severity: 'error', message: 'Invalid ID' });
    expect(mapped[0]!.from).toBeLessThan(mapped[0]!.to);
    expect(mapped[1]).toMatchObject({ severity: 'warning', message: 'Empty line warning' });
    expect(mapped[2]!.to).toBeLessThanOrEqual(doc.length);
    expect(mapped[3]!.from).toBe(0);
  });
});

describe('CodeTab CodeMirror 6 live two-way sync (T5.1)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    const loaded = useDesignStore.getState().loadDocumentFromYaml(BASE_COMMENTED_YAML, 'code.sysdesign.yaml');
    expect(loaded).toBe(true);
    useUiStore.setState({
      mode: 'design',
      sidebarOpen: true,
      sidebarTab: 'code',
      sidebarWidth: 320,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('syncs a newly typed YAML node to the canvas after 300ms debounce and assigns 20px-snapped layout', () => {
    const { container } = render(<CodeTab />);
    const view = getCodeMirrorView(container);

    const yamlWithNewNode = BASE_COMMENTED_YAML.replace(
      'connections:',
      `  - id: redis
    type: cache
    label: Redis Cache
connections:`,
    );

    act(() => {
      replaceEditorText(view, yamlWithNewNode);
    });

    // Before debounce completes, canvas still has 2 nodes.
    expect(useDesignStore.getState().document.nodes).toHaveLength(2);

    act(() => {
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });

    const state = useDesignStore.getState();
    expect(state.hasYamlErrors).toBe(false);
    expect(state.document.nodes.some((n) => n.id === 'redis')).toBe(true);
    expect(screen.getByText('3 nodes, 1 edge')).toBeInTheDocument();
    expect(screen.getByText('Valid YAML')).toBeInTheDocument();

    const redisPos = state.document.layout?.nodes['redis'];
    expect(redisPos).toBeDefined();
    expect(redisPos!.x % GRID_SIZE).toBe(0);
    expect(redisPos!.y % GRID_SIZE).toBe(0);
    // Existing node coordinates remain preserved.
    expect(state.document.layout?.nodes['clients']).toEqual({ x: 40, y: 80 });
    expect(state.document.layout?.nodes['api']).toEqual({ x: 260, y: 80 });
  });

  it('retains Last Known Good State on syntax error, shows clickable jump-to-line error, and recovers cleanly', () => {
    const { container } = render(<CodeTab />);
    const view = getCodeMirrorView(container);

    const brokenYaml = BASE_COMMENTED_YAML.replace('label: Core API', 'label: [unclosed');

    act(() => {
      replaceEditorText(view, brokenYaml);
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });

    const erroredState = useDesignStore.getState();
    expect(erroredState.hasYamlErrors).toBe(true);
    // Canvas stays on Last Known Good State (still 2 nodes, 1 edge).
    expect(erroredState.document.nodes).toHaveLength(2);

    const errorButton = screen.getByRole('button', { name: /Line \d+:/i });
    expect(errorButton).toBeInTheDocument();

    // Clicking the error button moves selection to the reported error line.
    fireEvent.click(errorButton);
    const errorLine = erroredState.diagnostics[0]!.line;
    const selectedLine = view.state.doc.lineAt(view.state.selection.main.anchor).number;
    expect(selectedLine).toBe(errorLine);

    // Fix the syntax error -> sync resumes immediately after debounce.
    const fixedYaml = BASE_COMMENTED_YAML.replace('label: Core API', 'label: Orders API');
    act(() => {
      replaceEditorText(view, fixedYaml);
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });

    const recovered = useDesignStore.getState();
    expect(recovered.hasYamlErrors).toBe(false);
    expect(recovered.document.nodes.find((n) => n.id === 'api')?.label).toBe('Orders API');
    expect(screen.getByText('Valid YAML')).toBeInTheDocument();

    // Undo after fixing must restore the last valid YAML, never the broken YAML text.
    act(() => {
      useDesignStore.getState().undo();
    });
    expect(useDesignStore.getState().hasYamlErrors).toBe(false);
    expect(useDesignStore.getState().yamlSource).toContain('label: Core API');
  });

  it('shows conflict banner on canvas edit during syntax error and preserves comments on Revert Code and Apply Canvas Change', () => {
    const { container } = render(<CodeTab />);
    const view = getCodeMirrorView(container);

    // 1. Introduce syntax error directly after boot (past is empty).
    act(() => {
      replaceEditorText(view, BASE_COMMENTED_YAML.replace('label: Core API', 'label: [broken'));
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });
    expect(useDesignStore.getState().hasYamlErrors).toBe(true);

    // 2. Edit canvas while YAML has errors -> triggers syncConflict banner.
    act(() => {
      useDesignStore.getState().updateNode('api', { label: 'Payments API' });
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Code has syntax errors/i);

    // 3. Click "Revert Code" -> restores last good YAML with original comments intact.
    fireEvent.click(screen.getByRole('button', { name: 'Revert Code' }));
    expect(useDesignStore.getState().hasYamlErrors).toBe(false);
    expect(useDesignStore.getState().syncConflict).toBeNull();
    expect(useDesignStore.getState().yamlSource).toContain('# Architecture comment');
    expect(useDesignStore.getState().yamlSource).toContain('label: Core API');
    expect(view.state.doc.toString()).toContain('label: Core API');

    // 4. Repeat conflict and click "Apply Canvas Change" -> applies canvas edit while preserving comments.
    act(() => {
      replaceEditorText(view, BASE_COMMENTED_YAML.replace('label: Core API', 'label: [broken2'));
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });
    act(() => {
      useDesignStore.getState().updateNode('api', { label: 'Billing API' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Canvas Change' }));

    const applied = useDesignStore.getState();
    expect(applied.hasYamlErrors).toBe(false);
    expect(applied.syncConflict).toBeNull();
    expect(applied.document.nodes.find((n) => n.id === 'api')?.label).toBe('Billing API');
    expect(applied.yamlSource).toContain('# Architecture comment');
    expect(view.state.doc.toString()).toContain('Billing API');
  });

  it('displays non-blocking cycle warnings in footer and syncs external canvas edits into CodeMirror', () => {
    const { container } = render(<CodeTab />);
    const view = getCodeMirrorView(container);

    const cyclicYaml = `${BASE_COMMENTED_YAML.replace(
      '    protocol: http',
      `    protocol: http
  - from: api
    to: clients
    protocol: http`,
    )}`;

    act(() => {
      replaceEditorText(view, cyclicYaml);
      vi.advanceTimersByTime(CODE_SYNC_DEBOUNCE_MS);
    });

    expect(useDesignStore.getState().hasYamlErrors).toBe(false);
    expect(useDesignStore.getState().document.connections).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Cycle detected/i })).toBeInTheDocument();

    // External canvas update updates CodeMirror without triggering a loop.
    act(() => {
      useDesignStore.getState().updateNode('clients', { label: 'Browser Users' });
    });
    expect(view.state.doc.toString()).toContain('Browser Users');
  });

  it('locks editor in Simulate mode and unlocks via Switch to Design button', () => {
    useUiStore.getState().setMode('simulate');
    const { container } = render(<CodeTab />);
    const view = getCodeMirrorView(container);

    expect(view.state.facet(EditorState.readOnly)).toBe(true);
    expect(screen.getByText('Read-only in Simulate mode')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Design' }));
    expect(useUiStore.getState().mode).toBe('design');
    expect(view.state.facet(EditorState.readOnly)).toBe(false);
  });

  it('flushes pending edits when switching sidebar tabs before debounce expires', () => {
    const { container } = render(<LeftSidebar />);
    const view = getCodeMirrorView(container);

    const edited = BASE_COMMENTED_YAML.replace('label: Core API', 'label: Flushed API');
    act(() => {
      replaceEditorText(view, edited);
    });

    // Switch to Components tab before 300ms has elapsed.
    fireEvent.click(screen.getByRole('tab', { name: 'Components' }));

    expect(useDesignStore.getState().document.nodes.find((n) => n.id === 'api')?.label).toBe(
      'Flushed API',
    );
  });
});
