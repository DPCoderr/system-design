import type { SysDesignConnection, SysDesignNode } from '../schema/types';
import type { NodeFaultState, NodeHealthStatus, NodeMetrics } from './types';

export interface ChaosParams {
  capacityMult: number;
  latencyMult: number;
  extraErrorFrac: number;
}

export const CHAOS_PARAMS: Record<NodeFaultState, ChaosParams> = {
  healthy: { capacityMult: 1.0, latencyMult: 1.0, extraErrorFrac: 0 },
  degraded: { capacityMult: 0.5, latencyMult: 3.0, extraErrorFrac: 0.1 },
  down: { capacityMult: 0, latencyMult: 0, extraErrorFrac: 1.0 },
};

const BLOB_TIER_LATENCY_MULT = {
  hot: 1.0,
  cool: 1.8,
  archive: 5.0,
} as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function safeNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function computeCongestionLatency(
  baseLatencyMs: number,
  utilization: number,
  latencyMult: number,
): number {
  const base = safeNonNegative(baseLatencyMs);
  const u = safeNonNegative(utilization);
  const mult = safeNonNegative(latencyMult);

  let raw: number;
  if (u <= 0.75) {
    raw = base * (1 + 0.35 * u);
  } else if (u < 1.0) {
    raw = base * (1.2625 + 3.5 * Math.pow((u - 0.75) / 0.25, 2));
  } else {
    raw = base * (4.7625 + Math.min(10, (u - 1.0) * 6));
  }
  return safeNonNegative(raw * mult);
}

export function computeNodeStatus(
  faultState: NodeFaultState,
  utilization: number,
  errorRate: number,
): NodeHealthStatus {
  if (faultState === 'down') {
    return 'down';
  }
  if (utilization >= 0.95 || errorRate >= 0.2) {
    return 'critical';
  }
  if (utilization >= 0.75 || errorRate >= 0.05) {
    return 'warning';
  }
  return 'healthy';
}

export function estimateNodeCapacity(node: SysDesignNode, faultState: NodeFaultState): number {
  const { capacityMult } = CHAOS_PARAMS[faultState];
  if (capacityMult <= 0) {
    return 0;
  }

  switch (node.type) {
    case 'client':
      return Number.MAX_SAFE_INTEGER;
    case 'load_balancer':
      return safeNonNegative(node.config.maxRps * capacityMult);
    case 'api_gateway':
      return safeNonNegative(node.config.rateLimitRps * capacityMult);
    case 'cache':
      return safeNonNegative(node.config.maxRps * capacityMult);
    case 'message_queue':
      return safeNonNegative(node.config.maxThroughputRps * capacityMult);
    case 'microservice':
      return safeNonNegative(node.config.instances * node.config.maxRpsPerInstance * capacityMult);
    case 'database': {
      const readMult = node.config.replication === 'read_replica' ? 2.0 : 1.0;
      const weighted =
        node.config.maxReadRps * readMult * node.config.readWriteRatio +
        node.config.maxWriteRps * (1 - node.config.readWriteRatio);
      return safeNonNegative(weighted * capacityMult);
    }
    case 'database_shard': {
      const weighted =
        node.config.maxReadRps * node.config.readWriteRatio +
        node.config.maxWriteRps * (1 - node.config.readWriteRatio);
      return safeNonNegative(weighted * capacityMult);
    }
    case 'cdn':
      return safeNonNegative(node.config.maxRps * capacityMult);
    case 'blob_storage':
      return safeNonNegative(node.config.maxRps * capacityMult);
    default: {
      const exhaustive: never = node;
      throw new Error(`Unsupported node type: ${String(exhaustive)}`);
    }
  }
}

export interface NodeEvaluationContext {
  node: SysDesignNode;
  incomingRps: number;
  upstreamAvgLatencyMs: number;
  faultState: NodeFaultState;
  globalErrorFrac: number;
  dt: number;
  outgoingEdges: readonly SysDesignConnection[];
  nodeById: ReadonlyMap<string, SysDesignNode>;
  getFaultState: (nodeId: string) => NodeFaultState;
  getAssignedIncomingRps: (nodeId: string) => number;
  prevQueueDepth: number;
}

