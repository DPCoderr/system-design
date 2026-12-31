import { COMPONENT_METADATA, createDefaultNode, snapToGrid } from '../schema/defaults';
import type {
  ComponentType,
  ConnectionProtocol,
  GroupLayout,
  LayoutConfig,
  NodeLayout,
  SysDesignConnection,
  SysDesignDocument,
  SysDesignGroup,
  SysDesignNode,
} from '../schema/types';

const DEFAULT_GROUP_WIDTH = 320;
const DEFAULT_GROUP_HEIGHT = 240;
const GROUP_PAD_SIDE = 20;
const GROUP_PAD_TOP = 60;
const GROUP_PAD_BOTTOM = 20;

export function ensureLayout(doc: SysDesignDocument): LayoutConfig {
  return {
    direction: doc.layout?.direction ?? 'LR',
    nodes: { ...(doc.layout?.nodes ?? {}) },
    groups: { ...(doc.layout?.groups ?? {}) },
  };
}

export function generateUniqueId(prefix: string, doc: SysDesignDocument): string {
  const existing = new Set<string>([
    ...doc.nodes.map((n) => n.id),
    ...doc.groups.map((g) => g.id),
  ]);
  const cleanPrefix = prefix.toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/^[^a-z0-9]+/, 'n');
  if (!existing.has(cleanPrefix)) {
    return cleanPrefix;
  }
  let counter = 2;
  while (existing.has(`${cleanPrefix}_${counter}`)) {
    counter += 1;
  }
  return `${cleanPrefix}_${counter}`;
}

export function mutateAddNode(
  doc: SysDesignDocument,
  type: ComponentType,
  position: { x: number; y: number },
  groupId?: string,
): { doc: SysDesignDocument; nodeId: string } {
  const id = generateUniqueId(type, doc);
  const node = createDefaultNode(type, id);
  const layout = ensureLayout(doc);

  const validGroup =
    groupId !== undefined && doc.groups.some((g) => g.id === groupId) ? groupId : undefined;

  const createdNode: SysDesignNode =
    validGroup !== undefined ? { ...node, group: validGroup } : node;

  layout.nodes[id] = {
    x: snapToGrid(position.x),
    y: snapToGrid(position.y),
  };

  return {
    nodeId: id,
    doc: {
      ...doc,
      nodes: [...doc.nodes, createdNode],
      layout,
    },
  };
}

export function mutateAddGroup(
  doc: SysDesignDocument,
  position: { x: number; y: number },
  label = 'New Cluster',
): { doc: SysDesignDocument; groupId: string } {
  const id = generateUniqueId('group', doc);
  const layout = ensureLayout(doc);

  const newGroup: SysDesignGroup = {
    id,
    label,
    color: 'slate',
  };

  layout.groups[id] = {
    x: snapToGrid(position.x),
    y: snapToGrid(position.y),
    width: DEFAULT_GROUP_WIDTH,
    height: DEFAULT_GROUP_HEIGHT,
  };

  return {
    groupId: id,
    doc: {
      ...doc,
      groups: [...doc.groups, newGroup],
      layout,
    },
  };
}

export interface NodeUpdatePatch {
  label?: string;
  notes?: string | undefined;
  group?: string | undefined;
  config?: Record<string, unknown>;
}

