import { useEffect, useRef } from 'react';
import { useDesignStore } from '../store/useDesignStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { useUiStore } from '../store/useUiStore';

export interface UseShortcutsOptions {
  onSave: () => void | Promise<void>;
}

const EDITABLE_ANCESTOR_SELECTOR =
  '.cm-editor, [contenteditable="true"], input, textarea, select';

/**
 * Returns true when a keyboard event originates from a text input, select,
 * contenteditable surface, or the CodeMirror 6 YAML editor so global canvas
 * shortcuts never interfere with typing.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (target === null) {
    return false;
  }

  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  if (!element) {
    return false;
  }

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    return true;
  }

  if (element instanceof HTMLElement && element.isContentEditable) {
    return true;
  }

  const contentEditableAttr = element.getAttribute('contenteditable');
  if (contentEditableAttr === '' || contentEditableAttr === 'true') {
    return true;
  }

  return element.closest(EDITABLE_ANCESTOR_SELECTOR) !== null;
}

export function useShortcuts(options: UseShortcutsOptions): void {
  const onSaveRef = useRef(options.onSave);

  useEffect(() => {
    onSaveRef.current = options.onSave;
  }, [options.onSave]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableEventTarget(event.target)) {
        return;
      }

      const uiState = useUiStore.getState();

      if (uiState.activeModal !== null) {
        if (event.key === 'Escape') {
          event.preventDefault();
          uiState.setActiveModal(null);
        }
        return;
      }

      const isMod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const isDesignMode = uiState.mode === 'design';

      if (isMod && !event.altKey && key === 's') {
        event.preventDefault();
        void onSaveRef.current();
        return;
      }

      if (isMod && !event.altKey && !event.shiftKey && key === 'z') {
        event.preventDefault();
        if (isDesignMode) {
          useDesignStore.getState().undo();
        }
        return;
      }

      if (
        isMod &&
        !event.altKey &&
        ((event.shiftKey && key === 'z') || (!event.shiftKey && key === 'y'))
      ) {
        event.preventDefault();
        if (isDesignMode) {
          useDesignStore.getState().redo();
        }
        return;
      }

      if (isMod && !event.shiftKey && !event.altKey && key === 'c') {
        if (isDesignMode && useDesignStore.getState().copySelection()) {
          event.preventDefault();
        }
        return;
      }

      if (isMod && !event.shiftKey && !event.altKey && key === 'v') {
        const designState = useDesignStore.getState();
        if (isDesignMode && designState.clipboard !== null) {
          event.preventDefault();
          designState.pasteClipboard();
        }
        return;
      }

      if (isMod && !event.shiftKey && !event.altKey && key === 'd') {
        event.preventDefault();
        if (isDesignMode) {
          useDesignStore.getState().duplicateSelection();
        }
        return;
      }

      if (isMod && event.shiftKey && !event.altKey && key === 'l') {
        event.preventDefault();
        if (isDesignMode) {
          void useDesignStore.getState().applyAutoLayout();
        }
        return;
      }

      if (!isMod && !event.altKey && (event.key === 'Delete' || event.key === 'Backspace')) {
        const designState = useDesignStore.getState();
        if (
          isDesignMode &&
          (designState.selection !== null || designState.selectedNodeIds.length > 0)
        ) {
          event.preventDefault();
          designState.deleteSelection();
        }
        return;
      }

      if (
        !isMod &&
        !event.altKey &&
        !event.shiftKey &&
        (event.code === 'Space' || event.key === ' ')
      ) {
        if (uiState.mode === 'simulate') {
          event.preventDefault();
          useSimulationStore.getState().togglePlay();
        }
        return;
      }

      if (!isMod && !event.altKey && !event.shiftKey && key === 'f') {
        event.preventDefault();
        uiState.requestFitView();
        return;
      }

      if (!isMod && !event.altKey && !event.shiftKey && key === 'm') {
        event.preventDefault();
        uiState.toggleMode();
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        useDesignStore.getState().clearSelection();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
