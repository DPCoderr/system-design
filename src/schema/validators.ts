import { z } from 'zod';

export const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export const COMPONENT_TYPES = [
  'client',
  'load_balancer',
  'api_gateway',
  'cache',
  'message_queue',
  'microservice',
  'database',
  'database_shard',
  'cdn',
  'blob_storage',
] as const;

export const GROUP_COLORS = ['slate', 'blue', 'purple', 'emerald', 'amber'] as const;
export const PROTOCOLS = ['http', 'grpc', 'async', 'sql', 'cache', 'cdn'] as const;
export const LAYOUT_DIRECTIONS = ['LR', 'TB'] as const;
export const SIMULATION_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

const idSchema = z
  .string()
  .regex(ID_PATTERN, 'ID must start with a lowercase letter or digit and contain only a-z, 0-9, _, - (max 48 chars)');

export const versionSchema = z
  .string()
  .refine((v) => v === '1.0', {
    message: 'Unsupported schema version. Only version "1.0" is supported.',
  });

export const systemSchema = z.object({
  name: z.string().trim().min(1, 'System name is required').max(80, 'System name must be at most 80 characters'),
  description: z.string().max(500, 'Description must be at most 500 characters').optional(),
});

export const simulationSpeedSchema = z.union([
  z.literal(0.25),
  z.literal(0.5),
  z.literal(1),
  z.literal(2),
  z.literal(4),
]);

export const simulationSchema = z.object({
  trafficRps: z.number().min(0).max(20000).default(1000),
  speed: simulationSpeedSchema.default(1),
  failureRate: z.number().min(0).max(50).default(0),
});

export const groupColorSchema = z.enum(GROUP_COLORS);

export const groupSchema = z.object({
  id: idSchema,
  label: z.string().trim().min(1, 'Group label is required'),
  color: groupColorSchema.default('slate'),
  notes: z.string().optional(),
});

export const clientConfigSchema = z.object({
  baseTrafficShare: z.number().gt(0).default(1),
});

export const loadBalancerConfigSchema = z.object({
  algorithm: z.enum(['round_robin', 'weighted', 'least_connections']).default('round_robin'),
  maxRps: z.number().min(1).max(1000000).default(10000),
  baseLatencyMs: z.number().min(0).max(5000).default(3),
});

export const apiGatewayRouteSchema = z.object({
  path: z.string().trim().min(1, 'Route path is required'),
  target: z.string().trim().min(1, 'Route target is required'),
  trafficPct: z.number().min(0).max(100).optional(),
});

export const apiGatewayConfigSchema = z.object({
  rateLimitRps: z.number().min(1).max(1000000).default(5000),
  baseLatencyMs: z.number().min(0).max(5000).default(8),
  routes: z.array(apiGatewayRouteSchema).default([]),
});

export const cacheConfigSchema = z.object({
  hitRate: z.number().min(0).max(1).default(0.85),
  maxRps: z.number().min(1).max(1000000).default(15000),
  hitLatencyMs: z.number().min(0).max(5000).default(1.5),
  missLatencyMs: z.number().min(0).max(5000).default(12),
  evictionPolicy: z.enum(['LRU', 'LFU', 'TTL']).default('LRU'),
});

export const messageQueueConfigSchema = z.object({
  topics: z.array(z.string().trim().min(1)).max(10, 'At most 10 topics are allowed').default(['events']),
  maxQueueDepth: z.number().min(10).max(1000000).default(5000),
  maxThroughputRps: z.number().min(1).max(1000000).default(10000),
  baseLatencyMs: z.number().min(0).max(5000).default(5),
  retentionSec: z.number().min(0).default(3600),
});

export const microserviceConfigSchema = z.object({
  instances: z.number().int().min(1).max(100).default(2),
  maxRpsPerInstance: z.number().min(1).max(1000000).default(1000),
  baseLatencyMs: z.number().min(0).max(5000).default(15),
  errorRate: z.number().min(0).max(1).default(0),
});

