import { create } from 'zustand';
import { loadDraft, saveDraft } from '../io/autosave';
import { decodeDesignFromHash } from '../io/urlShare';
import { computeAutoLayout } from '../layout/autoLayout';
import type {
  ComponentType,
  ConnectionProtocol,
  Diagnostic,
  GroupLayout,
  LayoutDirection,
  SysDesignConnection,
  SysDesignDocument,
  SysDesignGroup,
} from '../schema/types';
import { parseYamlDocument, patchYamlSource } from '../schema/yamlSync';
import { DEFAULT_TEMPLATE } from '../templates';
import {
  extractClipboardPayload,
  mergeLayoutForCodeSync,
  mutateAddConnection,
  mutateAddGroup,
  mutateAddNode,
  mutateDeleteConnections,
  mutateDeleteGroup,
  mutateDeleteNodes,
  mutatePasteClipboard,
  mutateResizeGroup,
  mutateUpdateConnection,
  mutateUpdateGroup,
  mutateUpdateNode,
  mutateUpdatePositions,
  type ClipboardPayload,
  type NodeUpdatePatch,
  type PositionUpdate,
} from './designMutations';

export const MAX_HISTORY_ENTRIES = 50;
export const DEFAULT_FILE_NAME = 'e_commerce_system.sysdesign.yaml';

export type SelectionState = {
  type: 'node' | 'edge' | 'group';
  id: string;
} | null;

export type BootSource = 'url_hash' | 'local_draft' | 'default_template';

export interface HistoryEntry {
  document: SysDesignDocument;
  yamlSource: string;
}

export interface SyncConflict {
  pendingDoc: SysDesignDocument;
  description: string;
}

interface BootResolution {
  document: SysDesignDocument;
  yamlSource: string;
  diagnostics: Diagnostic[];
  fileName: string;
  bootSource: BootSource;
}

function parseDefaultTemplate(): { document: SysDesignDocument; yamlSource: string; diagnostics: Diagnostic[] } {
  const parsed = parseYamlDocument(DEFAULT_TEMPLATE.yaml);
  if (!parsed.document) {
    throw new Error('Built-in default template failed validation.');
  }
  return {
    document: parsed.document,
    yamlSource: DEFAULT_TEMPLATE.yaml,
    diagnostics: parsed.diagnostics,
  };
}

export function resolveBootDocument(hashOverride?: string): BootResolution {
  const hash =
    hashOverride !== undefined
      ? hashOverride
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  // 1. URL #design= hash has highest priority
  const decodedHashYaml = decodeDesignFromHash(hash);
  if (decodedHashYaml !== null) {
    const parsed = parseYamlDocument(decodedHashYaml);
    if (parsed.document) {
      return {
        document: parsed.document,
        yamlSource: decodedHashYaml,
        diagnostics: parsed.diagnostics,
        fileName: `${toSlug(parsed.document.system.name)}.sysdesign.yaml`,
        bootSource: 'url_hash',
      };
    }
  }

  // 2. localStorage draft is second priority
  const draft = loadDraft();
  if (draft !== null) {
    const parsed = parseYamlDocument(draft.yaml);
    if (parsed.document) {
      return {
        document: parsed.document,
        yamlSource: draft.yaml,
        diagnostics: parsed.diagnostics,
        fileName: draft.fileName,
        bootSource: 'local_draft',
      };
    }
  }

  // 3. Fallback to built-in E-Commerce template
  const fallback = parseDefaultTemplate();
  return {
    ...fallback,
    fileName: DEFAULT_FILE_NAME,
    bootSource: 'default_template',
  };
}

function toSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug.length > 0 ? slug : 'architecture';
}

function pushHistory(past: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = [...past, entry];
  if (next.length > MAX_HISTORY_ENTRIES) {
    return next.slice(next.length - MAX_HISTORY_ENTRIES);
  }
  return next;
}

