import type { SysDesignDocument } from '../schema/types';
import { clamp, evaluateNode, safeNonNegative } from './evaluators';
import { buildTopology, type TopologyGraph } from './topology';
import type {
  EdgeFlow,
  HistoryPoint,
  NodeFaultState,
  NodeMetrics,
  SimulationControls,
  SimulationSnapshot,
} from './types';

export const TICK_INTERVAL_MS = 100;
export const BASE_TICK_DT_SEC = TICK_INTERVAL_MS / 1000;
export const SPIKE_MULTIPLIER = 3.0;
export const SPIKE_DURATION_SEC = 5.0;
export const HISTORY_MAX_POINTS = 60;

export class SimulationRunner {
  private topology: TopologyGraph;
  private faultStates = new Map<string, NodeFaultState>();
  private queueDepths = new Map<string, number>();
  private history: HistoryPoint[] = [];
  private tickCount = 0;
  private simTimeSec = 0;
  private lastHistorySampleSec = -1;
  private spikeRemainingSec = 0;

  constructor(doc: SysDesignDocument) {
    this.topology = buildTopology(doc);
  }

  public updateDocument(doc: SysDesignDocument): void {
    this.topology = buildTopology(doc);

    const validIds = new Set(doc.nodes.map((n) => n.id));
    for (const id of this.faultStates.keys()) {
      if (!validIds.has(id)) {
        this.faultStates.delete(id);
      }
    }
    for (const id of this.queueDepths.keys()) {
      if (!validIds.has(id)) {
        this.queueDepths.delete(id);
      }
    }
  }

  public setNodeFaultState(nodeId: string, state: NodeFaultState): void {
    if (state === 'healthy') {
      this.faultStates.delete(nodeId);
    } else {
      this.faultStates.set(nodeId, state);
    }
  }

  public getNodeFaultState(nodeId: string): NodeFaultState {
    return this.faultStates.get(nodeId) ?? 'healthy';
  }

  public clearFaultStates(): void {
    this.faultStates.clear();
  }

  public triggerTrafficSpike(): void {
    this.spikeRemainingSec = SPIKE_DURATION_SEC;
  }

  public reset(): void {
    this.queueDepths.clear();
    this.history = [];
    this.tickCount = 0;
    this.simTimeSec = 0;
    this.lastHistorySampleSec = -1;
    this.spikeRemainingSec = 0;
  }