export const databaseConfigSchema = z.object({
  engine: z.string().trim().min(1).default('PostgreSQL'),
  maxReadRps: z.number().min(1).max(1000000).default(2000),
  maxWriteRps: z.number().min(1).max(1000000).default(800),
  readWriteRatio: z.number().min(0).max(1).default(0.75),
  baseLatencyMs: z.number().min(0).max(5000).default(12),
  replication: z.enum(['none', 'read_replica', 'multi_az']).default('read_replica'),
});

export const databaseShardConfigSchema = z.object({
  shardKeyRange: z.string().trim().min(1).default('0-33%'),
  maxReadRps: z.number().min(1).max(1000000).default(1200),
  maxWriteRps: z.number().min(1).max(1000000).default(600),
  readWriteRatio: z.number().min(0).max(1).default(0.7),
  baseLatencyMs: z.number().min(0).max(5000).default(10),
  trafficSkew: z.number().min(0.1).max(5.0).default(1.0),
});

export const cdnConfigSchema = z.object({
  hitRate: z.number().min(0).max(1).default(0.9),
  maxRps: z.number().min(1).max(1000000).default(50000),
  edgeLatencyMs: z.number().min(0).max(5000).default(5),
  originLatencyMs: z.number().min(0).max(5000).default(40),
});

export const blobStorageConfigSchema = z.object({
  maxRps: z.number().min(1).max(1000000).default(5000),
  baseLatencyMs: z.number().min(0).max(5000).default(25),
  storageTier: z.enum(['hot', 'cool', 'archive']).default('hot'),
});

const baseNodeFields = {
  id: idSchema,
  label: z.string().trim().min(1, 'Node label is required'),
  group: z.string().optional(),
  notes: z.string().optional(),
};

export const nodeSchema = z.discriminatedUnion('type', [
  z.object({ ...baseNodeFields, type: z.literal('client'), config: clientConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('load_balancer'), config: loadBalancerConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('api_gateway'), config: apiGatewayConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('cache'), config: cacheConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('message_queue'), config: messageQueueConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('microservice'), config: microserviceConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('database'), config: databaseConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('database_shard'), config: databaseShardConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('cdn'), config: cdnConfigSchema.default({}) }),
  z.object({ ...baseNodeFields, type: z.literal('blob_storage'), config: blobStorageConfigSchema.default({}) }),
]);

export const protocolSchema = z.enum(PROTOCOLS);

export const connectionSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    from: z.string().min(1, 'Connection "from" is required'),
    to: z.string().min(1, 'Connection "to" is required'),
    label: z.string().max(40, 'Connection label must be at most 40 characters').optional(),
    protocol: protocolSchema.default('http'),
    weight: z.number().gt(0, 'Connection weight must be positive').default(1),
  })
  .transform((conn) => ({
    ...conn,
    id: conn.id ?? `${conn.from}__${conn.to}`,
  }));

export const nodeLayoutSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const groupLayoutSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

export const layoutSchema = z.object({
  direction: z.enum(LAYOUT_DIRECTIONS).default('LR'),
  nodes: z.record(z.string(), nodeLayoutSchema).default({}),
  groups: z.record(z.string(), groupLayoutSchema).default({}),
});

