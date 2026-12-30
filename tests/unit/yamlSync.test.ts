import { describe, expect, it } from 'vitest';
import {
  parseYamlDocument,
  patchYamlSource,
  serializeDocumentToYaml,
} from '../../src/schema/yamlSync';
import {
  parseJsonDocument,
  serializeDocumentToJson,
} from '../../src/schema/jsonSync';
import type { SysDesignDocument } from '../../src/schema/types';

const SAMPLE_WITH_COMMENTS = `# Top-level architecture comment
version: "1.0"
system:
  name: "Commented System" # inline system comment
  description: "Testing comment preservation"

simulation:
  trafficRps: 1500
  speed: 1
  failureRate: 0

groups:
  # Primary data tier
  - id: data_tier
    label: "Data Tier"
    color: slate

nodes:
  # Public entry point
  - id: clients
    type: client
    label: "Clients"
  - id: api
    type: microservice
    label: "API Service"
    config:
      instances: 2 # scale up during peak
      maxRpsPerInstance: 1000
      baseLatencyMs: 15
      errorRate: 0
  - id: db
    type: database
    label: "Primary DB"
    group: data_tier

connections:
  - from: clients
    to: api
    protocol: http
  - from: api
    to: db
    protocol: sql

layout:
  # Layout coordinates
  direction: LR
  nodes:
    clients: { x: 40, y: 100 }
    api: { x: 260, y: 100 } # keep centered
    db: { x: 20, y: 60 }
  groups:
    data_tier: { x: 500, y: 40, width: 260, height: 220 }
`;

describe('T2.2 YAML and JSON two-way sync', () => {
  it('parses valid YAML and round-trips cleanly', () => {
    const parsed = parseYamlDocument(SAMPLE_WITH_COMMENTS);
    expect(parsed.document).not.toBeNull();
    expect(parsed.diagnostics).toHaveLength(0);

    const serialized = serializeDocumentToYaml(parsed.document!);
    const reparsed = parseYamlDocument(serialized);
    expect(reparsed.diagnostics).toHaveLength(0);
    expect(reparsed.document).toEqual(parsed.document);
  });

  it('preserves user comments after node moves and property edits', () => {
    const parsed = parseYamlDocument(SAMPLE_WITH_COMMENTS);
    expect(parsed.document).not.toBeNull();

    const nextDoc: SysDesignDocument = {
      ...parsed.document!,
      nodes: parsed.document!.nodes.map((node) => {
        if (node.id === 'api' && node.type === 'microservice') {
          return {
            ...node,
            label: 'Orders API',
            config: { ...node.config, instances: 4 },
          };
        }
        return node;
      }),
      layout: {
        direction: 'LR',
        nodes: {
          ...parsed.document!.layout!.nodes,
          api: { x: 307, y: 149 },
        },
        groups: {
          data_tier: { x: 511, y: 38, width: 273, height: 229 },
        },
      },
    };

    const patched = patchYamlSource(SAMPLE_WITH_COMMENTS, nextDoc);

    expect(patched).toContain('# Top-level architecture comment');
    expect(patched).toContain('# inline system comment');
    expect(patched).toContain('# Primary data tier');
    expect(patched).toContain('# Public entry point');
    expect(patched).toContain('# scale up during peak');
    expect(patched).toContain('# Layout coordinates');
    expect(patched).toContain('# keep centered');

    const reparsed = parseYamlDocument(patched);
    expect(reparsed.diagnostics).toHaveLength(0);
    expect(reparsed.document?.nodes.find((n) => n.id === 'api')?.label).toBe('Orders API');
    expect(reparsed.document?.layout?.nodes['api']).toEqual({ x: 300, y: 140 });
    expect(reparsed.document?.layout?.groups['data_tier']).toEqual({
      x: 520,
      y: 40,
      width: 280,
      height: 220,
    });
  });

  it('reports accurate line numbers on YAML syntax errors', () => {
    const brokenYaml = [
      'version: "1.0"',
      'system:',
      '  name: "Broken"',
      'nodes:',
      '  - id: clients',
      '    type: client',
      '    label: [unclosed',
      'connections: []',
    ].join('\n');

    const parsed = parseYamlDocument(brokenYaml);
    expect(parsed.document).toBeNull();
    expect(parsed.diagnostics.length).toBeGreaterThan(0);
    expect(parsed.diagnostics[0]?.severity).toBe('error');
    expect(parsed.diagnostics[0]?.line).toBeGreaterThanOrEqual(7);
  });

  it('reports accurate line numbers on schema and reference errors', () => {
    const invalidRefYaml = [
      'version: "1.0"',
      'system:',
      '  name: "Bad Ref"',
      'nodes:',
      '  - id: clients',
      '    type: client',
      '    label: "Clients"',
      'connections:',
      '  - from: clients',
      '    to: ghost_service',
    ].join('\n');

    const parsed = parseYamlDocument(invalidRefYaml);
    expect(parsed.document).toBeNull();
    expect(parsed.diagnostics).toHaveLength(1);
    expect(parsed.diagnostics[0]?.severity).toBe('error');
    expect(parsed.diagnostics[0]?.line).toBe(10);
    expect(parsed.diagnostics[0]?.message).toContain('ghost_service');
  });

  it('reports cycle warnings with exact connection line numbers while returning valid document', () => {
    const cyclicYaml = [
      'version: "1.0"',
      'system:',
      '  name: "Cycle"',
      'nodes:',
      '  - id: a',
      '    type: microservice',
      '    label: "A"',
      '  - id: b',
      '    type: microservice',
      '    label: "B"',
      'connections:',
      '  - from: a',
      '    to: b',
      '  - from: b',
      '    to: a',
    ].join('\n');

    const parsed = parseYamlDocument(cyclicYaml);
    expect(parsed.document).not.toBeNull();
    expect(parsed.diagnostics).toHaveLength(1);
    expect(parsed.diagnostics[0]?.severity).toBe('warning');
    expect(parsed.diagnostics[0]?.line).toBe(14);
  });

  it('supports lossless JSON export and import with 20px layout snapping', () => {
    const parsed = parseYamlDocument(SAMPLE_WITH_COMMENTS);
    expect(parsed.document).not.toBeNull();

    const withUnsnapped: SysDesignDocument = {
      ...parsed.document!,
      layout: {
        direction: 'LR',
        nodes: {
          clients: { x: 43, y: 97 },
          api: { x: 259, y: 102 },
          db: { x: 18, y: 61 },
        },
        groups: {
          data_tier: { x: 499, y: 41, width: 258, height: 221 },
        },
      },
    };

    const jsonText = serializeDocumentToJson(withUnsnapped);
    const reimported = parseJsonDocument(jsonText);
    expect(reimported.diagnostics).toHaveLength(0);
    expect(reimported.document?.layout?.nodes['clients']).toEqual({ x: 40, y: 100 });
    expect(reimported.document?.layout?.groups['data_tier']).toEqual({
      x: 500,
      y: 40,
      width: 260,
      height: 220,
    });

    const brokenJson = parseJsonDocument('{ "version": "1.0",');
    expect(brokenJson.document).toBeNull();
    expect(brokenJson.diagnostics[0]?.severity).toBe('error');
  });
});
