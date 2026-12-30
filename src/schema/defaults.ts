import {
  apiGatewayConfigSchema,
  blobStorageConfigSchema,
  cacheConfigSchema,
  cdnConfigSchema,
  clientConfigSchema,
  databaseConfigSchema,
  databaseShardConfigSchema,
  loadBalancerConfigSchema,
  messageQueueConfigSchema,
  microserviceConfigSchema,
  simulationSchema,
} from './validators';
import type {
  ComponentType,
  ConnectionProtocol,
  NodeConfigByType,
  SimulationConfig,
  SysDesignNode,
} from './types';

export const GRID_SIZE = 20;

export function snapToGrid(value: number): number {
  const snapped = Math.round(value / GRID_SIZE) * GRID_SIZE;
  return snapped === 0 ? 0 : snapped;
}

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = simulationSchema.parse({});

export interface ComponentMetadata {
  type: ComponentType;
  displayName: string;
  defaultLabel: string;
  description: string;
  defaultProtocol: ConnectionProtocol;
  defaultSize: { width: number; height: number };
}

export const COMPONENT_METADATA: Record<ComponentType, ComponentMetadata> = {
  client: {
    type: 'client',
    displayName: 'Clients / Users',
    defaultLabel: 'Clients / Users',
    description: 'Entry point generating incoming user requests into the system.',
    defaultProtocol: 'http',
    defaultSize: { width: 140, height: 100 },
  },
  load_balancer: {
    type: 'load_balancer',
    displayName: 'Load Balancer',
    defaultLabel: 'Load Balancer',
    description: 'Distributes incoming requests across multiple downstream servers.',
    defaultProtocol: 'http',
    defaultSize: { width: 180, height: 100 },
  },
  api_gateway: {
    type: 'api_gateway',
    displayName: 'API Gateway',
    defaultLabel: 'API Gateway',
    description: 'Routes requests by path and enforces global rate limits.',
    defaultProtocol: 'http',
    defaultSize: { width: 200, height: 140 },
  },
  cache: {
    type: 'cache',
    displayName: 'Cache',
    defaultLabel: 'Redis Cache',
    description: 'Serves frequent reads from memory so only cache misses hit downstream services.',
    defaultProtocol: 'cache',
    defaultSize: { width: 180, height: 100 },
  },
  message_queue: {
    type: 'message_queue',
    displayName: 'Message Queue',
    defaultLabel: 'Event Broker',
    description: 'Buffers asynchronous events to smooth traffic spikes between producers and consumers.',
    defaultProtocol: 'async',
    defaultSize: { width: 180, height: 220 },
  },
  microservice: {
    type: 'microservice',
    displayName: 'Microservice',
    defaultLabel: 'Microservice',
    description: 'Stateless application service scaled horizontally across multiple instances.',
    defaultProtocol: 'http',
    defaultSize: { width: 180, height: 100 },
  },
  database: {
    type: 'database',
    displayName: 'Database',
    defaultLabel: 'PostgreSQL DB',
    description: 'Primary relational or document store handling read and write queries.',
    defaultProtocol: 'sql',
    defaultSize: { width: 180, height: 120 },
  },
  database_shard: {
    type: 'database_shard',
    displayName: 'Database Shard',
    defaultLabel: 'DB Shard',
    description: 'Horizontal database partition holding a slice of the key range.',
    defaultProtocol: 'sql',
    defaultSize: { width: 220, height: 120 },
  },
  cdn: {
    type: 'cdn',
    displayName: 'CDN',
    defaultLabel: 'Edge CDN',
    description: 'Caches static assets and edge responses close to users.',
    defaultProtocol: 'cdn',
    defaultSize: { width: 160, height: 100 },
  },
  blob_storage: {
    type: 'blob_storage',
    displayName: 'Blob Storage',
    defaultLabel: 'Object Storage',
    description: 'Durable storage for large binary files such as images and videos.',
    defaultProtocol: 'http',
    defaultSize: { width: 180, height: 100 },
  },
};

export function getDefaultNodeConfig<T extends ComponentType>(type: T): NodeConfigByType[T] {
  switch (type) {
    case 'client':
      return clientConfigSchema.parse({}) as NodeConfigByType[T];
    case 'load_balancer':
      return loadBalancerConfigSchema.parse({}) as NodeConfigByType[T];
    case 'api_gateway':
      return apiGatewayConfigSchema.parse({}) as NodeConfigByType[T];
    case 'cache':
      return cacheConfigSchema.parse({}) as NodeConfigByType[T];
    case 'message_queue':
      return messageQueueConfigSchema.parse({}) as NodeConfigByType[T];
    case 'microservice':
      return microserviceConfigSchema.parse({}) as NodeConfigByType[T];
    case 'database':
      return databaseConfigSchema.parse({}) as NodeConfigByType[T];
    case 'database_shard':
      return databaseShardConfigSchema.parse({}) as NodeConfigByType[T];
    case 'cdn':
      return cdnConfigSchema.parse({}) as NodeConfigByType[T];
    case 'blob_storage':
      return blobStorageConfigSchema.parse({}) as NodeConfigByType[T];
    default: {
      const exhaustive: never = type;
      throw new Error(`Unsupported component type: ${String(exhaustive)}`);
    }
  }
}

export function createDefaultNode(type: ComponentType, id: string, label?: string): SysDesignNode {
  const resolvedLabel = label ?? COMPONENT_METADATA[type].defaultLabel;
  switch (type) {
    case 'client':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('client') };
    case 'load_balancer':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('load_balancer') };
    case 'api_gateway':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('api_gateway') };
    case 'cache':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('cache') };
    case 'message_queue':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('message_queue') };
    case 'microservice':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('microservice') };
    case 'database':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('database') };
    case 'database_shard':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('database_shard') };
    case 'cdn':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('cdn') };
    case 'blob_storage':
      return { id, type, label: resolvedLabel, config: getDefaultNodeConfig('blob_storage') };
    default: {
      const exhaustive: never = type;
      throw new Error(`Unsupported component type: ${String(exhaustive)}`);
    }
  }
}
