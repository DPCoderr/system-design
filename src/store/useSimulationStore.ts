import { create } from 'zustand';
import { InsightTracker } from '../engine/insights';
import { SPIKE_DURATION_SEC, SimulationRunner } from '../engine/simulator';
import type {
  EdgeFlow,
  GlobalMetrics,
  HistoryPoint,
  Insight,
  NodeFaultState,
  NodeMetrics,
  SimulationSnapshot,
} from '../engine/types';
import { DEFAULT_SIMULATION_CONFIG } from '../schema/defaults';
import type { SimulationSpeed, SysDesignDocument } from '../schema/types';

export const simulationFlowRef: { current: Record<string, EdgeFlow> } = {
  current: {},
};

const EMPTY_GLOBAL_METRICS: GlobalMetrics = {
  effectiveTrafficRps: 0,
  throughputRps: 0,
  avgLatencyMs: 0,
  totalQueueDepth: 0,
  errorRatePct: 0,
  spikeRemainingSec: 0,
};

let runner: SimulationRunner | null = null;
const insightTracker = new InsightTracker();
let activeDoc: SysDesignDocument | null = null;

function cycleFault(current: NodeFaultState): NodeFaultState {
  if (current === 'healthy') {
    return 'degraded';
  }
  if (current === 'degraded') {
    return 'down';
  }
  return 'healthy';
}

export interface SimulationState {
  isPlaying: boolean;
  speed: SimulationSpeed;
  trafficRps: number;
  failureRate: number;
  faultStates: Record<string, NodeFaultState>;
  snapshot: SimulationSnapshot | null;
  globalMetrics: GlobalMetrics;
  nodeMetrics: Record<string, NodeMetrics>;
  edgeFlows: Record<string, EdgeFlow>;
  history: readonly HistoryPoint[];
  activeInsight: Insight | null;

  syncDocument: (doc: SysDesignDocument, options?: { syncControls?: boolean }) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  setSpeed: (speed: SimulationSpeed) => void;
  setTrafficRps: (rps: number) => void;
  setFailureRate: (rate: number) => void;
  triggerSpike: () => void;
  setNodeFaultState: (nodeId: string, state: NodeFaultState) => void;
  cycleNodeFaultState: (nodeId: string) => void;
  clearFaultStates: () => void;
  stepOnce: () => SimulationSnapshot | null;
  reset: () => void;
}

export const useSimulationStore = create<SimulationState>((set, get) => ({
  isPlaying: false,
  speed: DEFAULT_SIMULATION_CONFIG.speed,
  trafficRps: DEFAULT_SIMULATION_CONFIG.trafficRps,
  failureRate: DEFAULT_SIMULATION_CONFIG.failureRate,
  faultStates: {},
  snapshot: null,
  globalMetrics: EMPTY_GLOBAL_METRICS,
  nodeMetrics: {},
  edgeFlows: {},
  history: [],
  activeInsight: null,

  syncDocument: (doc, options) => {
    activeDoc = doc;
    if (!runner) {
      runner = new SimulationRunner(doc);
    } else {
      runner.updateDocument(doc);
    }

    const validIds = new Set(doc.nodes.map((n) => n.id));
    const nextFaultStates: Record<string, NodeFaultState> = {};
    for (const [id, fault] of Object.entries(get().faultStates)) {
      if (validIds.has(id) && fault !== 'healthy') {
        nextFaultStates[id] = fault;
      }
    }

    if (options?.syncControls) {
      set({
        speed: doc.simulation.speed,
        trafficRps: doc.simulation.trafficRps,
        failureRate: doc.simulation.failureRate,
        faultStates: nextFaultStates,
      });
    } else {
      set({ faultStates: nextFaultStates });
    }
  },

  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),

  setSpeed: (speed) => set({ speed }),
  setTrafficRps: (trafficRps) => set({ trafficRps: Math.max(0, Math.min(20000, trafficRps)) }),
  setFailureRate: (failureRate) => set({ failureRate: Math.max(0, Math.min(50, failureRate)) }),

  triggerSpike: () => {
    runner?.triggerTrafficSpike();
    set((state) => ({
      globalMetrics: {
        ...state.globalMetrics,
        spikeRemainingSec: SPIKE_DURATION_SEC,
      },
    }));
  },

  setNodeFaultState: (nodeId, faultState) => {
    runner?.setNodeFaultState(nodeId, faultState);
    set((state) => {
      const next = { ...state.faultStates };
      if (faultState === 'healthy') {
        delete next[nodeId];
      } else {
        next[nodeId] = faultState;
      }
      return { faultStates: next };
    });
  },

  cycleNodeFaultState: (nodeId) => {
    const current = get().faultStates[nodeId] ?? 'healthy';
    get().setNodeFaultState(nodeId, cycleFault(current));
  },

  clearFaultStates: () => {
    runner?.clearFaultStates();
    set({ faultStates: {} });
  },

  stepOnce: () => {
    if (!runner || !activeDoc) {
      return null;
    }
    const state = get();
    const snapshot = runner.step({
      isPlaying: state.isPlaying,
      speed: state.speed,
      trafficRps: state.trafficRps,
      failureRate: state.failureRate,
    });
    const activeInsight = insightTracker.update(activeDoc, snapshot);
    simulationFlowRef.current = snapshot.edgeFlows;

    set({
      snapshot,
      globalMetrics: snapshot.global,
      nodeMetrics: snapshot.nodeMetrics,
      edgeFlows: snapshot.edgeFlows,
      history: snapshot.history,
      activeInsight,
    });
    return snapshot;
  },

  reset: () => {
    runner?.reset();
    insightTracker.reset();
    simulationFlowRef.current = {};
    set({
      isPlaying: false,
      snapshot: null,
      globalMetrics: EMPTY_GLOBAL_METRICS,
      nodeMetrics: {},
      edgeFlows: {},
      history: [],
      activeInsight: null,
    });
  },
}));