export function mutateUpdateNode(
  doc: SysDesignDocument,
  nodeId: string,
  patch: NodeUpdatePatch,
): SysDesignDocument {
  const existing = doc.nodes.find((n) => n.id === nodeId);
  if (!existing) {
    return doc;
  }

  const layout = ensureLayout(doc);
  const hasGroupChange = 'group' in patch && patch.group !== existing.group;

  if (hasGroupChange) {
    const currentPos: NodeLayout = layout.nodes[nodeId] ?? { x: 40, y: 40 };
    let absX = currentPos.x;
    let absY = currentPos.y;

    if (existing.group !== undefined) {
      const oldBox = layout.groups[existing.group];
      if (oldBox) {
        absX = oldBox.x + currentPos.x;
        absY = oldBox.y + currentPos.y;
      }
    }

    if (patch.group !== undefined && doc.groups.some((g) => g.id === patch.group)) {
      const targetBox: GroupLayout = layout.groups[patch.group] ?? {
        x: 0,
        y: 0,
        width: DEFAULT_GROUP_WIDTH,
        height: DEFAULT_GROUP_HEIGHT,
      };
      const relX = Math.max(GROUP_PAD_SIDE, snapToGrid(absX - targetBox.x));
      const relY = Math.max(GROUP_PAD_TOP, snapToGrid(absY - targetBox.y));
      layout.nodes[nodeId] = { x: relX, y: relY };

      const nodeSize = COMPONENT_METADATA[existing.type].defaultSize;
      layout.groups[patch.group] = {
        ...targetBox,
        width: Math.max(targetBox.width, snapToGrid(relX + nodeSize.width + GROUP_PAD_SIDE)),
        height: Math.max(targetBox.height, snapToGrid(relY + nodeSize.height + GROUP_PAD_BOTTOM)),
      };
    } else {
      layout.nodes[nodeId] = { x: snapToGrid(absX), y: snapToGrid(absY) };
    }
  }

  const updatedNodes = doc.nodes.map((node): SysDesignNode => {
    if (node.id !== nodeId) {
      return node;
    }
    const nextLabel = patch.label !== undefined ? patch.label : node.label;
    const nextNotes = 'notes' in patch ? (patch.notes?.trim() ? patch.notes : undefined) : node.notes;
    const nextGroup =
      'group' in patch
        ? patch.group && doc.groups.some((g) => g.id === patch.group)
          ? patch.group
          : undefined
        : node.group;
    const nextConfig = patch.config ? { ...node.config, ...patch.config } : node.config;

    return {
      ...node,
      label: nextLabel,
      notes: nextNotes,
      group: nextGroup,
      config: nextConfig,
    } as SysDesignNode;
  });

  return {
    ...doc,
    nodes: updatedNodes,
    layout,
  };
}

export function mutateUpdateGroup(
  doc: SysDesignDocument,
  groupId: string,
  patch: Partial<Pick<SysDesignGroup, 'label' | 'color' | 'notes'>>,
): SysDesignDocument {
  if (!doc.groups.some((g) => g.id === groupId)) {
    return doc;
  }
  return {
    ...doc,
    groups: doc.groups.map((group) => {
      if (group.id !== groupId) {
        return group;
      }
      const nextNotes =
        'notes' in patch ? (patch.notes?.trim() ? patch.notes : undefined) : group.notes;
      return {
        ...group,
        label: patch.label !== undefined ? patch.label : group.label,
        color: patch.color !== undefined ? patch.color : group.color,
        notes: nextNotes,
      };
    }),
  };
}

export function mutateResizeGroup(
  doc: SysDesignDocument,
  groupId: string,
  bounds: GroupLayout,
): SysDesignDocument {
  if (!doc.groups.some((g) => g.id === groupId)) {
    return doc;
  }
  const layout = ensureLayout(doc);
  layout.groups[groupId] = {
    x: snapToGrid(bounds.x),
    y: snapToGrid(bounds.y),
    width: Math.max(160, snapToGrid(bounds.width)),
    height: Math.max(120, snapToGrid(bounds.height)),
  };
  return {
    ...doc,
    layout,
  };
}

export function mutateDeleteGroup(doc: SysDesignDocument, groupId: string): SysDesignDocument {
  if (!doc.groups.some((g) => g.id === groupId)) {
    return doc;
  }
  const layout = ensureLayout(doc);
  const groupBox = layout.groups[groupId] ?? { x: 0, y: 0, width: 0, height: 0 };

  const updatedNodes = doc.nodes.map((node): SysDesignNode => {
    if (node.group !== groupId) {
      return node;
    }
    const rel = layout.nodes[node.id] ?? { x: GROUP_PAD_SIDE, y: GROUP_PAD_TOP };
    layout.nodes[node.id] = {
      x: snapToGrid(groupBox.x + rel.x),
      y: snapToGrid(groupBox.y + rel.y),
    };
    const { group: _removed, ...rest } = node;
    void _removed;
    return rest as SysDesignNode;
  });

  delete layout.groups[groupId];

  return {
    ...doc,
    groups: doc.groups.filter((g) => g.id !== groupId),
    nodes: updatedNodes,
    layout,
  };
}

