import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewportGuardBanner } from '../../src/components/toolbar/ViewportGuardBanner';
import { isEditableEventTarget, useShortcuts } from '../../src/hooks/useShortcuts';
import { isNarrowViewportWidth, useViewportGuard } from '../../src/hooks/useViewportGuard';
import { useDesignStore } from '../../src/store/useDesignStore';
import { useSimulationStore } from '../../src/store/useSimulationStore';
import { useUiStore } from '../../src/store/useUiStore';

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
}

function dispatchKeyDown(
  target: EventTarget,
  init: KeyboardEventInit,
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function ShortcutHarness({ onSave }: { onSave: () => void | Promise<void> }) {
  useShortcuts({ onSave });
  return (
    <div data-testid="canvas-surface">
      <input data-testid="text-input" />
      <textarea data-testid="text-area" />
      <select data-testid="select-input">
        <option value="a">A</option>
      </select>
      <div data-testid="contenteditable-box" contentEditable="true" suppressContentEditableWarning />
      <div className="cm-editor">
        <div className="cm-content" data-testid="cm-inner" tabIndex={0} />
      </div>
    </div>
  );
}

function ViewportGuardProbe() {
  const { isNarrowViewport, showBanner, dismissBanner } = useViewportGuard();
  return (
    <div>
      <span data-testid="is-narrow">{String(isNarrowViewport)}</span>
      <span data-testid="show-banner">{String(showBanner)}</span>
      <button type="button" onClick={dismissBanner}>
        Dismiss Probe
      </button>
    </div>
  );
}

describe('useShortcuts and isEditableEventTarget', () => {
  const originalApplyAutoLayout = useDesignStore.getState().applyAutoLayout;

  beforeEach(() => {
    localStorage.clear();
    setViewportWidth(1280);
    useDesignStore.getState().initFromBoot({ hash: '' });
    useDesignStore.setState({ applyAutoLayout: originalApplyAutoLayout });
    useSimulationStore.getState().reset();
    useUiStore.setState({
      mode: 'design',
      sidebarOpen: true,
      activeModal: null,
      viewportBannerDismissed: false,
      fitViewNonce: 0,
    });
  });

  afterEach(() => {
    useDesignStore.setState({ applyAutoLayout: originalApplyAutoLayout });
    vi.restoreAllMocks();
  });

  it('detects editable targets accurately', () => {
    render(<ShortcutHarness onSave={vi.fn()} />);

    expect(isEditableEventTarget(null)).toBe(false);
    expect(isEditableEventTarget(window)).toBe(false);
    expect(isEditableEventTarget(screen.getByTestId('canvas-surface'))).toBe(false);
    expect(isEditableEventTarget(screen.getByTestId('text-input'))).toBe(true);
    expect(isEditableEventTarget(screen.getByTestId('text-area'))).toBe(true);
    expect(isEditableEventTarget(screen.getByTestId('select-input'))).toBe(true);
    expect(isEditableEventTarget(screen.getByTestId('contenteditable-box'))).toBe(true);
    expect(isEditableEventTarget(screen.getByTestId('cm-inner'))).toBe(true);
  });

  it('triggers onSave for Ctrl+S and Cmd+S', () => {
    const onSave = vi.fn();
    render(<ShortcutHarness onSave={onSave} />);

    const ctrlEvent = dispatchKeyDown(window, { key: 's', ctrlKey: true });
    expect(ctrlEvent.defaultPrevented).toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);

    const cmdEvent = dispatchKeyDown(window, { key: 'S', metaKey: true });
    expect(cmdEvent.defaultPrevented).toBe(true);
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('supports undo (Ctrl+Z) and redo (Ctrl+Shift+Z and Ctrl+Y) in Design mode', () => {
    render(<ShortcutHarness onSave={vi.fn()} />);

    const initialCount = useDesignStore.getState().document.nodes.length;
    const addedId = useDesignStore.getState().addNode('cache', { x: 200, y: 200 });
    expect(useDesignStore.getState().document.nodes.length).toBe(initialCount + 1);

    const undoEvent = dispatchKeyDown(window, { key: 'z', ctrlKey: true });
    expect(undoEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.length).toBe(initialCount);

    const redoShiftZEvent = dispatchKeyDown(window, {
      key: 'Z',
      ctrlKey: true,
      shiftKey: true,
    });
    expect(redoShiftZEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.some((n) => n.id === addedId)).toBe(true);

    dispatchKeyDown(window, { key: 'z', metaKey: true });
    expect(useDesignStore.getState().document.nodes.length).toBe(initialCount);

    const redoYEvent = dispatchKeyDown(window, { key: 'y', ctrlKey: true });
    expect(redoYEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.some((n) => n.id === addedId)).toBe(true);
  });

  it('supports copy (Ctrl+C), paste (Ctrl+V), and duplicate (Ctrl+D) in Design mode', () => {
    render(<ShortcutHarness onSave={vi.fn()} />);

    // Nothing selected -> Ctrl+C must not preventDefault so normal text copy works
    const emptyCopyEvent = dispatchKeyDown(window, { key: 'c', ctrlKey: true });
    expect(emptyCopyEvent.defaultPrevented).toBe(false);
    expect(useDesignStore.getState().clipboard).toBeNull();

    // Empty clipboard -> Ctrl+V must not preventDefault
    const emptyPasteEvent = dispatchKeyDown(window, { key: 'v', ctrlKey: true });
    expect(emptyPasteEvent.defaultPrevented).toBe(false);

    const firstNode = useDesignStore.getState().document.nodes[0];
    if (!firstNode) {
      throw new Error('Expected at least one node in default template');
    }
    useDesignStore.getState().setSelection({ type: 'node', id: firstNode.id });
    const beforeCount = useDesignStore.getState().document.nodes.length;

    const copyEvent = dispatchKeyDown(window, { key: 'c', ctrlKey: true });
    expect(copyEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().clipboard).not.toBeNull();

    const pasteEvent = dispatchKeyDown(window, { key: 'v', ctrlKey: true });
    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.length).toBe(beforeCount + 1);

    const dupEvent = dispatchKeyDown(window, { key: 'd', ctrlKey: true });
    expect(dupEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.length).toBe(beforeCount + 2);
  });

  it('deletes selection with Delete and Backspace in Design mode', () => {
    render(<ShortcutHarness onSave={vi.fn()} />);

    // Without selection, Delete does not preventDefault
    const noSelEvent = dispatchKeyDown(window, { key: 'Delete' });
    expect(noSelEvent.defaultPrevented).toBe(false);

    const nodeA = useDesignStore.getState().addNode('cache', { x: 100, y: 100 });
    useDesignStore.getState().setSelection({ type: 'node', id: nodeA });
    const deleteEvent = dispatchKeyDown(window, { key: 'Delete' });
    expect(deleteEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.some((n) => n.id === nodeA)).toBe(false);

    const nodeB = useDesignStore.getState().addNode('cdn', { x: 140, y: 140 });
    useDesignStore.getState().setSelection({ type: 'node', id: nodeB });
    const backspaceEvent = dispatchKeyDown(window, { key: 'Backspace' });
    expect(backspaceEvent.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().document.nodes.some((n) => n.id === nodeB)).toBe(false);
  });

  it('toggles simulation play/pause on Space only in Simulate mode', () => {
    render(<ShortcutHarness onSave={vi.fn()} />);

    expect(useSimulationStore.getState().isPlaying).toBe(false);

    // Ignored in Design mode
    const designSpace = dispatchKeyDown(window, { key: ' ', code: 'Space' });
    expect(designSpace.defaultPrevented).toBe(false);
    expect(useSimulationStore.getState().isPlaying).toBe(false);

    // Active in Simulate mode
    useUiStore.getState().setMode('simulate');
    const simSpacePlay = dispatchKeyDown(window, { key: ' ', code: 'Space' });
    expect(simSpacePlay.defaultPrevented).toBe(true);
    expect(useSimulationStore.getState().isPlaying).toBe(true);

    const simSpacePause = dispatchKeyDown(window, { key: ' ', code: 'Space' });
    expect(simSpacePause.defaultPrevented).toBe(true);
    expect(useSimulationStore.getState().isPlaying).toBe(false);
  });

  it('supports F (fit view), Ctrl+Shift+L (auto-layout), and M (mode toggle)', () => {
    const autoLayoutSpy = vi.fn().mockResolvedValue(undefined);
    useDesignStore.setState({ applyAutoLayout: autoLayoutSpy });
    render(<ShortcutHarness onSave={vi.fn()} />);

    const fEvent = dispatchKeyDown(window, { key: 'f' });
    expect(fEvent.defaultPrevented).toBe(true);
    expect(useUiStore.getState().fitViewNonce).toBe(1);

    const layoutEvent = dispatchKeyDown(window, { key: 'L', ctrlKey: true, shiftKey: true });
    expect(layoutEvent.defaultPrevented).toBe(true);
    expect(autoLayoutSpy).toHaveBeenCalledTimes(1);

    const mEvent = dispatchKeyDown(window, { key: 'm' });
    expect(mEvent.defaultPrevented).toBe(true);
    expect(useUiStore.getState().mode).toBe('simulate');

    dispatchKeyDown(window, { key: 'M' });
    expect(useUiStore.getState().mode).toBe('design');
  });

  it('handles Escape by closing active modal first, then clearing selection', () => {
    const onSave = vi.fn();
    render(<ShortcutHarness onSave={onSave} />);

    const firstNode = useDesignStore.getState().document.nodes[0];
    if (!firstNode) {
      throw new Error('Expected at least one node in default template');
    }
    useDesignStore.getState().setSelection({ type: 'node', id: firstNode.id });
    useUiStore.getState().setActiveModal('templates');

    // Other shortcuts are ignored while a modal is open
    dispatchKeyDown(window, { key: 's', ctrlKey: true });
    dispatchKeyDown(window, { key: 'm' });
    expect(onSave).not.toHaveBeenCalled();
    expect(useUiStore.getState().mode).toBe('design');

    // First Escape closes modal without clearing selection
    const firstEsc = dispatchKeyDown(window, { key: 'Escape' });
    expect(firstEsc.defaultPrevented).toBe(true);
    expect(useUiStore.getState().activeModal).toBeNull();
    expect(useDesignStore.getState().selection).toEqual({ type: 'node', id: firstNode.id });

    // Second Escape clears selection
    const secondEsc = dispatchKeyDown(window, { key: 'Escape' });
    expect(secondEsc.defaultPrevented).toBe(true);
    expect(useDesignStore.getState().selection).toBeNull();
    expect(useDesignStore.getState().selectedNodeIds).toEqual([]);
  });

  it('ignores shortcuts dispatched from editable inputs and CodeMirror', () => {
    const onSave = vi.fn();
    render(<ShortcutHarness onSave={onSave} />);

    const targets = [
      screen.getByTestId('text-input'),
      screen.getByTestId('text-area'),
      screen.getByTestId('select-input'),
      screen.getByTestId('contenteditable-box'),
      screen.getByTestId('cm-inner'),
    ];

    for (const target of targets) {
      const mEvent = dispatchKeyDown(target, { key: 'm' });
      const fEvent = dispatchKeyDown(target, { key: 'f' });
      const saveEvent = dispatchKeyDown(target, { key: 's', ctrlKey: true });

      expect(mEvent.defaultPrevented).toBe(false);
      expect(fEvent.defaultPrevented).toBe(false);
      expect(saveEvent.defaultPrevented).toBe(false);
    }

    expect(onSave).not.toHaveBeenCalled();
    expect(useUiStore.getState().mode).toBe('design');
    expect(useUiStore.getState().fitViewNonce).toBe(0);
  });

  it('blocks structural editing shortcuts in Simulate mode', () => {
    const autoLayoutSpy = vi.fn().mockResolvedValue(undefined);
    useDesignStore.setState({ applyAutoLayout: autoLayoutSpy });
    render(<ShortcutHarness onSave={vi.fn()} />);

    const addedId = useDesignStore.getState().addNode('cache', { x: 120, y: 120 });
    useDesignStore.getState().setSelection({ type: 'node', id: addedId });
    useDesignStore.getState().copySelection();
    const countBefore = useDesignStore.getState().document.nodes.length;

    useUiStore.getState().setMode('simulate');

    dispatchKeyDown(window, { key: 'z', ctrlKey: true });
    dispatchKeyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    dispatchKeyDown(window, { key: 'y', ctrlKey: true });
    dispatchKeyDown(window, { key: 'd', ctrlKey: true });
    dispatchKeyDown(window, { key: 'v', ctrlKey: true });
    dispatchKeyDown(window, { key: 'Delete' });
    dispatchKeyDown(window, { key: 'Backspace' });
    dispatchKeyDown(window, { key: 'L', ctrlKey: true, shiftKey: true });

    expect(useDesignStore.getState().document.nodes.length).toBe(countBefore);
    expect(useDesignStore.getState().document.nodes.some((n) => n.id === addedId)).toBe(true);
    expect(autoLayoutSpy).not.toHaveBeenCalled();
  });
});

describe('useViewportGuard and ViewportGuardBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    setViewportWidth(1280);
    useUiStore.setState({
      mode: 'design',
      sidebarOpen: true,
      activeModal: null,
      viewportBannerDismissed: false,
      fitViewNonce: 0,
    });
  });

  it('evaluates desktop breakpoint boundaries cleanly', () => {
    expect(isNarrowViewportWidth(0)).toBe(false);
    expect(isNarrowViewportWidth(800)).toBe(true);
    expect(isNarrowViewportWidth(1023)).toBe(true);
    expect(isNarrowViewportWidth(1024)).toBe(false);
    expect(isNarrowViewportWidth(1280)).toBe(false);
  });

  it('hides ViewportGuardBanner at >= 1024px', () => {
    setViewportWidth(1280);
    render(<ViewportGuardBanner />);

    expect(screen.queryByTestId('viewport-guard-banner')).not.toBeInTheDocument();
    expect(useUiStore.getState().sidebarOpen).toBe(true);
  });

  it('shows ViewportGuardBanner at < 1024px, collapses sidebar by default, and supports dismissal', () => {
    setViewportWidth(800);
    render(<ViewportGuardBanner />);

    const banner = screen.getByTestId('viewport-guard-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute('role', 'status');
    expect(useUiStore.getState().sidebarOpen).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss desktop recommendation' }));

    expect(useUiStore.getState().viewportBannerDismissed).toBe(true);
    expect(screen.queryByTestId('viewport-guard-banner')).not.toBeInTheDocument();
  });

  it('collapses sidebar when resizing from desktop (1280px) to narrow (900px) without fighting manual reopen', () => {
    setViewportWidth(1280);
    render(<ViewportGuardProbe />);

    expect(screen.getByTestId('is-narrow')).toHaveTextContent('false');
    expect(screen.getByTestId('show-banner')).toHaveTextContent('false');
    expect(useUiStore.getState().sidebarOpen).toBe(true);

    // Resize from 1280 -> 900: transitions desktop -> narrow, collapses sidebar
    act(() => {
      setViewportWidth(900);
      window.dispatchEvent(new Event('resize'));
    });

    expect(screen.getByTestId('is-narrow')).toHaveTextContent('true');
    expect(screen.getByTestId('show-banner')).toHaveTextContent('true');
    expect(useUiStore.getState().sidebarOpen).toBe(false);

    // User manually reopens sidebar while still narrow -> subsequent narrow resize must not close it
    act(() => {
      useUiStore.getState().setSidebarOpen(true);
      setViewportWidth(820);
      window.dispatchEvent(new Event('resize'));
    });

    expect(useUiStore.getState().sidebarOpen).toBe(true);
    expect(screen.getByTestId('is-narrow')).toHaveTextContent('true');
  });
});