export const sysDesignDocumentSchema = z
  .object({
    version: versionSchema,
    system: systemSchema,
    simulation: simulationSchema.default({}),
    groups: z.array(groupSchema).default([]),
    nodes: z.array(nodeSchema),
    connections: z.array(connectionSchema),
    layout: layoutSchema.optional(),
  })
  .superRefine((doc, ctx) => {
    const seenIds = new Set<string>();
    const groupIds = new Set<string>();
    const nodeIds = new Set<string>();
    const nodeLabels = new Set<string>();

    doc.groups.forEach((group, idx) => {
      if (seenIds.has(group.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['groups', idx, 'id'],
          message: `Duplicate ID "${group.id}". IDs must be unique across nodes and groups.`,
        });
      }
      seenIds.add(group.id);
      groupIds.add(group.id);
    });

    doc.nodes.forEach((node, idx) => {
      if (seenIds.has(node.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nodes', idx, 'id'],
          message: `Duplicate ID "${node.id}". IDs must be unique across nodes and groups.`,
        });
      }
      seenIds.add(node.id);
      nodeIds.add(node.id);
      nodeLabels.add(node.label);

      if (node.group !== undefined && !groupIds.has(node.group)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nodes', idx, 'group'],
          message: `Invalid reference: group "${node.group}" does not exist.`,
        });
      }
    });

    doc.nodes.forEach((node, idx) => {
      if (node.type !== 'api_gateway') {
        return;
      }
      node.config.routes.forEach((route, routeIdx) => {
        if (!nodeIds.has(route.target) && !nodeLabels.has(route.target)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['nodes', idx, 'config', 'routes', routeIdx, 'target'],
            message: `Invalid route target "${route.target}": must match an existing node id or label.`,
          });
        }
      });
    });

    const seenConnectionIds = new Set<string>();
    doc.connections.forEach((conn, idx) => {
      if (!nodeIds.has(conn.from)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['connections', idx, 'from'],
          message: `Invalid reference: node "${conn.from}" does not exist.`,
        });
      }
      if (!nodeIds.has(conn.to)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['connections', idx, 'to'],
          message: `Invalid reference: node "${conn.to}" does not exist.`,
        });
      }
      if (conn.from === conn.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['connections', idx, 'to'],
          message: `Self-loop is not allowed on node "${conn.from}".`,
        });
      }
      if (seenConnectionIds.has(conn.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['connections', idx, 'id'],
          message: `Duplicate connection ID "${conn.id}". Set distinct explicit IDs for parallel edges.`,
        });
      }
      seenConnectionIds.add(conn.id);
    });
  });

export interface ValidationIssue {
  path: Array<string | number>;
  message: string;
  severity: 'error' | 'warning';
}

export interface DocumentValidationResult {
  success: boolean;
  document: z.infer<typeof sysDesignDocumentSchema> | null;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export function collectDocumentWarnings(doc: z.infer<typeof sysDesignDocumentSchema>): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];

  // 1. Flag duplicate (from, to) pairs as warnings
  const seenPairs = new Set<string>();
  doc.connections.forEach((conn, idx) => {
    const pairKey = `${conn.from}=>${conn.to}`;
    if (seenPairs.has(pairKey)) {
      warnings.push({
        path: ['connections', idx],
        message: `Duplicate connection between "${conn.from}" and "${conn.to}".`,
        severity: 'warning',
      });
    } else {
      seenPairs.add(pairKey);
    }
  });

  // 2. Detect directed cycles via 3-color DFS (0 = unvisited, 1 = visiting, 2 = visited)
  const adjacency = new Map<string, Array<{ to: string; connIndex: number }>>();
  for (const node of doc.nodes) {
    adjacency.set(node.id, []);
  }
  doc.connections.forEach((conn, idx) => {
    const list = adjacency.get(conn.from);
    if (list) {
      list.push({ to: conn.to, connIndex: idx });
    }
  });

  const color = new Map<string, 0 | 1 | 2>();
  const reportedEdges = new Set<number>();

  const dfs = (nodeId: string) => {
    color.set(nodeId, 1);
    const outgoing = adjacency.get(nodeId) ?? [];
    for (const edge of outgoing) {
      const targetColor = color.get(edge.to) ?? 0;
      if (targetColor === 1) {
        if (!reportedEdges.has(edge.connIndex)) {
          reportedEdges.add(edge.connIndex);
          warnings.push({
            path: ['connections', edge.connIndex],
            message: `Cycle detected on connection "${nodeId}" -> "${edge.to}". Simulation will apply a cycle guard.`,
            severity: 'warning',
          });
        }
      } else if (targetColor === 0) {
        dfs(edge.to);
      }
    }
    color.set(nodeId, 2);
  };

  for (const node of doc.nodes) {
    if ((color.get(node.id) ?? 0) === 0) {
      dfs(node.id);
    }
  }

  return warnings;
}

export function validateSysDesignDocument(raw: unknown): DocumentValidationResult {
  const parsed = sysDesignDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: ValidationIssue[] = parsed.error.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
      severity: 'error',
    }));
    return {
      success: false,
      document: null,
      errors,
      warnings: [],
    };
  }

  const warnings = collectDocumentWarnings(parsed.data);
  return {
    success: true,
    document: parsed.data,
    errors: [],
    warnings,
  };
}
