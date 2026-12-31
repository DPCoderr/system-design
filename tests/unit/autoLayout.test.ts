import { describe, expect, it } from 'vitest';
import { computeAutoLayout } from '../../src/layout/autoLayout';
import { COMPONENT_METADATA, GRID_SIZE } from '../../src/schema/defaults';
import { sysDesignDocumentSchema } from '../../src/schema/validators';
import type { LayoutConfig, SysDesignDocument } from '../../src/schema/types';

interface Rect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function assertNoOverlaps(rects: Rect[]): void {
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    if (!a) continue;
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j];
      if (!b) continue;
      expect(overlaps(a, b), `Expected "${a.id}" and "${b.id}" not to overlap`).toBe(false);
    }
  }
}

function assertAllMultiplesOfGrid(layout: LayoutConfig): void {
  for (const [id, pos] of Object.entries(layout.nodes)) {
    expect(pos.x % GRID_SIZE, `Node "${id}" x=${pos.x}`).toBe(0);
    expect(pos.y % GRID_SIZE, `Node "${id}" y=${pos.y}`).toBe(0);
  }
  for (const [id, bounds] of Object.entries(layout.groups)) {
    expect(bounds.x % GRID_SIZE, `Group "${id}" x=${bounds.x}`).toBe(0);
    expect(bounds.y % GRID_SIZE, `Group "${id}" y=${bounds.y}`).toBe(0);
    expect(bounds.width % GRID_SIZE, `Group "${id}" width=${bounds.width}`).toBe(0);
    expect(bounds.height % GRID_SIZE, `Group "${id}" height=${bounds.height}`).toBe(0);
  }
}

function createEcommerceDocument(): SysDesignDocument {
  return sysDesignDocumentSchema.parse({
    version: '1.0',
    system: {
      name: 'E-Commerce Order Platform',
      description: 'High-throughput order processing with sharded database cluster.',
    },
    simulation: {
      trafficRps: 2400,
      speed: 1,
      failureRate: 0,
    },
    groups: [
      {
        id: 'db_cluster',
        label: 'Sharded DB Cluster',
        color: 'slate',
      },
    ],
    nodes: [
      { id: 'clients', type: 'client', label: 'Clients / Users', config: {} },
      { id: 'lb', type: 'load_balancer', label: 'Load Balancer', config: {} },
      { id: 'gateway', type: 'api_gateway', label: 'API Gateway', config: {} },
      { id: 'cache', type: 'cache', label: 'Redis Cache', config: {} },
      { id: 'order_svc', type: 'microservice', label: 'Order Service', config: {} },
      { id: 'payment_svc', type: 'microservice', label: 'Payment Service', config: {} },
      { id: 'broker', type: 'message_queue', label: 'Event Broker (Kafka)', config: {} },
      { id: 'shard_01', type: 'database_shard', label: 'Shard 01', group: 'db_cluster', config: {} },
      { id: 'shard_02', type: 'database_shard', label: 'Shard 02', group: 'db_cluster', config: {} },
      { id: 'shard_03', type: 'database_shard', label: 'Shard 03', group: 'db_cluster', config: {} },
    ],
    connections: [
      { from: 'clients', to: 'lb', protocol: 'http' },
      { from: 'lb', to: 'gateway', protocol: 'http' },
      { from: 'gateway', to: 'cache', protocol: 'cache' },
      { from: 'gateway', to: 'order_svc', protocol: 'http' },
      { from: 'gateway', to: 'payment_svc', protocol: 'http' },
      { from: 'cache', to: 'broker', protocol: 'async' },
      { from: 'order_svc', to: 'broker', protocol: 'async' },
      { from: 'payment_svc', to: 'broker', protocol: 'async' },
      { from: 'broker', to: 'shard_01', protocol: 'sql' },
      { from: 'broker', to: 'shard_02', protocol: 'sql' },
      { from: 'broker', to: 'shard_03', protocol: 'sql' },
    ],
  });
}

