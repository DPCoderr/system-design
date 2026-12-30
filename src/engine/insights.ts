import type { SysDesignDocument, SysDesignNode } from '../schema/types';
import type { Insight, InsightRuleId, NodeMetrics, SimulationSnapshot } from './types';

export const INSIGHT_EVAL_TICK_INTERVAL = 5;
export const INSIGHT_COOLDOWN_SEC = 3.0;

const COOLDOWN_EPSILON = 1e-9;

const HEALTHY_IDLE_INSIGHT: Insight = {
  ruleId: 'healthy_idle',
  priority: 9,
  severity: 'info',
  message:
    'System healthy: Traffic is flowing smoothly within capacity limits. Try raising Traffic or clicking a node to test failures.',
};

function makeInsight(
  ruleId: InsightRuleId,
  priority: number,
  severity: Insight['severity'],
  message: string,
  nodeId: string,
): Insight {
  return { ruleId, priority, severity, nodeId, message };
}

function hasOverloadedDownstreamDb(
  startId: string,
  doc: SysDesignDocument,
  nodeMetrics: Record<string, NodeMetrics>,
): boolean {
  const adjacency = new Map<string, string[]>();
  for (const conn of doc.connections) {
    const list = adjacency.get(conn.from);
    if (list) list.push(conn.to);
    else adjacency.set(conn.from, [conn.to]);
  }
  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));
  const visited = new Set<string>([startId]);
  const queue: string[] = [startId];

  for (let i = 0; i < queue.length; i++) {
    const currentId = queue[i];
    if (currentId === undefined) continue;
    for (const nextId of adjacency.get(currentId) ?? []) {
      if (visited.has(nextId)) continue;
      visited.add(nextId);
      const target = nodeById.get(nextId);
      if (target && (target.type === 'database' || target.type === 'database_shard')) {
        const m = nodeMetrics[nextId];
        if (m && m.utilization > 0.85) return true;
      }
      queue.push(nextId);
    }
  }
  return false;
}

function checkHotShard(doc: SysDesignDocument, snapshot: SimulationSnapshot): Insight | null {
  const shardsByGroup = new Map<string, SysDesignNode[]>();
  for (const node of doc.nodes) {
    if (node.type !== 'database_shard' || node.group === undefined) continue;
    const list = shardsByGroup.get(node.group);
    if (list) list.push(node);
    else shardsByGroup.set(node.group, [node]);
  }

  for (const shards of shardsByGroup.values()) {
    if (shards.length < 2) continue;
    const hasIdleSibling = shards.some((s) => {
      const m = snapshot.nodeMetrics[s.id];
      return m !== undefined && m.utilization < 0.5;
    });
    if (!hasIdleSibling) continue;
    for (const shard of shards) {
      const m = snapshot.nodeMetrics[shard.id];
      if (m && m.utilization > 0.85) {
        return makeInsight(
          'hot_shard',
          4,
          'warning',
          `Hot Shard Detected: ${shard.label} is receiving disproportionate traffic while sibling shards sit idle. Check shard key skew.`,
          shard.id,
        );
      }
    }
  }
  return null;
}