export function mutateDeleteNodes(doc: SysDesignDocument, nodeIds: string[]): SysDesignDocument {
  if (nodeIds.length === 0) {
    return doc;
  }
  const deletedIdSet = new Set(nodeIds);
  const deletedLabels = new Set(
    doc.nodes.filter((n) => deletedIdSet.has(n.id)).map((n) => n.label),
  );
  const layout = ensureLayout(doc);

  for (const id of deletedIdSet) {
    delete layout.nodes[id];
  }

  const remainingNodes = doc.nodes
    .filter((n) => !deletedIdSet.has(n.id))
    .map((node): SysDesignNode => {
      if (node.type !== 'api_gateway') {
        return node;
      }
      const filteredRoutes = node.config.routes.filter(
        (route) => !deletedIdSet.has(route.target) && !deletedLabels.has(route.target),
      );
      if (filteredRoutes.length === node.config.routes.length) {
        return node;
      }
      return {
        ...node,
        config: {
          ...node.config,
          routes: filteredRoutes,
        },
      };
    });

  const remainingConnections = doc.connections.filter(
    (conn) => !deletedIdSet.has(conn.from) && !deletedIdSet.has(conn.to),
  );

  return {
    ...doc,
    nodes: remainingNodes,
    connections: remainingConnections,
    layout,
  };
}

export function mutateAddConnection(
  doc: SysDesignDocument,
  from: string,
  to: string,
  protocol?: ConnectionProtocol,
  label?: string,
): { doc: SysDesignDocument; connectionId: string | null } {
  if (from === to) {
    return { doc, connectionId: null };
  }
  const sourceNode = doc.nodes.find((n) => n.id === from);
  const targetNode = doc.nodes.find((n) => n.id === to);
  if (!sourceNode || !targetNode) {
    return { doc, connectionId: null };
  }

  const existingIds = new Set(doc.connections.map((c) => c.id));
  const baseId = `${from}__${to}`;
  let id = baseId;
  let counter = 2;
  while (existingIds.has(id)) {
    id = `${baseId}_${counter}`;
    counter += 1;
  }

  const resolvedProtocol: ConnectionProtocol =
    protocol ??
    (sourceNode.type === 'message_queue'
      ? 'async'
      : COMPONENT_METADATA[targetNode.type].defaultProtocol);

  const connection: SysDesignConnection = {
    id,
    from,
    to,
    protocol: resolvedProtocol,
    weight: 1,
    ...(label ? { label } : {}),
  };

  return {
    connectionId: id,
    doc: {
      ...doc,
      connections: [...doc.connections, connection],
    },
  };
}

export function mutateUpdateConnection(
  doc: SysDesignDocument,
  connectionId: string,
  patch: Partial<Pick<SysDesignConnection, 'label' | 'protocol' | 'weight'>>,
): SysDesignDocument {
  if (!doc.connections.some((c) => c.id === connectionId)) {
    return doc;
  }
  return {
    ...doc,
    connections: doc.connections.map((conn) => {
      if (conn.id !== connectionId) {
        return conn;
      }
      const nextLabel =
        'label' in patch ? (patch.label?.trim() ? patch.label.trim() : undefined) : conn.label;
      return {
        ...conn,
        label: nextLabel,
        protocol: patch.protocol ?? conn.protocol,
        weight:
          patch.weight !== undefined && Number.isFinite(patch.weight) && patch.weight > 0
            ? patch.weight
            : conn.weight,
      };
    }),
  };
}

