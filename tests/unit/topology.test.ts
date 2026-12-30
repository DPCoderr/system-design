import { describe, expect, it } from 'vitest';
import { buildTopology } from '../../src/engine/topology';
import { parseYamlDocument } from '../../src/schema/yamlSync';
import { DEFAULT_TEMPLATE } from '../../src/templates';
import { validateSysDesignDocument } from '../../src/schema/validators';

describe('T3.1 topology solver and cycle guard', () => {
  it('computes valid topological order for the E-Commerce DAG with zero back-edges', () => {
    const parsed = parseYamlDocument(DEFAULT_TEMPLATE.yaml);
    expect(parsed.document).not.toBeNull();
    const doc = parsed.document!;

    const topo = buildTopology(doc);
    expect(topo.hasCycles).toBe(false);
    expect(topo.backEdgeIds.size).toBe(0);
    expect(topo.order).toHaveLength(doc.nodes.length);
    expect(topo.entryNodeIds).toEqual(['clients']);

    const pos = new Map(topo.order.map((id, i) => [id, i]));
    for (const conn of doc.connections) {
      expect(pos.get(conn.from)!).toBeLessThan(pos.get(conn.to)!);
    }
  });

  it('handles disconnected subgraphs deterministically', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Disconnected' },
      nodes: [
        { id: 'a', type: 'microservice', label: 'A' },
        { id: 'b', type: 'database', label: 'B' },
        { id: 'c', type: 'microservice', label: 'C' },
        { id: 'd', type: 'database', label: 'D' },
      ],
      connections: [
        { from: 'a', to: 'b' },
        { from: 'c', to: 'd' },
      ],
    });
    expect(res.document).not.toBeNull();

    const topo = buildTopology(res.document!);
    expect(topo.hasCycles).toBe(false);
    expect(topo.backEdgeIds.size).toBe(0);
    expect(topo.order).toHaveLength(4);
    expect(topo.entryNodeIds).toEqual(['a', 'c']);
    expect(topo.order.indexOf('a')).toBeLessThan(topo.order.indexOf('b'));
    expect(topo.order.indexOf('c')).toBeLessThan(topo.order.indexOf('d'));
  });

  it('terminates safely on a 2-node cycle and marks the back-edge', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Two-Node Cycle' },
      nodes: [
        { id: 'svc_a', type: 'microservice', label: 'A' },
        { id: 'svc_b', type: 'microservice', label: 'B' },
      ],
      connections: [
        { from: 'svc_a', to: 'svc_b' },
        { from: 'svc_b', to: 'svc_a' },
      ],
    });
    expect(res.document).not.toBeNull();

    const topo = buildTopology(res.document!);
    expect(topo.hasCycles).toBe(true);
    expect(topo.order).toEqual(['svc_a', 'svc_b']);
    expect(topo.backEdgeIds.has('svc_b__svc_a')).toBe(true);
    expect(topo.backEdgeIds.has('svc_a__svc_b')).toBe(false);
    expect(topo.entryNodeIds).toEqual(['svc_a']);
  });

  it('terminates safely on a 3-node cycle fed by a client', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Three-Node Cycle' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        { id: 'a', type: 'microservice', label: 'A' },
        { id: 'b', type: 'microservice', label: 'B' },
        { id: 'c', type: 'microservice', label: 'C' },
      ],
      connections: [
        { from: 'clients', to: 'a' },
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
        { from: 'c', to: 'a' },
      ],
    });
    expect(res.document).not.toBeNull();

    const topo = buildTopology(res.document!);
    expect(topo.hasCycles).toBe(true);
    expect(topo.order).toEqual(['clients', 'a', 'b', 'c']);
    expect(topo.backEdgeIds.has('c__a')).toBe(true);
    expect(topo.backEdgeIds.size).toBe(1);
    expect(topo.entryNodeIds).toEqual(['clients']);
  });

  it('handles an empty graph cleanly', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Empty' },
      nodes: [],
      connections: [],
    });
    const topo = buildTopology(res.document!);
    expect(topo.order).toEqual([]);
    expect(topo.entryNodeIds).toEqual([]);
    expect(topo.hasCycles).toBe(false);
    expect(topo.backEdgeIds.size).toBe(0);
  });
});
