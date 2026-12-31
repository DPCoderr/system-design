import type { ConnectionProtocol, SimulationSpeed } from '../schema/types';

export type NodeFaultState = 'healthy' | 'degraded' | 'down';
export type NodeHealthStatus = 'healthy' | 'warning' | 'critical' | 'down';

export interface SimulationControls {
  isPlaying: boolean;
  speed: SimulationSpeed;
  trafficRps: number;
  failureRate: number;
}

export interface NodeMetrics {
  nodeId: string;
  incomingRps: number;
  processedRps: number;
  successRps: number;
  errorRps: number;
  errorRate: number;
  effectiveCapacity: number;
  utilization: number;
  latencyMs: number;
  cumulativeLatencyMs: number;
  status: NodeHealthStatus;
  faultState: NodeFaultState;
  hitRps?: number;
  missRps?: number;
  hitRate?: number;
  queueDepth?: number;
  maxQueueDepth?: number;
  readRps?: number;
  writeRps?: number;
  throughputRps?: number;
}

export interface EdgeFlow {
  edgeId: string;
  from: string;
  to: string;
  rps: number;
  errorRatio: number;
  protocol: ConnectionProtocol;
  targetUtilization: number;
}

export interface HistoryPoint {
  timeSec: number;
  throughputRps: number;
  avgLatencyMs: number;
  totalQueueDepth: number;
  errorRatePct: number;
}

export interface GlobalMetrics {
  effectiveTrafficRps: number;
  throughputRps: number;
  avgLatencyMs: number;
  totalQueueDepth: number;
  errorRatePct: number;
  spikeRemainingSec: number;
}

export type InsightRuleId =
  | 'spof_down'
  | 'cache_stampede'
  | 'queue_overflow'
  | 'hot_shard'
  | 'node_overloaded'
  | 'queue_buffering'
  | 'failover_active'
  | 'cache_effective'
  | 'healthy_idle';

export interface Insight {
  ruleId: InsightRuleId;
  priority: number;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  nodeId?: string;
}

export interface SimulationSnapshot {
  tick: number;
  simTimeSec: number;
  global: GlobalMetrics;
  nodeMetrics: Record<string, NodeMetrics>;
  edgeFlows: Record<string, EdgeFlow>;
  history: readonly HistoryPoint[];
}