  public step(controls: SimulationControls): SimulationSnapshot {
    const dt = BASE_TICK_DT_SEC * controls.speed;
    const isSpiking = this.spikeRemainingSec > 0;
    const effectiveTrafficRps = safeNonNegative(
      clamp(controls.trafficRps, 0, 20000) * (isSpiking ? SPIKE_MULTIPLIER : 1),
    );
    const globalErrorFrac = clamp(controls.failureRate, 0, 50) / 100;

    const incomingRps = new Map<string, number>();
    const incomingWeightedLatency = new Map<string, number>();

    this.injectSourceTraffic(effectiveTrafficRps, incomingRps);

    const nodeMetrics: Record<string, NodeMetrics> = {};
    const edgeFlows: Record<string, EdgeFlow> = {};

    let totalDeliveredRps = 0;
    let totalDeliveredWeightedLatency = 0;
    let totalErrorRps = 0;
    let totalQueueDepth = 0;

    for (const nodeId of this.topology.order) {
      const node = this.topology.nodeById.get(nodeId);
      if (!node) {
        continue;
      }

      const nodeInRps = safeNonNegative(incomingRps.get(nodeId) ?? 0);
      const nodeWeightedLat = safeNonNegative(incomingWeightedLatency.get(nodeId) ?? 0);
      const upstreamAvgLatencyMs = nodeInRps > 0 ? nodeWeightedLat / nodeInRps : 0;

      const allOutgoing = this.topology.outgoingByNode.get(nodeId) ?? [];
      const activeOutgoing = allOutgoing.filter((edge) => !this.topology.backEdgeIds.has(edge.id));

      const result = evaluateNode({
        node,
        incomingRps: nodeInRps,
        upstreamAvgLatencyMs,
        faultState: this.getNodeFaultState(nodeId),
        globalErrorFrac,
        dt,
        outgoingEdges: activeOutgoing,
        nodeById: this.topology.nodeById,
        getFaultState: (id) => this.getNodeFaultState(id),
        getAssignedIncomingRps: (id) => incomingRps.get(id) ?? 0,
        prevQueueDepth: this.queueDepths.get(nodeId) ?? 0,
      });

      nodeMetrics[nodeId] = result.metrics;
      totalErrorRps += result.metrics.errorRps;
      totalDeliveredRps += result.terminalDeliveredRps;
      totalDeliveredWeightedLatency += result.terminalWeightedLatencyMs;

      if (result.nextQueueDepth !== undefined) {
        this.queueDepths.set(nodeId, result.nextQueueDepth);
        totalQueueDepth += Math.round(result.nextQueueDepth);
      }

      for (const dispatch of result.dispatches) {
        edgeFlows[dispatch.edge.id] = {
          edgeId: dispatch.edge.id,
          from: dispatch.edge.from,
          to: dispatch.edge.to,
          rps: dispatch.rps,
          errorRatio: dispatch.errorRatio,
          protocol: dispatch.edge.protocol,
          targetUtilization: 0,
        };
        if (dispatch.rps > 0) {
          incomingRps.set(dispatch.edge.to, (incomingRps.get(dispatch.edge.to) ?? 0) + dispatch.rps);
          incomingWeightedLatency.set(
            dispatch.edge.to,
            (incomingWeightedLatency.get(dispatch.edge.to) ?? 0) +
              dispatch.rps * dispatch.cumulativeLatencyMs,
          );
        }
      }

      // Record zero-flow entries for cycle back-edges so UI/overlay has complete edge map
      for (const edge of allOutgoing) {
        if (this.topology.backEdgeIds.has(edge.id)) {
          edgeFlows[edge.id] = {
            edgeId: edge.id,
            from: edge.from,
            to: edge.to,
            rps: 0,
            errorRatio: 0,
            protocol: edge.protocol,
            targetUtilization: 0,
          };
        }
      }
    }

    // Populate targetUtilization on every edge now that all nodes have been evaluated
    for (const flow of Object.values(edgeFlows)) {
      flow.targetUtilization = nodeMetrics[flow.to]?.utilization ?? 0;
    }

    const throughputRps = Math.min(effectiveTrafficRps, safeNonNegative(totalDeliveredRps));
    const avgLatencyMs =
      totalDeliveredRps > 0 ? safeNonNegative(totalDeliveredWeightedLatency / totalDeliveredRps) : 0;
    const errorRatePct =
      effectiveTrafficRps > 0
        ? clamp((totalErrorRps / Math.max(1, effectiveTrafficRps)) * 100, 0, 100)
        : 0;

    this.tickCount += 1;
    this.simTimeSec = Number((this.simTimeSec + dt).toFixed(4));
    if (this.spikeRemainingSec > 0) {
      this.spikeRemainingSec = Math.max(0, Number((this.spikeRemainingSec - dt).toFixed(4)));
    }

    if (
      this.lastHistorySampleSec < 0 ||
      this.simTimeSec - this.lastHistorySampleSec >= 1.0 - 1e-9
    ) {
      this.lastHistorySampleSec = this.simTimeSec;
      this.history.push({
        timeSec: this.simTimeSec,
        throughputRps,
        avgLatencyMs,
        totalQueueDepth,
        errorRatePct,
      });
      if (this.history.length > HISTORY_MAX_POINTS) {
        this.history.shift();
      }
    }

    return {
      tick: this.tickCount,
      simTimeSec: this.simTimeSec,
      global: {
        effectiveTrafficRps,
        throughputRps,
        avgLatencyMs,
        totalQueueDepth,
        errorRatePct,
        spikeRemainingSec: this.spikeRemainingSec,
      },
      nodeMetrics,
      edgeFlows,
      history: [...this.history],
    };
  }

  private injectSourceTraffic(
    effectiveTrafficRps: number,
    incomingRps: Map<string, number>,
  ): void {
    if (effectiveTrafficRps <= 0 || this.topology.entryNodeIds.length === 0) {
      return;
    }

    const entryNodes = this.topology.entryNodeIds
      .map((id) => this.topology.nodeById.get(id))
      .filter((n): n is NonNullable<typeof n> => n !== undefined);

    const allClients = entryNodes.every((n) => n.type === 'client');
    if (allClients) {
      const totalShare = entryNodes.reduce(
        (sum, n) => sum + (n.type === 'client' ? safeNonNegative(n.config.baseTrafficShare) : 1),
        0,
      );
      for (const node of entryNodes) {
        const share =
          totalShare > 0 && node.type === 'client'
            ? safeNonNegative(node.config.baseTrafficShare) / totalShare
            : 1 / entryNodes.length;
        incomingRps.set(node.id, effectiveTrafficRps * share);
      }
      return;
    }

    const perEntry = effectiveTrafficRps / entryNodes.length;
    for (const node of entryNodes) {
      incomingRps.set(node.id, perEntry);
    }
  }
}