export function evaluateInsight(doc: SysDesignDocument, snapshot: SimulationSnapshot): Insight {
  const { nodeMetrics, global } = snapshot;

  // Priority 1: Single Point of Failure down
  if (global.errorRatePct > 50) {
    for (const n of doc.nodes) {
      if ((n.type === 'load_balancer' || n.type === 'api_gateway') && nodeMetrics[n.id]?.faultState === 'down') {
        return makeInsight(
          'spof_down',
          1,
          'critical',
          `Single Point of Failure: ${n.label} is down, blocking incoming traffic. Add redundancy or restore the node.`,
          n.id,
        );
      }
    }
  }

  // Priority 2: Cache Stampede
  for (const n of doc.nodes) {
    if ((n.type === 'cache' || n.type === 'cdn') && nodeMetrics[n.id]?.faultState === 'down') {
      if (hasOverloadedDownstreamDb(n.id, doc, nodeMetrics)) {
        return makeInsight(
          'cache_stampede',
          2,
          'critical',
          `Cache Stampede: ${n.label} is offline, sending 100% of traffic straight to the database and overloading it.`,
          n.id,
        );
      }
    }
  }

  // Priority 3: Queue Overflow
  for (const n of doc.nodes) {
    if (n.type !== 'message_queue') continue;
    const m = nodeMetrics[n.id];
    const maxDepth = m?.maxQueueDepth ?? n.config.maxQueueDepth;
    if (m && maxDepth > 0 && (m.queueDepth ?? 0) >= maxDepth * 0.95) {
      return makeInsight(
        'queue_overflow',
        3,
        'critical',
        `Queue Overflow: ${n.label} buffer is full — downstream consumers are too slow, causing dropped messages.`,
        n.id,
      );
    }
  }

  // Priority 4: Hot Shard
  const hotShard = checkHotShard(doc, snapshot);
  if (hotShard) return hotShard;

  // Priority 5: Node Overloaded
  for (const n of doc.nodes) {
    const m = nodeMetrics[n.id];
    if (m && m.faultState !== 'down' && m.utilization >= 0.95) {
      const inRps = Math.round(m.incomingRps);
      const cap = Math.round(m.effectiveCapacity);
      return makeInsight(
        'node_overloaded',
        5,
        'critical',
        `Bottleneck on ${n.label}: Incoming load (${inRps} rps) exceeds capacity (${cap} rps), spiking latency and errors.`,
        n.id,
      );
    }
  }

  // Priority 6: Queue Buffering
  for (const n of doc.nodes) {
    if (n.type !== 'message_queue') continue;
    const m = nodeMetrics[n.id];
    const depth = m?.queueDepth ?? 0;
    const maxDepth = m?.maxQueueDepth ?? n.config.maxQueueDepth;
    if (m && depth > 0 && depth < maxDepth * 0.95) {
      return makeInsight(
        'queue_buffering',
        6,
        'warning',
        `Message broker (${n.label}) is buffering spike traffic between producers and databases, preventing overload.`,
        n.id,
      );
    }
  }

  // Priority 7: Failover Active
  if (global.errorRatePct < 10) {
    for (const n of doc.nodes) {
      if ((n.type === 'microservice' || n.type === 'database') && nodeMetrics[n.id]?.faultState === 'down') {
        return makeInsight(
          'failover_active',
          7,
          'info',
          `Failover Active: ${n.label} is offline, and upstream routing automatically shifted traffic to healthy peers.`,
          n.id,
        );
      }
    }
  }

  // Priority 8: Cache Effective
  for (const n of doc.nodes) {
    if (n.type !== 'cache' && n.type !== 'cdn') continue;
    const m = nodeMetrics[n.id];
    const hitRate = m?.hitRate ?? 0;
    if (m && (m.hitRps ?? 0) > 0 && hitRate >= 0.7) {
      const hitPct = Math.round(hitRate * 100);
      const lat = Number(m.latencyMs.toFixed(1));
      return makeInsight(
        'cache_effective',
        8,
        'info',
        `${n.label} is serving ${hitPct}% of requests directly at ${lat}ms, shielding downstream services from load.`,
        n.id,
      );
    }
  }

  // Priority 9: Default Healthy Idle
  return HEALTHY_IDLE_INSIGHT;
}

export class InsightTracker {
  private activeInsight: Insight | null = null;
  private lastEvaluatedTick = -1;
  private lastSwitchSimTimeSec = 0;

  update(doc: SysDesignDocument, snapshot: SimulationSnapshot): Insight {
    if (this.activeInsight === null) {
      return this.commit(evaluateInsight(doc, snapshot), snapshot);
    }

    const isReset = snapshot.tick < this.lastEvaluatedTick;
    if (!isReset && snapshot.tick % INSIGHT_EVAL_TICK_INTERVAL !== 0) {
      return this.activeInsight;
    }

    this.lastEvaluatedTick = snapshot.tick;
    const candidate = evaluateInsight(doc, snapshot);
    if (isReset) return this.commit(candidate, snapshot);

    if (candidate.ruleId === this.activeInsight.ruleId) {
      this.activeInsight = candidate;
      return candidate;
    }

    const isHigherPriority = candidate.priority < this.activeInsight.priority;
    const cooldownElapsed =
      snapshot.simTimeSec - this.lastSwitchSimTimeSec >= INSIGHT_COOLDOWN_SEC - COOLDOWN_EPSILON;
    if (isHigherPriority || cooldownElapsed) {
      return this.commit(candidate, snapshot);
    }
    return this.activeInsight;
  }

  reset(): void {
    this.activeInsight = null;
    this.lastEvaluatedTick = -1;
    this.lastSwitchSimTimeSec = 0;
  }

  private commit(insight: Insight, snapshot: SimulationSnapshot): Insight {
    this.activeInsight = insight;
    this.lastEvaluatedTick = snapshot.tick;
    this.lastSwitchSimTimeSec = snapshot.simTimeSec;
    return insight;
  }
}