export interface EdgeDispatch {
  edge: SysDesignConnection;
  rps: number;
  errorRatio: number;
  cumulativeLatencyMs: number;
}

export interface NodeEvaluationResult {
  metrics: NodeMetrics;
  dispatches: EdgeDispatch[];
  nextQueueDepth?: number;
  terminalDeliveredRps: number;
  terminalWeightedLatencyMs: number;
}

function getShardSkewMultiplier(targetNode: SysDesignNode | undefined): number {
  if (targetNode?.type === 'database_shard') {
    return safeNonNegative(targetNode.config.trafficSkew) || 1;
  }
  return 1;
}

function distributeByWeights(
  edges: readonly SysDesignConnection[],
  totalRps: number,
  getWeight: (edge: SysDesignConnection) => number,
  errorRatio: number,
  cumulativeLatencyMs: number,
): EdgeDispatch[] {
  if (edges.length === 0 || totalRps <= 0) {
    return edges.map((edge) => ({ edge, rps: 0, errorRatio: 0, cumulativeLatencyMs }));
  }

  const weights = edges.map((edge) => safeNonNegative(getWeight(edge)));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  return edges.map((edge, idx) => {
    const share = totalWeight > 0 ? (weights[idx] ?? 0) / totalWeight : 1 / edges.length;
    return {
      edge,
      rps: safeNonNegative(totalRps * share),
      errorRatio: clamp(errorRatio, 0, 1),
      cumulativeLatencyMs,
    };
  });
}

function evaluateStandardFlow(
  incomingRps: number,
  effectiveCapacity: number,
  baseLatencyMs: number,
  faultState: NodeFaultState,
  globalErrorFrac: number,
  nodeErrorRate = 0,
): {
  processedRps: number;
  errorRps: number;
  successRps: number;
  errorRate: number;
  utilization: number;
  latencyMs: number;
  status: NodeHealthStatus;
} {
  const { latencyMult, extraErrorFrac } = CHAOS_PARAMS[faultState];
  if (faultState === 'down' || effectiveCapacity <= 0) {
    const errRate = incomingRps > 0 ? 1 : 0;
    return {
      processedRps: 0,
      errorRps: incomingRps,
      successRps: 0,
      errorRate: errRate,
      utilization: incomingRps > 0 ? 1 : 0,
      latencyMs: 0,
      status: computeNodeStatus(faultState, incomingRps > 0 ? 1 : 0, errRate),
    };
  }

  const utilization = safeNonNegative(incomingRps / effectiveCapacity);
  const processedRps = Math.min(incomingRps, effectiveCapacity);
  const overloadDropRps = Math.max(0, incomingRps - effectiveCapacity);
  const componentErrorFrac = clamp(globalErrorFrac + extraErrorFrac + nodeErrorRate, 0, 1);
  const errorRps = safeNonNegative(overloadDropRps + processedRps * componentErrorFrac);
  const successRps = Math.max(0, incomingRps - errorRps);
  const errorRate = incomingRps > 0 ? clamp(errorRps / incomingRps, 0, 1) : 0;
  const latencyMs =
    incomingRps > 0 ? computeCongestionLatency(baseLatencyMs, utilization, latencyMult) : 0;
  const status = computeNodeStatus(faultState, utilization, errorRate);

  return {
    processedRps,
    errorRps,
    successRps,
    errorRate,
    utilization,
    latencyMs,
    status,
  };
}

