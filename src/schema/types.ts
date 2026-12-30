import type { z } from 'zod';
import type {
  apiGatewayConfigSchema,
  apiGatewayRouteSchema,
  blobStorageConfigSchema,
  cacheConfigSchema,
  clientConfigSchema,
  COMPONENT_TYPES,
  connectionSchema,
  databaseConfigSchema,
  databaseShardConfigSchema,
  GROUP_COLORS,
  groupLayoutSchema,
  groupSchema,
  LAYOUT_DIRECTIONS,
  layoutSchema,
  loadBalancerConfigSchema,
  messageQueueConfigSchema,
  microserviceConfigSchema,
  nodeLayoutSchema,
  nodeSchema,
  PROTOCOLS,
  cdnConfigSchema,
  simulationSchema,
  simulationSpeedSchema,
  sysDesignDocumentSchema,
  systemSchema,
} from './validators';

export type ComponentType = (typeof COMPONENT_TYPES)[number];
export type GroupColor = (typeof GROUP_COLORS)[number];
export type ConnectionProtocol = (typeof PROTOCOLS)[number];
export type LayoutDirection = (typeof LAYOUT_DIRECTIONS)[number];
export type SimulationSpeed = z.infer<typeof simulationSpeedSchema>;

export type SystemMetadata = z.infer<typeof systemSchema>;
export type SimulationConfig = z.infer<typeof simulationSchema>;
export type SysDesignGroup = z.infer<typeof groupSchema>;
export type SysDesignNode = z.infer<typeof nodeSchema>;
export type SysDesignConnection = z.infer<typeof connectionSchema>;
export type NodeLayout = z.infer<typeof nodeLayoutSchema>;
export type GroupLayout = z.infer<typeof groupLayoutSchema>;
export type LayoutConfig = z.infer<typeof layoutSchema>;
export type SysDesignDocument = z.infer<typeof sysDesignDocumentSchema>;
export type SysDesignDocumentInput = z.input<typeof sysDesignDocumentSchema>;

export type ClientConfig = z.infer<typeof clientConfigSchema>;
export type LoadBalancerConfig = z.infer<typeof loadBalancerConfigSchema>;
export type ApiGatewayRoute = z.infer<typeof apiGatewayRouteSchema>;
export type ApiGatewayConfig = z.infer<typeof apiGatewayConfigSchema>;
export type CacheConfig = z.infer<typeof cacheConfigSchema>;
export type MessageQueueConfig = z.infer<typeof messageQueueConfigSchema>;
export type MicroserviceConfig = z.infer<typeof microserviceConfigSchema>;
export type DatabaseConfig = z.infer<typeof databaseConfigSchema>;
export type DatabaseShardConfig = z.infer<typeof databaseShardConfigSchema>;
export type CdnConfig = z.infer<typeof cdnConfigSchema>;
export type BlobStorageConfig = z.infer<typeof blobStorageConfigSchema>;

export type NodeConfigByType = {
  client: ClientConfig;
  load_balancer: LoadBalancerConfig;
  api_gateway: ApiGatewayConfig;
  cache: CacheConfig;
  message_queue: MessageQueueConfig;
  microservice: MicroserviceConfig;
  database: DatabaseConfig;
  database_shard: DatabaseShardConfig;
  cdn: CdnConfig;
  blob_storage: BlobStorageConfig;
};

export interface Diagnostic {
  line: number;
  col: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface ParseResult {
  document: SysDesignDocument | null;
  diagnostics: Diagnostic[];
}
