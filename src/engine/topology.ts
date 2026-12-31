import type { SysDesignConnection, SysDesignDocument, SysDesignNode } from '../schema/types';

export interface TopologyGraph {
  nodeById: ReadonlyMap<string, SysDesignNode>;
  outgoingByNode: ReadonlyMap<string, readonly SysDesignConnection[]>;
  incomingByNode: ReadonlyMap<string, readonly SysDesignConnection[]>;
  order: readonly string[];
  backEdgeIds: ReadonlySet<string>;
  entryNodeIds: readonly string[];
  hasCycles: boolean;
}

export function buildTopology(doc: SysDesignDocument): TopologyGraph {
  const nodeById = new Map<string, SysDesignNode>();
  const outgoingMutable = new Map<string, SysDesignConnection[]>();
  const incomingMutable = new Map<string, SysDesignConnection[]>();
  const inDegree = new Map<string, number>();

  for (const node of doc.nodes) {
    nodeById.set(node.id, node);
    outgoingMutable.set(node.id, []);
    incomingMutable.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const conn of doc.connections) {
    if (!nodeById.has(conn.from) || !nodeById.has(conn.to)) {
      continue;
    }
    outgoingMutable.get(conn.from)?.push(conn);
    incomingMutable.get(conn.to)?.push(conn);
    inDegree.set(conn.to, (inDegree.get(conn.to) ?? 0) + 1);
  }

  // Kahn's topological sort preserving document.nodes order as deterministic tie-breaker
  const queue: string[] = [];
  for (const node of doc.nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) {
      queue.push(node.id);
    }
  }

  const order: string[] = [];
  const visited = new Set<string>();
  let head = 0;

  while (head < queue.length) {
    const currentId = queue[head];
    head += 1;
    if (currentId === undefined || visited.has(currentId)) {
      continue;
    }
    visited.add(currentId);
    order.push(currentId);

    const outgoing = outgoingMutable.get(currentId) ?? [];
    for (const conn of outgoing) {
      const nextDeg = (inDegree.get(conn.to) ?? 0) - 1;
      inDegree.set(conn.to, nextDeg);
      if (nextDeg === 0 && !visited.has(conn.to)) {
        queue.push(conn.to);
      }
    }
  }

  // Cycle guard: append any remaining unvisited nodes in document.nodes order
  const hasCycles = order.length < doc.nodes.length;
  if (hasCycles) {
    for (const node of doc.nodes) {
      if (!visited.has(node.id)) {
        visited.add(node.id);
        order.push(node.id);
      }
    }
  }

  // Mark any edge pointing to an earlier or equal topological position as a back-edge
  const positionById = new Map<string, number>();
  order.forEach((id, idx) => {
    positionById.set(id, idx);
  });

  const backEdgeIds = new Set<string>();
  for (const conn of doc.connections) {
    const fromPos = positionById.get(conn.from);
    const toPos = positionById.get(conn.to);
    if (fromPos === undefined || toPos === undefined || toPos <= fromPos) {
      backEdgeIds.add(conn.id);
    }
  }

  // Entry nodes: all client nodes, else all in-degree 0 nodes, else first ordered node
  const clientIds = doc.nodes.filter((n) => n.type === 'client').map((n) => n.id);
  let entryNodeIds: string[];
  if (clientIds.length > 0) {
    entryNodeIds = clientIds;
  } else {
    const zeroInDegree = doc.nodes
      .filter((n) => (incomingMutable.get(n.id)?.length ?? 0) === 0)
      .map((n) => n.id);
    if (zeroInDegree.length > 0) {
      entryNodeIds = zeroInDegree;
    } else if (order[0] !== undefined) {
      entryNodeIds = [order[0]];
    } else {
      entryNodeIds = [];
    }
  }

  return {
    nodeById,
    outgoingByNode: outgoingMutable,
    incomingByNode: incomingMutable,
    order,
    backEdgeIds,
    entryNodeIds,
    hasCycles,
  };
}