function evaluateCacheOrCdn(
  ctx: NodeEvaluationContext,
  hitRateCfg: number,
  hitLatencyMs: number,
  missLatencyMs: number,
): NodeEvaluationResult {
  const { node, incomingRps, upstreamAvgLatencyMs, faultState, globalErrorFrac, outgoingEdges, nodeById } = ctx;
  const effectiveCapacity = estimateNodeCapacity(node, faultState);

  // Down cache/CDN acts as transparent bypass (0% hit rate, 100% forwarded downstream)
  if (faultState === 'down') {
    const hasDownstream = outgoingEdges.length > 0;
    const forwardedRps = hasDownstream ? incomingRps : 0;
    const errorRps = hasDownstream ? 0 : incomingRps;
    const errorRate = incomingRps > 0 ? clamp(errorRps / incomingRps, 0, 1) : 0;
    const dispatches = distributeByWeights(
      outgoingEdges,
      forwardedRps,
      (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
      0,
      upstreamAvgLatencyMs,
    );
    return {
      metrics: {
        nodeId: node.id,
        incomingRps,
        processedRps: 0,
        successRps: 0,
        errorRps,
        errorRate,
        effectiveCapacity: 0,
        utilization: 0,
        latencyMs: 0,
        cumulativeLatencyMs: upstreamAvgLatencyMs,
        status: 'down',
        faultState,
        hitRps: 0,
        missRps: forwardedRps,
        hitRate: 0,
      },
      dispatches,
      terminalDeliveredRps: 0,
      terminalWeightedLatencyMs: 0,
    };
  }

  const weightedBaseLatency = hitRateCfg * hitLatencyMs + (1 - hitRateCfg) * missLatencyMs;
  const flow = evaluateStandardFlow(
    incomingRps,
    effectiveCapacity,
    weightedBaseLatency,
    faultState,
    globalErrorFrac,
  );
  const { latencyMult } = CHAOS_PARAMS[faultState];
  const hitRps = safeNonNegative(flow.successRps * hitRateCfg);
  const missRps = safeNonNegative(flow.successRps * (1 - hitRateCfg));
  const actualHitLatency =
    incomingRps > 0 ? computeCongestionLatency(hitLatencyMs, flow.utilization, latencyMult) : 0;
  const actualMissLatency =
    incomingRps > 0 ? computeCongestionLatency(missLatencyMs, flow.utilization, latencyMult) : 0;
  const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;

  const dispatches = distributeByWeights(
    outgoingEdges,
    missRps,
    (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
    flow.errorRate,
    upstreamAvgLatencyMs + actualMissLatency,
  );

  const terminalDeliveredRps = outgoingEdges.length > 0 ? hitRps : flow.successRps;
  const terminalWeightedLatencyMs =
    outgoingEdges.length > 0
      ? hitRps * (upstreamAvgLatencyMs + actualHitLatency)
      : flow.successRps * cumulativeLatencyMs;

  return {
    metrics: {
      nodeId: node.id,
      incomingRps,
      processedRps: flow.processedRps,
      successRps: flow.successRps,
      errorRps: flow.errorRps,
      errorRate: flow.errorRate,
      effectiveCapacity,
      utilization: flow.utilization,
      latencyMs: flow.latencyMs,
      cumulativeLatencyMs,
      status: flow.status,
      faultState,
      hitRps,
      missRps,
      hitRate: hitRateCfg,
    },
    dispatches,
    terminalDeliveredRps,
    terminalWeightedLatencyMs,
  };
}

function evaluateLoadBalancer(ctx: NodeEvaluationContext): NodeEvaluationResult {
  const {
    node,
    incomingRps,
    upstreamAvgLatencyMs,
    faultState,
    globalErrorFrac,
    outgoingEdges,
    nodeById,
    getFaultState,
    getAssignedIncomingRps,
  } = ctx;

  if (node.type !== 'load_balancer') {
    throw new Error('Expected load_balancer node');
  }

  const effectiveCapacity = estimateNodeCapacity(node, faultState);
  const flow = evaluateStandardFlow(
    incomingRps,
    effectiveCapacity,
    node.config.baseLatencyMs,
    faultState,
    globalErrorFrac,
  );

  const liveEdges = outgoingEdges.filter((edge) => getFaultState(edge.to) !== 'down');
  let successRps = flow.successRps;
  let errorRps = flow.errorRps;
  let errorRate = flow.errorRate;
  let status = flow.status;

  // All targets down => LB cannot route, drop traffic as errors
  if (outgoingEdges.length > 0 && liveEdges.length === 0 && successRps > 0) {
    errorRps = incomingRps;
    successRps = 0;
    errorRate = incomingRps > 0 ? 1 : 0;
    status = computeNodeStatus(faultState, flow.utilization, errorRate);
  }

  const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;
  const liveDispatches = distributeByWeights(
    liveEdges,
    successRps,
    (edge) => {
      const targetNode = nodeById.get(edge.to);
      const skew = getShardSkewMultiplier(targetNode);
      if (node.config.algorithm === 'weighted') {
        return edge.weight * skew;
      }
      if (node.config.algorithm === 'least_connections' && targetNode) {
        const cap = estimateNodeCapacity(targetNode, getFaultState(targetNode.id));
        const remaining = Math.max(1, cap - getAssignedIncomingRps(targetNode.id));
        return remaining * skew;
      }
      return skew;
    },
    errorRate,
    cumulativeLatencyMs,
  );

  const liveById = new Map(liveDispatches.map((d) => [d.edge.id, d]));
  const dispatches: EdgeDispatch[] = outgoingEdges.map(
    (edge) => liveById.get(edge.id) ?? { edge, rps: 0, errorRatio: 0, cumulativeLatencyMs },
  );

  const isTerminal = outgoingEdges.length === 0;
  return {
    metrics: {
      nodeId: node.id,
      incomingRps,
      processedRps: flow.processedRps,
      successRps,
      errorRps,
      errorRate,
      effectiveCapacity,
      utilization: flow.utilization,
      latencyMs: flow.latencyMs,
      cumulativeLatencyMs,
      status,
      faultState,
    },
    dispatches,
    terminalDeliveredRps: isTerminal ? successRps : 0,
    terminalWeightedLatencyMs: isTerminal ? successRps * cumulativeLatencyMs : 0,
  };
}

function evaluateApiGateway(ctx: NodeEvaluationContext): NodeEvaluationResult {
  const { node, incomingRps, upstreamAvgLatencyMs, faultState, globalErrorFrac, outgoingEdges, nodeById } = ctx;
  if (node.type !== 'api_gateway') {
    throw new Error('Expected api_gateway node');
  }

  const effectiveCapacity = estimateNodeCapacity(node, faultState);
  const flow = evaluateStandardFlow(
    incomingRps,
    effectiveCapacity,
    node.config.baseLatencyMs,
    faultState,
    globalErrorFrac,
  );
  const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;

  let dispatches: EdgeDispatch[];
  if (node.config.routes.length === 0 || outgoingEdges.length === 0) {
    dispatches = distributeByWeights(
      outgoingEdges,
      flow.successRps,
      (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
      flow.errorRate,
      cumulativeLatencyMs,
    );
  } else {
    const edgeWeightMap = new Map<string, number>();
    const matchedEdgeIds = new Set<string>();
    const explicitPctSum = node.config.routes.reduce((sum, r) => sum + (r.trafficPct ?? 0), 0);
    const unspecifiedCount = node.config.routes.filter((r) => r.trafficPct === undefined).length;
    const defaultPct =
      unspecifiedCount > 0 ? Math.max(0, 100 - explicitPctSum) / unspecifiedCount : 0;

    for (const route of node.config.routes) {
      const pct = route.trafficPct ?? defaultPct;
      const matchingEdges = outgoingEdges.filter((edge) => {
        const target = nodeById.get(edge.to);
        return edge.to === route.target || target?.label === route.target;
      });
      if (matchingEdges.length === 0) {
        continue;
      }
      const sharePerEdge = pct / matchingEdges.length;
      for (const edge of matchingEdges) {
        matchedEdgeIds.add(edge.id);
        edgeWeightMap.set(edge.id, (edgeWeightMap.get(edge.id) ?? 0) + sharePerEdge);
      }
    }

    const unmatchedEdges = outgoingEdges.filter((e) => !matchedEdgeIds.has(e.id));
    const allocatedPct = Array.from(edgeWeightMap.values()).reduce((sum, v) => sum + v, 0);
    if (unmatchedEdges.length > 0) {
      const remainingPct = Math.max(0, 100 - allocatedPct);
      const perUnmatched = remainingPct > 0 ? remainingPct / unmatchedEdges.length : 1;
      for (const edge of unmatchedEdges) {
        edgeWeightMap.set(edge.id, perUnmatched * getShardSkewMultiplier(nodeById.get(edge.to)));
      }
    }

    dispatches = distributeByWeights(
      outgoingEdges,
      flow.successRps,
      (edge) => edgeWeightMap.get(edge.id) ?? 0,
      flow.errorRate,
      cumulativeLatencyMs,
    );
  }

  const isTerminal = outgoingEdges.length === 0;
  return {
    metrics: {
      nodeId: node.id,
      incomingRps,
      processedRps: flow.processedRps,
      successRps: flow.successRps,
      errorRps: flow.errorRps,
      errorRate: flow.errorRate,
      effectiveCapacity,
      utilization: flow.utilization,
      latencyMs: flow.latencyMs,
      cumulativeLatencyMs,
      status: flow.status,
      faultState,
    },
    dispatches,
    terminalDeliveredRps: isTerminal ? flow.successRps : 0,
    terminalWeightedLatencyMs: isTerminal ? flow.successRps * cumulativeLatencyMs : 0,
  };
}

function evaluateMessageQueue(ctx: NodeEvaluationContext): NodeEvaluationResult {
  const {
    node,
    incomingRps,
    upstreamAvgLatencyMs,
    faultState,
    globalErrorFrac,
    dt,
    outgoingEdges,
    nodeById,
    getFaultState,
    getAssignedIncomingRps,
    prevQueueDepth,
  } = ctx;

  if (node.type !== 'message_queue') {
    throw new Error('Expected message_queue node');
  }

  const { maxQueueDepth, baseLatencyMs } = node.config;
  const effectiveCapacity = estimateNodeCapacity(node, faultState);
  const { latencyMult, extraErrorFrac } = CHAOS_PARAMS[faultState];

  if (faultState === 'down' || effectiveCapacity <= 0) {
    const errorRate = incomingRps > 0 ? 1 : 0;
    return {
      metrics: {
        nodeId: node.id,
        incomingRps,
        processedRps: 0,
        successRps: 0,
        errorRps: incomingRps,
        errorRate,
        effectiveCapacity: 0,
        utilization: incomingRps > 0 ? 1 : 0,
        latencyMs: 0,
        cumulativeLatencyMs: upstreamAvgLatencyMs,
        status: 'down',
        faultState,
        queueDepth: prevQueueDepth,
        maxQueueDepth,
      },
      dispatches: outgoingEdges.map((edge) => ({
        edge,
        rps: 0,
        errorRatio: 0,
        cumulativeLatencyMs: upstreamAvgLatencyMs,
      })),
      nextQueueDepth: prevQueueDepth,
      terminalDeliveredRps: 0,
      terminalWeightedLatencyMs: 0,
    };
  }

  let consumerCap: number;
  if (outgoingEdges.length === 0) {
    consumerCap = effectiveCapacity;
  } else {
    consumerCap = 0;
    const seenTargets = new Set<string>();
    for (const edge of outgoingEdges) {
      if (seenTargets.has(edge.to)) {
        continue;
      }
      seenTargets.add(edge.to);
      const target = nodeById.get(edge.to);
      if (!target) {
        continue;
      }
      const targetCap = estimateNodeCapacity(target, getFaultState(target.id));
      const remaining = Math.max(0, targetCap - getAssignedIncomingRps(target.id));
      consumerCap += Math.min(remaining, effectiveCapacity);
    }
  }

  const safeDt = dt > 0 ? dt : 0.1;
  const available = safeNonNegative(prevQueueDepth) + incomingRps * safeDt;
  const drainRate = Math.min(effectiveCapacity, consumerCap);
  const deliveredMsgs = Math.min(available, drainRate * safeDt);
  let nextDepth = Math.max(0, available - deliveredMsgs);
  let droppedMsgs = 0;
  if (nextDepth > maxQueueDepth) {
    droppedMsgs = nextDepth - maxQueueDepth;
    nextDepth = maxQueueDepth;
  }

  const outRps = safeNonNegative(deliveredMsgs / safeDt);
  const droppedRps = safeNonNegative(droppedMsgs / safeDt);
  const componentErrorFrac = clamp(globalErrorFrac + extraErrorFrac, 0, 1);
  const errorRps = safeNonNegative(droppedRps + outRps * componentErrorFrac);
  const successRps = safeNonNegative(outRps * (1 - componentErrorFrac));
  const denomRps = Math.max(incomingRps, outRps);
  const errorRate = denomRps > 0 ? clamp(errorRps / denomRps, 0, 1) : 0;

  const throughputUtil = safeNonNegative(incomingRps / effectiveCapacity);
  const bufferUtil = safeNonNegative(nextDepth / Math.max(1, maxQueueDepth));
  const utilization = Math.max(throughputUtil, bufferUtil);

  const queueDelayMs = (nextDepth / Math.max(1, consumerCap)) * 1000;
  const latencyMs =
    incomingRps > 0 || nextDepth > 0
      ? Math.min(60000, safeNonNegative((baseLatencyMs + queueDelayMs) * latencyMult))
      : 0;
  const cumulativeLatencyMs = upstreamAvgLatencyMs + latencyMs;
  const status = computeNodeStatus(faultState, utilization, errorRate);

  const dispatches = distributeByWeights(
    outgoingEdges,
    successRps,
    (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
    errorRate,
    cumulativeLatencyMs,
  );

  const isTerminal = outgoingEdges.length === 0;
  return {
    metrics: {
      nodeId: node.id,
      incomingRps,
      processedRps: outRps,
      successRps,
      errorRps,
      errorRate,
      effectiveCapacity,
      utilization,
      latencyMs,
      cumulativeLatencyMs,
      status,
      faultState,
      queueDepth: nextDepth,
      maxQueueDepth,
    },
    dispatches,
    nextQueueDepth: nextDepth,
    terminalDeliveredRps: isTerminal ? successRps : 0,
    terminalWeightedLatencyMs: isTerminal ? successRps * cumulativeLatencyMs : 0,
  };
}

export function evaluateNode(ctx: NodeEvaluationContext): NodeEvaluationResult {
  const { node, incomingRps, upstreamAvgLatencyMs, faultState, globalErrorFrac, outgoingEdges, nodeById } = ctx;

  switch (node.type) {
    case 'client': {
      const emittedRps = faultState === 'down' ? 0 : incomingRps;
      const errorRps = faultState === 'down' ? incomingRps : 0;
      const errorRate = incomingRps > 0 ? errorRps / incomingRps : 0;
      const dispatches = distributeByWeights(
        outgoingEdges,
        emittedRps,
        (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
        errorRate,
        0,
      );
      return {
        metrics: {
          nodeId: node.id,
          incomingRps,
          processedRps: emittedRps,
          successRps: emittedRps,
          errorRps,
          errorRate,
          effectiveCapacity: Number.MAX_SAFE_INTEGER,
          utilization: 0,
          latencyMs: 0,
          cumulativeLatencyMs: 0,
          status: faultState === 'down' ? 'down' : 'healthy',
          faultState,
        },
        dispatches,
        terminalDeliveredRps: outgoingEdges.length === 0 ? emittedRps : 0,
        terminalWeightedLatencyMs: 0,
      };
    }

    case 'load_balancer':
      return evaluateLoadBalancer(ctx);

    case 'api_gateway':
      return evaluateApiGateway(ctx);

    case 'cache':
      return evaluateCacheOrCdn(
        ctx,
        node.config.hitRate,
        node.config.hitLatencyMs,
        node.config.missLatencyMs,
      );

    case 'cdn':
      return evaluateCacheOrCdn(
        ctx,
        node.config.hitRate,
        node.config.edgeLatencyMs,
        node.config.originLatencyMs,
      );

    case 'message_queue':
      return evaluateMessageQueue(ctx);

    case 'microservice': {
      const effectiveCapacity = estimateNodeCapacity(node, faultState);
      const flow = evaluateStandardFlow(
        incomingRps,
        effectiveCapacity,
        node.config.baseLatencyMs,
        faultState,
        globalErrorFrac,
        node.config.errorRate,
      );
      const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;
      const dispatches = distributeByWeights(
        outgoingEdges,
        flow.successRps,
        (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
        flow.errorRate,
        cumulativeLatencyMs,
      );
      const isTerminal = outgoingEdges.length === 0;
      return {
        metrics: {
          nodeId: node.id,
          incomingRps,
          processedRps: flow.processedRps,
          successRps: flow.successRps,
          errorRps: flow.errorRps,
          errorRate: flow.errorRate,
          effectiveCapacity,
          utilization: flow.utilization,
          latencyMs: flow.latencyMs,
          cumulativeLatencyMs,
          status: flow.status,
          faultState,
        },
        dispatches,
        terminalDeliveredRps: isTerminal ? flow.successRps : 0,
        terminalWeightedLatencyMs: isTerminal ? flow.successRps * cumulativeLatencyMs : 0,
      };
    }

    case 'database':
    case 'database_shard': {
      const effectiveCapacity = estimateNodeCapacity(node, faultState);
      const flow = evaluateStandardFlow(
        incomingRps,
        effectiveCapacity,
        node.config.baseLatencyMs,
        faultState,
        globalErrorFrac,
      );
      const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;
      const readRps = safeNonNegative(flow.successRps * node.config.readWriteRatio);
      const writeRps = safeNonNegative(flow.successRps * (1 - node.config.readWriteRatio));
      const dispatches = distributeByWeights(
        outgoingEdges,
        flow.successRps,
        (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
        flow.errorRate,
        cumulativeLatencyMs,
      );
      const isTerminal = outgoingEdges.length === 0;
      return {
        metrics: {
          nodeId: node.id,
          incomingRps,
          processedRps: flow.processedRps,
          successRps: flow.successRps,
          errorRps: flow.errorRps,
          errorRate: flow.errorRate,
          effectiveCapacity,
          utilization: flow.utilization,
          latencyMs: flow.latencyMs,
          cumulativeLatencyMs,
          status: flow.status,
          faultState,
          readRps,
          writeRps,
          throughputRps: flow.successRps,
        },
        dispatches,
        terminalDeliveredRps: isTerminal ? flow.successRps : 0,
        terminalWeightedLatencyMs: isTerminal ? flow.successRps * cumulativeLatencyMs : 0,
      };
    }

    case 'blob_storage': {
      const effectiveCapacity = estimateNodeCapacity(node, faultState);
      const tierMult = BLOB_TIER_LATENCY_MULT[node.config.storageTier];
      const flow = evaluateStandardFlow(
        incomingRps,
        effectiveCapacity,
        node.config.baseLatencyMs * tierMult,
        faultState,
        globalErrorFrac,
      );
      const cumulativeLatencyMs = upstreamAvgLatencyMs + flow.latencyMs;
      const dispatches = distributeByWeights(
        outgoingEdges,
        flow.successRps,
        (edge) => edge.weight * getShardSkewMultiplier(nodeById.get(edge.to)),
        flow.errorRate,
        cumulativeLatencyMs,
      );
      const isTerminal = outgoingEdges.length === 0;
      return {
        metrics: {
          nodeId: node.id,
          incomingRps,
          processedRps: flow.processedRps,
          successRps: flow.successRps,
          errorRps: flow.errorRps,
          errorRate: flow.errorRate,
          effectiveCapacity,
          utilization: flow.utilization,
          latencyMs: flow.latencyMs,
          cumulativeLatencyMs,
          status: flow.status,
          faultState,
        },
        dispatches,
        terminalDeliveredRps: isTerminal ? flow.successRps : 0,
        terminalWeightedLatencyMs: isTerminal ? flow.successRps * cumulativeLatencyMs : 0,
      };
    }

    default: {
      const exhaustive: never = node;
      throw new Error(`Unsupported node type: ${String(exhaustive)}`);
    }
  }
}