function collectTopLevelAndGroupRects(doc: SysDesignDocument, layout: LayoutConfig) {
  const topLevel: Rect[] = [];
  const childrenByGroup = new Map<string, Rect[]>();

  for (const group of doc.groups) {
    const bounds = layout.groups[group.id];
    expect(bounds, `Missing group layout for "${group.id}"`).toBeDefined();
    if (bounds) {
      topLevel.push({ id: group.id, ...bounds });
      childrenByGroup.set(group.id, []);
    }
  }

  for (const node of doc.nodes) {
    const pos = layout.nodes[node.id];
    expect(pos, `Missing node layout for "${node.id}"`).toBeDefined();
    if (!pos) continue;
    const size = COMPONENT_METADATA[node.type].defaultSize;
    const rect: Rect = { id: node.id, x: pos.x, y: pos.y, width: size.width, height: size.height };
    if (node.group !== undefined) {
      childrenByGroup.get(node.group)?.push(rect);
    } else {
      topLevel.push(rect);
    }
  }

  return { topLevel, childrenByGroup };
}

describe('computeAutoLayout', () => {
  it.each(['LR', 'TB'] as const)(
    'lays out the E-Commerce architecture cleanly in %s direction',
    async (direction) => {
      const doc = createEcommerceDocument();
      const layout = await computeAutoLayout(doc, direction);

      expect(layout.direction).toBe(direction);
      expect(Object.keys(layout.nodes)).toHaveLength(10);
      expect(Object.keys(layout.groups)).toEqual(['db_cluster']);

      assertAllMultiplesOfGrid(layout);

      const { topLevel, childrenByGroup } = collectTopLevelAndGroupRects(doc, layout);
      assertNoOverlaps(topLevel);

      const groupBounds = layout.groups['db_cluster'];
      expect(groupBounds).toBeDefined();
      const groupChildren = childrenByGroup.get('db_cluster') ?? [];
      expect(groupChildren).toHaveLength(3);

      assertNoOverlaps(groupChildren);

      if (groupBounds) {
        for (const child of groupChildren) {
          expect(child.x).toBeGreaterThanOrEqual(0);
          expect(child.y).toBeGreaterThanOrEqual(20);
          expect(child.x + child.width).toBeLessThanOrEqual(groupBounds.width);
          expect(child.y + child.height).toBeLessThanOrEqual(groupBounds.height);
        }
      }

      const axis = direction === 'TB' ? 'y' : 'x';
      const clientsPos = layout.nodes['clients'];
      const lbPos = layout.nodes['lb'];
      const gatewayPos = layout.nodes['gateway'];
      const brokerPos = layout.nodes['broker'];
      expect(clientsPos).toBeDefined();
      expect(lbPos).toBeDefined();
      expect(gatewayPos).toBeDefined();
      expect(brokerPos).toBeDefined();
      if (clientsPos && lbPos && gatewayPos && brokerPos && groupBounds) {
        expect(clientsPos[axis]).toBeLessThan(lbPos[axis]);
        expect(lbPos[axis]).toBeLessThan(gatewayPos[axis]);
        expect(gatewayPos[axis]).toBeLessThan(brokerPos[axis]);
        expect(brokerPos[axis]).toBeLessThan(groupBounds[axis]);
      }
    },
  );

  it('uses doc.layout.direction when no explicit direction is passed', async () => {
    const doc = sysDesignDocumentSchema.parse({
      ...createEcommerceDocument(),
      layout: { direction: 'TB', nodes: {}, groups: {} },
    });

    const layout = await computeAutoLayout(doc);
    expect(layout.direction).toBe('TB');
  });

  it('handles empty documents gracefully', async () => {
    const emptyDoc = sysDesignDocumentSchema.parse({
      version: '1.0',
      system: { name: 'Empty System' },
      nodes: [],
      connections: [],
    });

    const layout = await computeAutoLayout(emptyDoc, 'LR');
    expect(layout).toEqual({
      direction: 'LR',
      nodes: {},
      groups: {},
    });
  });

  it('lays out multiple groups alongside ungrouped nodes without overlaps', async () => {
    const doc = sysDesignDocumentSchema.parse({
      version: '1.0',
      system: { name: 'Multi-Group System' },
      groups: [
        { id: 'edge_group', label: 'Edge Tier', color: 'blue' },
        { id: 'data_group', label: 'Data Tier', color: 'emerald' },
      ],
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients', config: {} },
        { id: 'cdn', type: 'cdn', label: 'CDN', group: 'edge_group', config: {} },
        { id: 'lb', type: 'load_balancer', label: 'LB', group: 'edge_group', config: {} },
        { id: 'api', type: 'microservice', label: 'API Service', config: {} },
        { id: 'cache', type: 'cache', label: 'Cache', group: 'data_group', config: {} },
        { id: 'db', type: 'database', label: 'Primary DB', group: 'data_group', config: {} },
        { id: 'blobs', type: 'blob_storage', label: 'Blob Storage', config: {} },
      ],
      connections: [
        { from: 'clients', to: 'cdn', protocol: 'cdn' },
        { from: 'cdn', to: 'lb', protocol: 'http' },
        { from: 'lb', to: 'api', protocol: 'http' },
        { from: 'api', to: 'cache', protocol: 'cache' },
        { from: 'cache', to: 'db', protocol: 'sql' },
        { from: 'api', to: 'blobs', protocol: 'http' },
      ],
    });

    const layout = await computeAutoLayout(doc, 'LR');

    assertAllMultiplesOfGrid(layout);
    expect(Object.keys(layout.nodes)).toHaveLength(7);
    expect(Object.keys(layout.groups).sort()).toEqual(['data_group', 'edge_group']);

    const { topLevel, childrenByGroup } = collectTopLevelAndGroupRects(doc, layout);
    assertNoOverlaps(topLevel);

    for (const group of doc.groups) {
      const bounds = layout.groups[group.id];
      const members = childrenByGroup.get(group.id) ?? [];
      expect(bounds).toBeDefined();
      expect(members.length).toBeGreaterThan(0);
      assertNoOverlaps(members);

      if (bounds) {
        for (const member of members) {
          expect(member.x).toBeGreaterThanOrEqual(0);
          expect(member.y).toBeGreaterThanOrEqual(20);
          expect(member.x + member.width).toBeLessThanOrEqual(bounds.width);
          expect(member.y + member.height).toBeLessThanOrEqual(bounds.height);
        }
      }
    }
  });

  it('uses wider horizontal layer spacing when connections have labels', async () => {
    const labeledDoc = sysDesignDocumentSchema.parse({
      version: '1.0',
      system: { name: 'Labeled Gateway' },
      nodes: [
        { id: 'gateway', type: 'api_gateway', label: 'API Gateway', config: {} },
        { id: 'auth_svc', type: 'microservice', label: 'Auth Microservice', config: {} },
        { id: 'billing_svc', type: 'microservice', label: 'Billing Microservice', config: {} },
        { id: 'search_svc', type: 'microservice', label: 'Search Microservice', config: {} },
      ],
      connections: [
        { from: 'gateway', to: 'auth_svc', label: '/auth', protocol: 'http' },
        { from: 'gateway', to: 'billing_svc', label: '/billing', protocol: 'http' },
        { from: 'gateway', to: 'search_svc', label: '/search', protocol: 'http' },
      ],
    });

    const layout = await computeAutoLayout(labeledDoc, 'LR');
    assertAllMultiplesOfGrid(layout);

    const gwPos = layout.nodes['gateway'];
    const gwWidth = COMPONENT_METADATA.api_gateway.defaultSize.width;
    expect(gwPos).toBeDefined();

    for (const targetId of ['auth_svc', 'billing_svc', 'search_svc']) {
      const targetPos = layout.nodes[targetId];
      expect(targetPos).toBeDefined();
      if (gwPos && targetPos) {
        const horizontalGap = targetPos.x - (gwPos.x + gwWidth);
        expect(horizontalGap).toBeGreaterThanOrEqual(160);
      }
    }
  });
});