export function mutateDeleteConnections(
  doc: SysDesignDocument,
  connectionIds: string[],
): SysDesignDocument {
  if (connectionIds.length === 0) {
    return doc;
  }
  const deletedSet = new Set(connectionIds);
  return {
    ...doc,
    connections: doc.connections.filter((c) => !deletedSet.has(c.id)),
  };
}

export interface PositionUpdate {
  id: string;
  x: number;
  y: number;
  isGroup?: boolean;
}

export interface ClipboardNodeEntry {
  node: SysDesignNode;
  position: NodeLayout;
}

export interface ClipboardPayload {
  nodes: ClipboardNodeEntry[];
  connections: SysDesignConnection[];
  pasteCount: number;
}

function cloneNodeValue(node: SysDesignNode): SysDesignNode {
  return JSON.parse(JSON.stringify(node)) as SysDesignNode;
}

export function extractClipboardPayload(
  doc: SysDesignDocument,
  nodeIds: readonly string[],
): ClipboardPayload | null {
  const uniqueIds = new Set(nodeIds);
  const selectedNodes = doc.nodes.filter((n) => uniqueIds.has(n.id));
  if (selectedNodes.length === 0) {
    return null;
  }

  const validIds = new Set(selectedNodes.map((n) => n.id));
  const entries: ClipboardNodeEntry[] = selectedNodes.map((node) => {
    const pos = doc.layout?.nodes[node.id] ?? { x: 40, y: 40 };
    return {
      node: cloneNodeValue(node),
      position: { x: pos.x, y: pos.y },
    };
  });

  const internalConnections = doc.connections
    .filter((conn) => validIds.has(conn.from) && validIds.has(conn.to))
    .map((conn) => ({ ...conn }));

  return {
    nodes: entries,
    connections: internalConnections,
    pasteCount: 0,
  };
}

export function mutatePasteClipboard(
  doc: SysDesignDocument,
  clipboard: ClipboardPayload,
  offsetSteps = 1,
): { doc: SysDesignDocument; pastedNodeIds: string[] } {
  if (clipboard.nodes.length === 0) {
    return { doc, pastedNodeIds: [] };
  }

  const offset = snapToGrid(40 * Math.max(1, offsetSteps));
  const layout = ensureLayout(doc);
  const validGroups = new Set(doc.groups.map((g) => g.id));
  const existingIds = new Set<string>([
    ...doc.nodes.map((n) => n.id),
    ...doc.groups.map((g) => g.id),
  ]);

  const idMap = new Map<string, string>();
  const createdNodes: SysDesignNode[] = [];
  const pastedNodeIds: string[] = [];

  const nextUniqueId = (base: string): string => {
    const cleanPrefix = base
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/^[^a-z0-9]+/, 'n');
    let candidate = `${cleanPrefix}_copy`;
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
    let counter = 2;
    while (existingIds.has(`${cleanPrefix}_copy_${counter}`)) {
      counter += 1;
    }
    candidate = `${cleanPrefix}_copy_${counter}`;
    existingIds.add(candidate);
    return candidate;
  };

  for (const entry of clipboard.nodes) {
    const newId = nextUniqueId(entry.node.id);
    idMap.set(entry.node.id, newId);
  }

  for (const entry of clipboard.nodes) {
    const newId = idMap.get(entry.node.id)!;
    const cloned = cloneNodeValue(entry.node);
    const keepGroup = cloned.group !== undefined && validGroups.has(cloned.group);

    let nextNode: SysDesignNode;
    if (keepGroup) {
      nextNode = { ...cloned, id: newId };
    } else {
      const { group: _dropped, ...rest } = cloned;
      void _dropped;
      nextNode = { ...rest, id: newId } as SysDesignNode;
    }

    if (nextNode.type === 'api_gateway') {
      nextNode = {
        ...nextNode,
        config: {
          ...nextNode.config,
          routes: nextNode.config.routes.map((route) => ({
            ...route,
            target: idMap.get(route.target) ?? route.target,
          })),
        },
      };
    }

    const posX = snapToGrid(entry.position.x + offset);
    const posY = snapToGrid(entry.position.y + offset);
    layout.nodes[newId] = { x: posX, y: posY };

    if (keepGroup && nextNode.group !== undefined) {
      const box = layout.groups[nextNode.group];
      if (box) {
        const size = COMPONENT_METADATA[nextNode.type].defaultSize;
        layout.groups[nextNode.group] = {
          ...box,
          width: Math.max(box.width, snapToGrid(posX + size.width + GROUP_PAD_SIDE)),
          height: Math.max(box.height, snapToGrid(posY + size.height + GROUP_PAD_BOTTOM)),
        };
      }
    }

    createdNodes.push(nextNode);
    pastedNodeIds.push(newId);
  }

  const existingConnIds = new Set(doc.connections.map((c) => c.id));
  const createdConnections: SysDesignConnection[] = [];

  for (const conn of clipboard.connections) {
    const nextFrom = idMap.get(conn.from);
    const nextTo = idMap.get(conn.to);
    if (!nextFrom || !nextTo || nextFrom === nextTo) {
      continue;
    }
    const baseId = `${nextFrom}__${nextTo}`;
    let id = baseId;
    let counter = 2;
    while (existingConnIds.has(id)) {
      id = `${baseId}_${counter}`;
      counter += 1;
    }
    existingConnIds.add(id);
    createdConnections.push({
      ...conn,
      id,
      from: nextFrom,
      to: nextTo,
    });
  }

  return {
    pastedNodeIds,
    doc: {
      ...doc,
      nodes: [...doc.nodes, ...createdNodes],
      connections: [...doc.connections, ...createdConnections],
      layout,
    },
  };
}