export interface DesignState {
  document: SysDesignDocument;
  yamlSource: string;
  lastGoodYamlSource: string;
  diagnostics: Diagnostic[];
  hasYamlErrors: boolean;
  past: HistoryEntry[];
  future: HistoryEntry[];
  dragStartSnapshot: HistoryEntry | null;
  selection: SelectionState;
  selectedNodeIds: string[];
  clipboard: ClipboardPayload | null;
  fileName: string;
  fileHandle: FileSystemFileHandle | null;
  isDirty: boolean;
  bootSource: BootSource;
  syncConflict: SyncConflict | null;

  initFromBoot: (options?: { hash?: string }) => void;
  setSelection: (selection: SelectionState) => void;
  setSelectedNodeIds: (nodeIds: string[]) => void;
  clearSelection: () => void;
  setFileMetadata: (fileName: string, fileHandle?: FileSystemFileHandle | null, isDirty?: boolean) => void;
  markSaved: (fileName?: string, fileHandle?: FileSystemFileHandle | null) => void;

  addNode: (type: ComponentType, position: { x: number; y: number }, groupId?: string) => string;
  addGroup: (position: { x: number; y: number }, label?: string) => string;
  updateNode: (nodeId: string, patch: NodeUpdatePatch) => void;
  updateGroup: (groupId: string, patch: Partial<Pick<SysDesignGroup, 'label' | 'color' | 'notes'>>) => void;
  resizeGroup: (groupId: string, bounds: GroupLayout) => void;
  addConnection: (from: string, to: string, protocol?: ConnectionProtocol, label?: string) => string | null;
  updateConnection: (
    connectionId: string,
    patch: Partial<Pick<SysDesignConnection, 'label' | 'protocol' | 'weight'>>,
  ) => void;
  deleteNodes: (nodeIds: string[]) => void;
  deleteConnections: (connectionIds: string[]) => void;
  deleteGroup: (groupId: string) => void;
  deleteSelection: () => void;

  copySelection: () => boolean;
  pasteClipboard: () => string[];
  duplicateSelection: () => string[];

  startNodeDrag: () => void;
  previewNodePositions: (updates: PositionUpdate[]) => void;
  commitNodeDrag: (finalUpdates?: PositionUpdate[]) => void;

  setYamlFromEditor: (yamlText: string) => void;
  resolveSyncConflict: (choice: 'revert_code' | 'overwrite_canvas') => void;
  loadDocumentFromYaml: (yamlText: string, fileName?: string, fileHandle?: FileSystemFileHandle | null) => boolean;
  applyAutoLayout: (direction?: LayoutDirection) => Promise<void>;

  undo: () => void;
  redo: () => void;
}

const initialBoot = resolveBootDocument();

