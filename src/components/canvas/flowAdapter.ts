import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { COMPONENT_METADATA, snapToGrid } from '../../schema/defaults';
import type { SysDesignDocument } from '../../schema/types';
import type { SelectionState } from '../../store';
import { PROTOCOL_STYLES } from '../shared/componentMeta';
import type { ComponentFlowNode } from './ComponentNode';
import type { GroupFlowNode } from './GroupNode';
import type { ProtocolFlowEdge } from './ProtocolEdge';

export type CanvasFlowNode = GroupFlowNode | ComponentFlowNode;

export function buildFlowNodes(
  doc: SysDesignDocument,
  selection: SelectionState,
  selectedMultiIds: ReadonlySet<string>,
): CanvasFlowNode[] {
  const direction = doc.layout?.direction ?? 'LR';
  const groupNodes: GroupFlowNode[] = doc.groups.map((group, idx) => {
    const box = doc.layout?.groups[group.id] ?? {
      x: snapToGrid(80 + idx * 360),
      y: 80,
      width: 320,
      height: 240,
    };
    return {
      id: group.id,
      type: 'groupContainer',
      position: { x: box.x, y: box.y },
      initialWidth: box.width,
      initialHeight: box.height,
      style: { width: box.width, height: box.height },
      selected:
        (selection?.type === 'group' && selection.id === group.id) ||
        selectedMultiIds.has(group.id),
      zIndex: 0,
      data: { group },
    };
  });

  const validGroupIds = new Set(doc.groups.map((g) => g.id));

  const componentNodes: ComponentFlowNode[] = doc.nodes.map((node, idx) => {
    const fallbackSize = COMPONENT_METADATA[node.type].defaultSize;
    const pos = doc.layout?.nodes[node.id] ?? {
      x: snapToGrid(60 + (idx % 4) * (fallbackSize.width + 60)),
      y: snapToGrid(60 + Math.floor(idx / 4) * (fallbackSize.height + 60)),
    };
    const parentId = node.group !== undefined && validGroupIds.has(node.group) ? node.group : undefined;

    return {
      id: node.id,
      type: 'componentCard',
      position: { x: pos.x, y: pos.y },
      initialWidth: fallbackSize.width,
      initialHeight: fallbackSize.height,
      ...(parentId !== undefined ? { parentId, extent: 'parent' as const } : {}),
      selected:
        (selection?.type === 'node' && selection.id === node.id) ||
        selectedMultiIds.has(node.id),
      zIndex: 10,
      data: { node, direction },
    };
  });

  // React Flow requires parent group nodes to appear before their child nodes.
  return [...groupNodes, ...componentNodes];
}

export function buildFlowEdges(
  doc: SysDesignDocument,
  selection: SelectionState,
): ProtocolFlowEdge[] {
  return doc.connections.map((conn) => {
    const style = PROTOCOL_STYLES[conn.protocol];
    const isSelected = selection?.type === 'edge' && selection.id === conn.id;
    return {
      id: conn.id,
      type: 'protocolEdge',
      source: conn.from,
      target: conn.to,
      selected: isSelected,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isSelected ? '#60a5fa' : style.stroke,
        width: 16,
        height: 16,
      },
      data: { connection: conn },
    };
  });
}

export function findContainingGroup(
  doc: SysDesignDocument,
  flowPoint: { x: number; y: number },
): { groupId: string; relPos: { x: number; y: number } } | null {
  for (const group of doc.groups) {
    const box = doc.layout?.groups[group.id];
    if (!box) {
      continue;
    }
    const insideX = flowPoint.x >= box.x && flowPoint.x <= box.x + box.width;
    const insideY = flowPoint.y >= box.y && flowPoint.y <= box.y + box.height;
    if (insideX && insideY) {
      return {
        groupId: group.id,
        relPos: {
          x: Math.max(20, snapToGrid(flowPoint.x - box.x)),
          y: Math.max(60, snapToGrid(flowPoint.y - box.y)),
        },
      };
    }
  }
  return null;
}

export type AnyFlowNode = Node;
export type AnyFlowEdge = Edge;
