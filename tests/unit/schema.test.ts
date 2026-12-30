import { describe, expect, it } from 'vitest';
import {
  COMPONENT_TYPES,
  validateSysDesignDocument,
} from '../../src/schema/validators';
import {
  COMPONENT_METADATA,
  createDefaultNode,
  getDefaultNodeConfig,
  snapToGrid,
} from '../../src/schema/defaults';

function minimalValidDoc(overrides: Record<string, unknown> = {}) {
  return {
    version: '1.0',
    system: { name: 'Test System' },
    nodes: [
      { id: 'clients', type: 'client', label: 'Clients' },
      { id: 'api', type: 'microservice', label: 'API Service' },
    ],
    connections: [{ from: 'clients', to: 'api' }],
    ...overrides,
  };
}

describe('T2.1 schema validators and defaults', () => {
  it('hydrates defaults for all 10 component types from minimal node definitions', () => {
    const nodes = COMPONENT_TYPES.map((type, idx) => ({
      id: `node_${idx}`,
      type,
      label: `Node ${type}`,
    }));

    const result = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'All Components' },
      nodes,
      connections: [],
    });

    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
    expect(result.document).not.toBeNull();

    const doc = result.document!;
    expect(doc.simulation).toEqual({ trafficRps: 1000, speed: 1, failureRate: 0 });
    expect(doc.groups).toEqual([]);

    for (const node of doc.nodes) {
      expect(node.config).toEqual(getDefaultNodeConfig(node.type));
      expect(COMPONENT_METADATA[node.type].type).toBe(node.type);
    }
  });

  it('auto-derives connection id, protocol, and weight defaults', () => {
    const result = validateSysDesignDocument(minimalValidDoc());
    expect(result.success).toBe(true);
    const conn = result.document?.connections[0];
    expect(conn).toEqual({
      id: 'clients__api',
      from: 'clients',
      to: 'api',
      protocol: 'http',
      weight: 1,
    });
  });

  it('rejects unsupported schema versions', () => {
    const result = validateSysDesignDocument(minimalValidDoc({ version: '2.0' }));
    expect(result.success).toBe(false);
    expect(result.errors.some((e) => e.path.join('.') === 'version')).toBe(true);
  });

  it('rejects invalid node IDs', () => {
    const result = validateSysDesignDocument(
      minimalValidDoc({
        nodes: [{ id: 'Bad_ID!', type: 'client', label: 'Clients' }],
        connections: [],
      }),
    );
    expect(result.success).toBe(false);
    expect(result.errors.some((e) => e.path.join('.') === 'nodes.0.id')).toBe(true);
  });

  it('rejects duplicate IDs across nodes and groups', () => {
    const result = validateSysDesignDocument(
      minimalValidDoc({
        groups: [{ id: 'api', label: 'API Group' }],
      }),
    );
    expect(result.success).toBe(false);
    expect(result.errors.some((e) => e.message.includes('Duplicate ID "api"'))).toBe(true);
  });

  it('rejects missing group and connection node references', () => {
    const result = validateSysDesignDocument(
      minimalValidDoc({
        nodes: [
          { id: 'clients', type: 'client', label: 'Clients', group: 'missing_group' },
        ],
        connections: [{ from: 'clients', to: 'missing_node' }],
      }),
    );
    expect(result.success).toBe(false);
    expect(result.errors.some((e) => e.message.includes('missing_group'))).toBe(true);
    expect(result.errors.some((e) => e.message.includes('missing_node'))).toBe(true);
  });

  it('rejects self-loops', () => {
    const result = validateSysDesignDocument(
      minimalValidDoc({
        connections: [{ from: 'clients', to: 'clients' }],
      }),
    );
    expect(result.success).toBe(false);
    expect(result.errors.some((e) => e.message.includes('Self-loop'))).toBe(true);
  });

  it('validates api_gateway route targets against existing node ids or labels', () => {
    const valid = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'GW Test' },
      nodes: [
        {
          id: 'gw',
          type: 'api_gateway',
          label: 'Gateway',
          config: {
            routes: [
              { path: '/a', target: 'svc_a', trafficPct: 50 },
              { path: '/b', target: 'Service B', trafficPct: 50 },
            ],
          },
        },
        { id: 'svc_a', type: 'microservice', label: 'Service A' },
        { id: 'svc_b', type: 'microservice', label: 'Service B' },
      ],
      connections: [
        { from: 'gw', to: 'svc_a' },
        { from: 'gw', to: 'svc_b' },
      ],
    });
    expect(valid.success).toBe(true);

    const invalid = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'GW Bad Target' },
      nodes: [
        {
          id: 'gw',
          type: 'api_gateway',
          label: 'Gateway',
          config: {
            routes: [{ path: '/missing', target: 'ghost_svc' }],
          },
        },
      ],
      connections: [],
    });
    expect(invalid.success).toBe(false);
    expect(invalid.errors.some((e) => e.message.includes('ghost_svc'))).toBe(true);
  });

  it('flags duplicate (from, to) connections with distinct IDs as warnings', () => {
    const result = validateSysDesignDocument(
      minimalValidDoc({
        connections: [
          { id: 'e1', from: 'clients', to: 'api', protocol: 'http' },
          { id: 'e2', from: 'clients', to: 'api', protocol: 'grpc' },
        ],
      }),
    );
    expect(result.success).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.severity).toBe('warning');
    expect(result.warnings[0]?.message).toContain('Duplicate connection');
  });

  it('flags directed cycles as warnings without failing validation', () => {
    const result = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Cyclic System' },
      nodes: [
        { id: 'a', type: 'microservice', label: 'A' },
        { id: 'b', type: 'microservice', label: 'B' },
        { id: 'c', type: 'microservice', label: 'C' },
      ],
      connections: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
        { from: 'c', to: 'a' },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings.some((w) => w.message.includes('Cycle detected'))).toBe(true);
  });

  it('creates default nodes and snaps coordinates to 20px grid', () => {
    for (const type of COMPONENT_TYPES) {
      const node = createDefaultNode(type, `test_${type}`);
      expect(node.type).toBe(type);
      expect(node.label).toBe(COMPONENT_METADATA[type].defaultLabel);
    }

    expect(snapToGrid(0)).toBe(0);
    expect(snapToGrid(-3)).toBe(0);
    expect(snapToGrid(11)).toBe(20);
    expect(snapToGrid(29)).toBe(20);
    expect(snapToGrid(30)).toBe(40);
    expect(snapToGrid(-29)).toBe(-20);
  });
});