export function mutateUpdatePositions(
  doc: SysDesignDocument,
  updates: PositionUpdate[],
  snap: boolean,
): SysDesignDocument {
  if (updates.length === 0) {
    return doc;
  }
  const layout = ensureLayout(doc);
  let changed = false;

  for (const update of updates) {
    const nextX = snap ? snapToGrid(update.x) : update.x;
    const nextY = snap ? snapToGrid(update.y) : update.y;
    if (update.isGroup) {
      const existing = layout.groups[update.id] ?? {
        x: 0,
        y: 0,
        width: DEFAULT_GROUP_WIDTH,
        height: DEFAULT_GROUP_HEIGHT,
      };
      if (existing.x !== nextX || existing.y !== nextY) {
        layout.groups[update.id] = { ...existing, x: nextX, y: nextY };
        changed = true;
      }
    } else {
      const existing = layout.nodes[update.id];
      if (!existing || existing.x !== nextX || existing.y !== nextY) {
        layout.nodes[update.id] = { x: nextX, y: nextY };
        changed = true;
      }
    }
  }

  return changed ? { ...doc, layout } : doc;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  const gap = 20;
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

function findNextFreeTopLevelPosition(
  occupied: Box[],
  width: number,
  height: number,
): { x: number; y: number } {
  const maxRight = occupied.reduce((acc, box) => Math.max(acc, box.x + box.width), 0);
  const startX = occupied.length === 0 ? 40 : snapToGrid(maxRight + 60);

  for (let row = 0; row < 20; row += 1) {
    const candidateY = snapToGrid(60 + row * (height + 40));
    const candidate: Box = { x: startX, y: candidateY, width, height };
    if (!occupied.some((box) => boxesOverlap(box, candidate))) {
      return { x: candidate.x, y: candidate.y };
    }
  }

  return { x: startX, y: 60 };
}

/**
 * Preserves existing layout positions when syncing Code -> Canvas and places
 * newly typed nodes or groups without layout entries on a clean 20px grid.
 */
export function mergeLayoutForCodeSync(
  prevDoc: SysDesignDocument,
  nextDoc: SysDesignDocument,
): SysDesignDocument {
  const direction = nextDoc.layout?.direction ?? prevDoc.layout?.direction ?? 'LR';
  const nextNodesLayout: Record<string, { x: number; y: number }> = {};
  const nextGroupsLayout: Record<string, GroupLayout> = {};
  const occupiedTopLevel: Box[] = [];

  for (const group of nextDoc.groups) {
    const explicit = nextDoc.layout?.groups[group.id];
    const previous = prevDoc.layout?.groups[group.id];
    if (explicit) {
      const box: GroupLayout = {
        x: snapToGrid(explicit.x),
        y: snapToGrid(explicit.y),
        width: snapToGrid(explicit.width),
        height: snapToGrid(explicit.height),
      };
      nextGroupsLayout[group.id] = box;
      occupiedTopLevel.push(box);
    } else if (previous) {
      nextGroupsLayout[group.id] = { ...previous };
      occupiedTopLevel.push({ ...previous });
    }
  }

  for (const group of nextDoc.groups) {
    if (nextGroupsLayout[group.id]) {
      continue;
    }
    const pos = findNextFreeTopLevelPosition(
      occupiedTopLevel,
      DEFAULT_GROUP_WIDTH,
      DEFAULT_GROUP_HEIGHT,
    );
    const box: GroupLayout = {
      x: pos.x,
      y: pos.y,
      width: DEFAULT_GROUP_WIDTH,
      height: DEFAULT_GROUP_HEIGHT,
    };
    nextGroupsLayout[group.id] = box;
    occupiedTopLevel.push(box);
  }

  for (const node of nextDoc.nodes) {
    const explicit = nextDoc.layout?.nodes[node.id];
    const previous = prevDoc.layout?.nodes[node.id];
    const prevNode = prevDoc.nodes.find((n) => n.id === node.id);
    const sameGroup = prevNode?.group === node.group;

    if (explicit) {
      const pos = { x: snapToGrid(explicit.x), y: snapToGrid(explicit.y) };
      nextNodesLayout[node.id] = pos;
      if (node.group === undefined) {
        const size = COMPONENT_METADATA[node.type].defaultSize;
        occupiedTopLevel.push({ x: pos.x, y: pos.y, width: size.width, height: size.height });
      }
    } else if (previous && sameGroup) {
      nextNodesLayout[node.id] = { ...previous };
      if (node.group === undefined) {
        const size = COMPONENT_METADATA[node.type].defaultSize;
        occupiedTopLevel.push({
          x: previous.x,
          y: previous.y,
          width: size.width,
          height: size.height,
        });
      }
    }
  }

  for (const node of nextDoc.nodes) {
    if (nextNodesLayout[node.id]) {
      continue;
    }
    const size = COMPONENT_METADATA[node.type].defaultSize;

    if (node.group !== undefined && nextGroupsLayout[node.group]) {
      const groupBox = nextGroupsLayout[node.group]!;
      const siblingBottom = nextDoc.nodes
        .filter((n) => n.group === node.group && nextNodesLayout[n.id])
        .reduce((acc, sibling) => {
          const siblingPos = nextNodesLayout[sibling.id]!;
          const siblingSize = COMPONENT_METADATA[sibling.type].defaultSize;
          return Math.max(acc, siblingPos.y + siblingSize.height);
        }, GROUP_PAD_TOP - 20);

      const relX = GROUP_PAD_SIDE;
      const relY = snapToGrid(siblingBottom + 20);
      nextNodesLayout[node.id] = { x: relX, y: relY };

      nextGroupsLayout[node.group] = {
        ...groupBox,
        width: Math.max(groupBox.width, snapToGrid(relX + size.width + GROUP_PAD_SIDE)),
        height: Math.max(groupBox.height, snapToGrid(relY + size.height + GROUP_PAD_BOTTOM)),
      };
    } else {
      const pos = findNextFreeTopLevelPosition(occupiedTopLevel, size.width, size.height);
      nextNodesLayout[node.id] = pos;
      occupiedTopLevel.push({ x: pos.x, y: pos.y, width: size.width, height: size.height });
    }
  }

  return {
    ...nextDoc,
    layout: {
      direction,
      nodes: nextNodesLayout,
      groups: nextGroupsLayout,
    },
  };
}
