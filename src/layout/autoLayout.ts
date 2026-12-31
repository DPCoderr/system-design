import type { ELK, ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';
import { COMPONENT_METADATA, GRID_SIZE, snapToGrid } from '../schema/defaults';
import type {
  GroupLayout,
  LayoutConfig,
  LayoutDirection,
  NodeLayout,
  SysDesignDocument,
  SysDesignNode,
} from '../schema/types';

const GROUP_PAD_TOP = 60;
const GROUP_PAD_SIDE = 20;
const GROUP_PAD_BOTTOM = 40;
const MIN_GROUP_WIDTH = 240;
const MIN_GROUP_HEIGHT = 140;
const NODE_SPACING = 80;
const GROUP_NODE_SPACING = 60;
const LAYER_SPACING = 140;
const LABELED_LAYER_SPACING = 180;

interface RectItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

let elkInstancePromise: Promise<ELK> | null = null;

async function getElk(): Promise<ELK> {
  if (!elkInstancePromise) {
    elkInstancePromise = import('elkjs/lib/elk.bundled.js').then(
      ({ default: ELKConstructor }) => new ELKConstructor(),
    );
  }
  return elkInstancePromise;
}

function rectsOverlap(a: RectItem, b: RectItem): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function resolveOverlaps(items: RectItem[], direction: LayoutDirection): void {
  const maxIterations = items.length * items.length + 10;
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    items.sort((a, b) => (direction === 'TB' ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y));

    for (let i = 0; i < items.length; i++) {
      const first = items[i];
      if (!first) continue;
      for (let j = i + 1; j < items.length; j++) {
        const second = items[j];
        if (!second || !rectsOverlap(first, second)) continue;
        if (direction === 'TB') {
          second.y = snapToGrid(first.y + first.height + GRID_SIZE);
        } else {
          second.x = snapToGrid(first.x + first.width + GRID_SIZE);
        }
        changed = true;
      }
    }
    if (!changed) break;
  }
}

function buildElkGraph(doc: SysDesignDocument, direction: LayoutDirection): ElkNode {
  const elkDirection = direction === 'TB' ? 'DOWN' : 'RIGHT';
  const hasLabeledEdges = doc.connections.some((conn) => Boolean(conn.label?.trim()));
  const layerSpacing = hasLabeledEdges ? LABELED_LAYER_SPACING : LAYER_SPACING;
  const groupMembers = new Map<string, SysDesignNode[]>(doc.groups.map((g) => [g.id, []]));
  const topLevelNodes: SysDesignNode[] = [];

  for (const node of doc.nodes) {
    const members = node.group !== undefined ? groupMembers.get(node.group) : undefined;
    if (members) {
      members.push(node);
    } else {
      topLevelNodes.push(node);
    }
  }

  const toElkLeaf = (node: SysDesignNode): ElkNode => ({
    id: node.id,
    ...COMPONENT_METADATA[node.type].defaultSize,
  });

  const children: ElkNode[] = topLevelNodes.map(toElkLeaf);

  for (const group of doc.groups) {
    const members = groupMembers.get(group.id) ?? [];
    const groupNode: ElkNode = {
      id: group.id,
      layoutOptions: {
        'elk.padding': `[top=${GROUP_PAD_TOP},left=${GROUP_PAD_SIDE},bottom=${GROUP_PAD_BOTTOM},right=${GROUP_PAD_SIDE}]`,
        'elk.direction': elkDirection,
        'elk.spacing.nodeNode': String(GROUP_NODE_SPACING),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(layerSpacing),
      },
      children: members.map(toElkLeaf),
    };
    if (members.length === 0) {
      groupNode.width = MIN_GROUP_WIDTH;
      groupNode.height = MIN_GROUP_HEIGHT;
    }
    children.push(groupNode);
  }

  const edges: ElkExtendedEdge[] = doc.connections.map((conn) => ({
    id: conn.id,
    sources: [conn.from],
    targets: [conn.to],
  }));

  return {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': elkDirection,
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': String(NODE_SPACING),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(layerSpacing),
      'elk.spacing.componentComponent': String(NODE_SPACING),
    },
    children,
    edges,
  };
}

export async function computeAutoLayout(
  doc: SysDesignDocument,
  direction?: LayoutDirection,
): Promise<LayoutConfig> {
  const resolvedDirection: LayoutDirection = direction ?? doc.layout?.direction ?? 'LR';

  if (doc.nodes.length === 0) {
    return { direction: resolvedDirection, nodes: {}, groups: {} };
  }

  const elk = await getElk();
  const laidOut = await elk.layout(buildElkGraph(doc, resolvedDirection));

  const nodeSizeById = new Map(doc.nodes.map((n) => [n.id, COMPONENT_METADATA[n.type].defaultSize]));
  const groupIdSet = new Set(doc.groups.map((g) => g.id));

  const nodeLayouts: Record<string, NodeLayout> = {};
  const groupLayouts: Record<string, GroupLayout> = {};
  const topLevelRects: RectItem[] = [];

  for (const child of laidOut.children ?? []) {
    if (groupIdSet.has(child.id)) {
      const childRects: RectItem[] = (child.children ?? []).map((member) => {
        const size = nodeSizeById.get(member.id) ?? { width: 180, height: 100 };
        return {
          id: member.id,
          x: snapToGrid(member.x ?? GROUP_PAD_SIDE),
          y: snapToGrid(member.y ?? GROUP_PAD_TOP),
          width: size.width,
          height: size.height,
        };
      });

      if (childRects.length > 0) {
        const minX = Math.min(...childRects.map((r) => r.x));
        const minY = Math.min(...childRects.map((r) => r.y));
        const shiftX = minX < GROUP_PAD_SIDE ? GROUP_PAD_SIDE - minX : 0;
        const shiftY = minY < GROUP_PAD_TOP ? GROUP_PAD_TOP - minY : 0;
        for (const rect of childRects) {
          rect.x = snapToGrid(rect.x + shiftX);
          rect.y = snapToGrid(rect.y + shiftY);
        }
        resolveOverlaps(childRects, resolvedDirection);
      }

      for (const rect of childRects) {
        nodeLayouts[rect.id] = { x: rect.x, y: rect.y };
      }

      const maxRight = childRects.reduce((max, r) => Math.max(max, r.x + r.width), 0);
      const maxBottom = childRects.reduce((max, r) => Math.max(max, r.y + r.height), 0);

      topLevelRects.push({
        id: child.id,
        x: snapToGrid(child.x ?? 0),
        y: snapToGrid(child.y ?? 0),
        width: Math.max(snapToGrid(child.width ?? MIN_GROUP_WIDTH), snapToGrid(maxRight + GROUP_PAD_SIDE), MIN_GROUP_WIDTH),
        height: Math.max(snapToGrid(child.height ?? MIN_GROUP_HEIGHT), snapToGrid(maxBottom + GROUP_PAD_BOTTOM), MIN_GROUP_HEIGHT),
      });
    } else {
      const size = nodeSizeById.get(child.id) ?? { width: 180, height: 100 };
      topLevelRects.push({
        id: child.id,
        x: snapToGrid(child.x ?? 0),
        y: snapToGrid(child.y ?? 0),
        width: size.width,
        height: size.height,
      });
    }
  }

  resolveOverlaps(topLevelRects, resolvedDirection);

  for (const rect of topLevelRects) {
    if (groupIdSet.has(rect.id)) {
      groupLayouts[rect.id] = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    } else {
      nodeLayouts[rect.id] = { x: rect.x, y: rect.y };
    }
  }

  return { direction: resolvedDirection, nodes: nodeLayouts, groups: groupLayouts };
}