export const useDesignStore = create<DesignState>((set, get) => {
  function commitCanvasMutation(nextDoc: SysDesignDocument, description: string, recordHistory = true): void {
    const state = get();
    if (nextDoc === state.document) {
      return;
    }

    if (state.hasYamlErrors) {
      set({ syncConflict: { pendingDoc: nextDoc, description } });
      return;
    }

    const nextYaml = patchYamlSource(state.yamlSource, nextDoc);
    const reparsed = parseYamlDocument(nextYaml);
    const resolvedDoc = reparsed.document ?? nextDoc;
    const nextPast = recordHistory
      ? pushHistory(state.past, { document: state.document, yamlSource: state.yamlSource })
      : state.past;

    saveDraft(nextYaml, state.fileName);

    set({
      document: resolvedDoc,
      yamlSource: nextYaml,
      lastGoodYamlSource: nextYaml,
      diagnostics: reparsed.diagnostics,
      hasYamlErrors: false,
      past: nextPast,
      future: [],
      isDirty: true,
      syncConflict: null,
    });
  }

  return {
    document: initialBoot.document,
    yamlSource: initialBoot.yamlSource,
    lastGoodYamlSource: initialBoot.yamlSource,
    diagnostics: initialBoot.diagnostics,
    hasYamlErrors: false,
    past: [],
    future: [],
    dragStartSnapshot: null,
    selection: null,
    selectedNodeIds: [],
    clipboard: null,
    fileName: initialBoot.fileName,
    fileHandle: null,
    isDirty: false,
    bootSource: initialBoot.bootSource,
    syncConflict: null,

    initFromBoot: (options) => {
      const resolved = resolveBootDocument(options?.hash);
      set({
        document: resolved.document,
        yamlSource: resolved.yamlSource,
        lastGoodYamlSource: resolved.yamlSource,
        diagnostics: resolved.diagnostics,
        hasYamlErrors: false,
        past: [],
        future: [],
        dragStartSnapshot: null,
        selection: null,
        selectedNodeIds: [],
        clipboard: null,
        fileName: resolved.fileName,
        fileHandle: null,
        isDirty: false,
        bootSource: resolved.bootSource,
        syncConflict: null,
      });
    },

    setSelection: (selection) =>
      set((state) => {
        if (
          state.selection === selection ||
          (state.selection !== null &&
            selection !== null &&
            state.selection.type === selection.type &&
            state.selection.id === selection.id)
        ) {
          return state;
        }
        return { selection };
      }),
    setSelectedNodeIds: (selectedNodeIds) =>
      set((state) => {
        if (
          state.selectedNodeIds.length === selectedNodeIds.length &&
          state.selectedNodeIds.every((id, idx) => id === selectedNodeIds[idx])
        ) {
          return state;
        }
        return { selectedNodeIds };
      }),
    clearSelection: () =>
      set((state) => {
        if (state.selection === null && state.selectedNodeIds.length === 0) {
          return state;
        }
        return { selection: null, selectedNodeIds: [] };
      }),

    setFileMetadata: (fileName, fileHandle, isDirty) =>
      set((state) => ({
        fileName,
        fileHandle: fileHandle !== undefined ? fileHandle : state.fileHandle,
        isDirty: isDirty !== undefined ? isDirty : state.isDirty,
      })),

    markSaved: (fileName, fileHandle) => {
      const state = get();
      const nextName = fileName ?? state.fileName;
      saveDraft(state.yamlSource, nextName);
      set({
        fileName: nextName,
        fileHandle: fileHandle !== undefined ? fileHandle : state.fileHandle,
        isDirty: false,
      });
    },

    addNode: (type, position, groupId) => {
      const { doc, nodeId } = mutateAddNode(get().document, type, position, groupId);
      commitCanvasMutation(doc, `Add ${type}`);
      if (!get().hasYamlErrors) {
        set({ selection: { type: 'node', id: nodeId } });
      }
      return nodeId;
    },

    addGroup: (position, label) => {
      const { doc, groupId } = mutateAddGroup(get().document, position, label);
      commitCanvasMutation(doc, 'Add group');
      if (!get().hasYamlErrors) {
        set({ selection: { type: 'group', id: groupId } });
      }
      return groupId;
    },

    updateNode: (nodeId, patch) => {
      const nextDoc = mutateUpdateNode(get().document, nodeId, patch);
      commitCanvasMutation(nextDoc, `Update node ${nodeId}`);
    },

    updateGroup: (groupId, patch) => {
      const nextDoc = mutateUpdateGroup(get().document, groupId, patch);
      commitCanvasMutation(nextDoc, `Update group ${groupId}`);
    },

    resizeGroup: (groupId, bounds) => {
      const nextDoc = mutateResizeGroup(get().document, groupId, bounds);
      commitCanvasMutation(nextDoc, `Resize group ${groupId}`);
    },

    addConnection: (from, to, protocol, label) => {
      const { doc, connectionId } = mutateAddConnection(get().document, from, to, protocol, label);
      if (connectionId === null) {
        return null;
      }
      commitCanvasMutation(doc, `Connect ${from} to ${to}`);
      if (!get().hasYamlErrors) {
        set({ selection: { type: 'edge', id: connectionId } });
      }
      return connectionId;
    },

    updateConnection: (connectionId, patch) => {
      const nextDoc = mutateUpdateConnection(get().document, connectionId, patch);
      commitCanvasMutation(nextDoc, `Update edge ${connectionId}`);
    },

    deleteNodes: (nodeIds) => {
      const state = get();
      const nextDoc = mutateDeleteNodes(state.document, nodeIds);
      commitCanvasMutation(nextDoc, 'Delete nodes');
      if (state.selection?.type === 'node' && nodeIds.includes(state.selection.id)) {
        set({ selection: null });
      }
    },

    deleteConnections: (connectionIds) => {
      const state = get();
      const nextDoc = mutateDeleteConnections(state.document, connectionIds);
      commitCanvasMutation(nextDoc, 'Delete edges');
      if (state.selection?.type === 'edge' && connectionIds.includes(state.selection.id)) {
        set({ selection: null });
      }
    },

    deleteGroup: (groupId) => {
      const state = get();
      const nextDoc = mutateDeleteGroup(state.document, groupId);
      commitCanvasMutation(nextDoc, `Ungroup ${groupId}`);
      if (state.selection?.type === 'group' && state.selection.id === groupId) {
        set({ selection: null });
      }
    },

    deleteSelection: () => {
      const state = get();
      if (state.selectedNodeIds.length > 0) {
        const groupIdSet = new Set(state.document.groups.map((g) => g.id));
        const groupIds = state.selectedNodeIds.filter((id) => groupIdSet.has(id));
        const nodeIds = state.selectedNodeIds.filter((id) => !groupIdSet.has(id));

        let nextDoc = state.document;
        for (const gid of groupIds) {
          nextDoc = mutateDeleteGroup(nextDoc, gid);
        }
        if (nodeIds.length > 0) {
          nextDoc = mutateDeleteNodes(nextDoc, nodeIds);
        }
        commitCanvasMutation(nextDoc, 'Delete selection');
        set({ selection: null, selectedNodeIds: [] });
        return;
      }

      const sel = state.selection;
      if (!sel) {
        return;
      }
      if (sel.type === 'node') {
        get().deleteNodes([sel.id]);
      } else if (sel.type === 'edge') {
        get().deleteConnections([sel.id]);
      } else {
        get().deleteGroup(sel.id);
      }
    },

    copySelection: () => {
      const state = get();
      const targetIds =
        state.selectedNodeIds.length > 0
          ? state.selectedNodeIds
          : state.selection?.type === 'node'
            ? [state.selection.id]
            : [];
      const payload = extractClipboardPayload(state.document, targetIds);
      if (!payload) {
        return false;
      }
      set({ clipboard: payload });
      return true;
    },

    pasteClipboard: () => {
      const state = get();
      if (!state.clipboard) {
        return [];
      }
      const nextStep = state.clipboard.pasteCount + 1;
      const { doc, pastedNodeIds } = mutatePasteClipboard(state.document, state.clipboard, nextStep);
      if (pastedNodeIds.length === 0) {
        return [];
      }
      commitCanvasMutation(doc, 'Paste nodes');
      if (!get().hasYamlErrors) {
        set({
          clipboard: { ...state.clipboard, pasteCount: nextStep },
          selection:
            pastedNodeIds.length === 1 && pastedNodeIds[0]
              ? { type: 'node', id: pastedNodeIds[0] }
              : null,
          selectedNodeIds: pastedNodeIds.length > 1 ? pastedNodeIds : [],
        });
      }
      return pastedNodeIds;
    },

    duplicateSelection: () => {
      const state = get();
      const targetIds =
        state.selectedNodeIds.length > 0
          ? state.selectedNodeIds
          : state.selection?.type === 'node'
            ? [state.selection.id]
            : [];
      const payload = extractClipboardPayload(state.document, targetIds);
      if (!payload) {
        return [];
      }
      const { doc, pastedNodeIds } = mutatePasteClipboard(state.document, payload, 1);
      if (pastedNodeIds.length === 0) {
        return [];
      }
      commitCanvasMutation(doc, 'Duplicate nodes');
      if (!get().hasYamlErrors) {
        set({
          selection:
            pastedNodeIds.length === 1 && pastedNodeIds[0]
              ? { type: 'node', id: pastedNodeIds[0] }
              : null,
          selectedNodeIds: pastedNodeIds.length > 1 ? pastedNodeIds : [],
        });
      }
      return pastedNodeIds;
    },

    startNodeDrag: () => {
      const state = get();
      if (state.dragStartSnapshot !== null) {
        return;
      }
      set({
        dragStartSnapshot: {
          document: state.document,
          yamlSource: state.yamlSource,
        },
      });
    },

    previewNodePositions: (updates) => {
      const state = get();
      if (state.hasYamlErrors) {
        return;
      }
      const nextDoc = mutateUpdatePositions(state.document, updates, false);
      if (nextDoc !== state.document) {
        set({ document: nextDoc });
      }
    },

    commitNodeDrag: (finalUpdates) => {
      const state = get();
      const startSnapshot = state.dragStartSnapshot;
      const baseDoc = finalUpdates
        ? mutateUpdatePositions(state.document, finalUpdates, true)
        : mutateUpdatePositions(
            state.document,
            [
              ...Object.entries(state.document.layout?.nodes ?? {}).map(([id, pos]) => ({
                id,
                x: pos.x,
                y: pos.y,
                isGroup: false,
              })),
              ...Object.entries(state.document.layout?.groups ?? {}).map(([id, box]) => ({
                id,
                x: box.x,
                y: box.y,
                isGroup: true,
              })),
            ],
            true,
          );

      if (state.hasYamlErrors) {
        set({
          dragStartSnapshot: null,
          syncConflict: { pendingDoc: baseDoc, description: 'Move nodes' },
        });
        return;
      }

      const referenceYaml = startSnapshot?.yamlSource ?? state.yamlSource;
      const nextYaml = patchYamlSource(referenceYaml, baseDoc);
      const changed = nextYaml !== referenceYaml;

      if (!changed) {
        set({ document: baseDoc, dragStartSnapshot: null });
        return;
      }

      const reparsed = parseYamlDocument(nextYaml);
      const resolvedDoc = reparsed.document ?? baseDoc;
      const nextPast = startSnapshot ? pushHistory(state.past, startSnapshot) : state.past;

      saveDraft(nextYaml, state.fileName);

      set({
        document: resolvedDoc,
        yamlSource: nextYaml,
        lastGoodYamlSource: nextYaml,
        diagnostics: reparsed.diagnostics,
        hasYamlErrors: false,
        past: nextPast,
        future: [],
        dragStartSnapshot: null,
        isDirty: true,
      });
    },

    setYamlFromEditor: (yamlText) => {
      const state = get();
      if (yamlText === state.yamlSource) {
        return;
      }

      const parsed = parseYamlDocument(yamlText);
      if (!parsed.document) {
        // Retain Last Known Good Document while exposing line diagnostics.
        set({
          yamlSource: yamlText,
          diagnostics: parsed.diagnostics,
          hasYamlErrors: true,
        });
        return;
      }

      const mergedDoc = mergeLayoutForCodeSync(state.document, parsed.document);
      const historyYaml = state.hasYamlErrors ? state.lastGoodYamlSource : state.yamlSource;
      const nextPast =
        yamlText === state.lastGoodYamlSource
          ? state.past
          : pushHistory(state.past, {
              document: state.document,
              yamlSource: historyYaml,
            });

      saveDraft(yamlText, state.fileName);

      set({
        document: mergedDoc,
        yamlSource: yamlText,
        lastGoodYamlSource: yamlText,
        diagnostics: parsed.diagnostics,
        hasYamlErrors: false,
        past: nextPast,
        future: [],
        isDirty: true,
        syncConflict: null,
      });
    },

    resolveSyncConflict: (choice) => {
      const state = get();
      if (!state.syncConflict) {
        return;
      }

      if (choice === 'revert_code') {
        const reparsed = parseYamlDocument(state.lastGoodYamlSource);
        set({
          yamlSource: state.lastGoodYamlSource,
          diagnostics: reparsed.diagnostics,
          hasYamlErrors: false,
          syncConflict: null,
        });
        return;
      }

      const pendingDoc = state.syncConflict.pendingDoc;
      const nextYaml = patchYamlSource(state.lastGoodYamlSource, pendingDoc);
      const reparsed = parseYamlDocument(nextYaml);
      const nextPast = pushHistory(state.past, {
        document: state.document,
        yamlSource: state.lastGoodYamlSource,
      });
      saveDraft(nextYaml, state.fileName);

      set({
        document: reparsed.document ?? pendingDoc,
        yamlSource: nextYaml,
        lastGoodYamlSource: nextYaml,
        diagnostics: reparsed.diagnostics,
        hasYamlErrors: false,
        past: nextPast,
        future: [],
        isDirty: true,
        syncConflict: null,
      });
    },

    loadDocumentFromYaml: (yamlText, fileName, fileHandle) => {
      const parsed = parseYamlDocument(yamlText);
      if (!parsed.document) {
        set({ diagnostics: parsed.diagnostics });
        return false;
      }

      const resolvedFileName = fileName ?? `${toSlug(parsed.document.system.name)}.sysdesign.yaml`;
      saveDraft(yamlText, resolvedFileName);

      set({
        document: parsed.document,
        yamlSource: yamlText,
        lastGoodYamlSource: yamlText,
        diagnostics: parsed.diagnostics,
        hasYamlErrors: false,
        past: [],
        future: [],
        dragStartSnapshot: null,
        selection: null,
        selectedNodeIds: [],
        fileName: resolvedFileName,
        fileHandle: fileHandle ?? null,
        isDirty: false,
        syncConflict: null,
      });
      return true;
    },

    applyAutoLayout: async (direction) => {
      const state = get();
      const layout = await computeAutoLayout(state.document, direction);
      const nextDoc: SysDesignDocument = {
        ...state.document,
        layout,
      };
      commitCanvasMutation(nextDoc, 'Apply Auto-Layout');
    },

    undo: () => {
      const state = get();
      if (state.past.length === 0) {
        return;
      }
      const previous = state.past[state.past.length - 1];
      if (!previous) {
        return;
      }
      const nextPast = state.past.slice(0, -1);
      const nextFuture = [
        { document: state.document, yamlSource: state.yamlSource },
        ...state.future,
      ].slice(0, MAX_HISTORY_ENTRIES);

      const reparsed = parseYamlDocument(previous.yamlSource);
      saveDraft(previous.yamlSource, state.fileName);

      set({
        document: previous.document,
        yamlSource: previous.yamlSource,
        lastGoodYamlSource: previous.yamlSource,
        diagnostics: reparsed.diagnostics,
        hasYamlErrors: false,
        past: nextPast,
        future: nextFuture,
        isDirty: true,
        syncConflict: null,
      });
    },

    redo: () => {
      const state = get();
      if (state.future.length === 0) {
        return;
      }
      const next = state.future[0];
      if (!next) {
        return;
      }
      const nextFuture = state.future.slice(1);
      const nextPast = pushHistory(state.past, {
        document: state.document,
        yamlSource: state.yamlSource,
      });

      const reparsed = parseYamlDocument(next.yamlSource);
      saveDraft(next.yamlSource, state.fileName);

      set({
        document: next.document,
        yamlSource: next.yamlSource,
        lastGoodYamlSource: next.yamlSource,
        diagnostics: reparsed.diagnostics,
        hasYamlErrors: false,
        past: nextPast,
        future: nextFuture,
        isDirty: true,
        syncConflict: null,
      });
    },
  };
});
