import { describe, expect, it } from 'vitest';
import {
  evaluateInsight,
  INSIGHT_COOLDOWN_SEC,
  INSIGHT_EVAL_TICK_INTERVAL,
  InsightTracker,
} from '../../src/engine/insights';
import type { GlobalMetrics, NodeMetrics, SimulationSnapshot } from '../../src/engine/types';
import type { SysDesignDocument, SysDesignNode } from '../../src/schema/types';
import { validateSysDesignDocument } from '../../src/schema/validators';

function makeDoc(
  nodes: Array<Record<string, unknown>>,
  connections: Array<Record<string, unknown>> = [],
  groups: Array<Record<string, unknown>> = [],
): SysDesignDocument {
  const result = validateSysDesignDocument({
    version: '1.0',
    system: { name: 'Insight Test System' },
    groups,
    nodes,
    connections,
  });
  if (!result.success || !result.document) {
    throw new Error(`Invalid test document: ${JSON.stringify(result.errors)}`);
  }
  return result.document;
}

function makeMetrics(nodeId: string, overrides: Partial<NodeMetrics> = {}): NodeMetrics {
  return {
    nodeId,
    incomingRps: 500,
    processedRps: 500,
    successRps: 500,
    errorRps: 0,
    errorRate: 0,
    effectiveCapacity: 2000,
    utilization: 0.25,
    latencyMs: 10,
    cumulativeLatencyMs: 10,
    status: 'healthy',
    faultState: 'healthy',
    ...overrides,
  };
}

function makeSnapshot(
  nodeMetrics: Record<string, NodeMetrics>,
  overrides: {
    tick?: number;
    simTimeSec?: number;
    global?: Partial<GlobalMetrics>;
  } = {},
): SimulationSnapshot {
  return {
    tick: overrides.tick ?? 5,
    simTimeSec: overrides.simTimeSec ?? 0.5,
    global: {
      effectiveTrafficRps: 1000,
      throughputRps: 1000,
      avgLatencyMs: 20,
      totalQueueDepth: 0,
      errorRatePct: 0,
      spikeRemainingSec: 0,
      ...overrides.global,
    },
    nodeMetrics,
    edgeFlows: {},
    history: [],
  };
}

describe('evaluateInsight — individual rules', () => {
  it('Rule 1 (spof_down): triggers when load_balancer or api_gateway is down and errorRatePct > 50', () => {
    const doc = makeDoc([
      { id: 'lb', type: 'load_balancer', label: 'Edge LB' },
      { id: 'api', type: 'microservice', label: 'API Service' },
    ]);
    const snapshot = makeSnapshot(
      {
        lb: makeMetrics('lb', { faultState: 'down', status: 'down', utilization: 0 }),
        api: makeMetrics('api'),
      },
      { global: { errorRatePct: 75 } },
    );

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'spof_down',
      priority: 1,
      severity: 'critical',
      nodeId: 'lb',
      message:
        'Single Point of Failure: Edge LB is down, blocking incoming traffic. Add redundancy or restore the node.',
    });

    // Also works for api_gateway
    const gwDoc = makeDoc([{ id: 'gw', type: 'api_gateway', label: 'Public Gateway' }]);
    const gwSnap = makeSnapshot(
      { gw: makeMetrics('gw', { faultState: 'down', status: 'down' }) },
      { global: { errorRatePct: 50.1 } },
    );
    expect(evaluateInsight(gwDoc, gwSnap).ruleId).toBe('spof_down');
    expect(evaluateInsight(gwDoc, gwSnap).message).toContain('Public Gateway');
  });

  it('Rule 2 (cache_stampede): triggers when cache/cdn is down and a reachable downstream DB has utilization > 0.85', () => {
    const doc = makeDoc(
      [
        { id: 'redis', type: 'cache', label: 'Redis Cache' },
        { id: 'svc', type: 'microservice', label: 'Order Service' },
        { id: 'db', type: 'database', label: 'Primary DB' },
      ],
      [
        { from: 'redis', to: 'svc' },
        { from: 'svc', to: 'db' },
      ],
    );
    const snapshot = makeSnapshot({
      redis: makeMetrics('redis', { faultState: 'down', status: 'down', utilization: 0 }),
      svc: makeMetrics('svc', { utilization: 0.6 }),
      db: makeMetrics('db', { utilization: 0.92 }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'cache_stampede',
      priority: 2,
      severity: 'critical',
      nodeId: 'redis',
      message:
        'Cache Stampede: Redis Cache is offline, sending 100% of traffic straight to the database and overloading it.',
    });
  });

  it('Rule 2 (cache_stampede): handles cycles in graph safely and ignores unreachable overloaded DBs', () => {
    const doc = makeDoc(
      [
        { id: 'cdn', type: 'cdn', label: 'Edge CDN' },
        { id: 'svc', type: 'microservice', label: 'Service' },
        { id: 'other_db', type: 'database', label: 'Unrelated DB' },
      ],
      [
        { from: 'cdn', to: 'svc' },
        { from: 'svc', to: 'cdn' },
      ],
    );
    const snapshot = makeSnapshot({
      cdn: makeMetrics('cdn', { faultState: 'down', status: 'down', utilization: 0 }),
      svc: makeMetrics('svc', { utilization: 0.3 }),
      other_db: makeMetrics('other_db', { utilization: 0.9 }),
    });

    expect(evaluateInsight(doc, snapshot).ruleId).not.toBe('cache_stampede');
  });

  it('Rule 3 (queue_overflow): triggers when message_queue has queueDepth >= maxQueueDepth * 0.95', () => {
    const doc = makeDoc([
      { id: 'mq', type: 'message_queue', label: 'Kafka Events', config: { maxQueueDepth: 1000 } },
    ]);
    const snapshot = makeSnapshot({
      mq: makeMetrics('mq', { queueDepth: 950, maxQueueDepth: 1000, utilization: 0.8 }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'queue_overflow',
      priority: 3,
      severity: 'critical',
      nodeId: 'mq',
      message:
        'Queue Overflow: Kafka Events buffer is full — downstream consumers are too slow, causing dropped messages.',
    });
  });

  it('Rule 4 (hot_shard): triggers when a database_shard has u > 0.85 and sibling in same group has u < 0.50', () => {
    const doc = makeDoc(
      [
        { id: 's1', type: 'database_shard', label: 'Shard A', group: 'shards' },
        { id: 's2', type: 'database_shard', label: 'Shard B', group: 'shards' },
      ],
      [],
      [{ id: 'shards', label: 'DB Shards' }],
    );
    const snapshot = makeSnapshot({
      s1: makeMetrics('s1', { utilization: 0.91 }),
      s2: makeMetrics('s2', { utilization: 0.32 }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'hot_shard',
      priority: 4,
      severity: 'warning',
      nodeId: 's1',
      message:
        'Hot Shard Detected: Shard A is receiving disproportionate traffic while sibling shards sit idle. Check shard key skew.',
    });
  });

  it('Rule 5 (node_overloaded): triggers when any non-down node has utilization >= 0.95', () => {
    const doc = makeDoc([{ id: 'api', type: 'microservice', label: 'Billing API' }]);
    const snapshot = makeSnapshot({
      api: makeMetrics('api', {
        incomingRps: 2450.6,
        effectiveCapacity: 2000.2,
        utilization: 1.225,
      }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'node_overloaded',
      priority: 5,
      severity: 'critical',
      nodeId: 'api',
      message:
        'Bottleneck on Billing API: Incoming load (2451 rps) exceeds capacity (2000 rps), spiking latency and errors.',
    });
  });

  it('Rule 6 (queue_buffering): triggers when message_queue has 0 < queueDepth < maxQueueDepth * 0.95', () => {
    const doc = makeDoc([
      { id: 'mq', type: 'message_queue', label: 'Order Queue', config: { maxQueueDepth: 2000 } },
    ]);
    const snapshot = makeSnapshot({
      mq: makeMetrics('mq', { queueDepth: 420, maxQueueDepth: 2000, utilization: 0.5 }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'queue_buffering',
      priority: 6,
      severity: 'warning',
      nodeId: 'mq',
      message:
        'Message broker (Order Queue) is buffering spike traffic between producers and databases, preventing overload.',
    });
  });

  it('Rule 7 (failover_active): triggers when microservice or database is down and errorRatePct < 10', () => {
    const doc = makeDoc([
      { id: 'svc1', type: 'microservice', label: 'Auth Node 1' },
      { id: 'svc2', type: 'microservice', label: 'Auth Node 2' },
    ]);
    const snapshot = makeSnapshot(
      {
        svc1: makeMetrics('svc1', { faultState: 'down', status: 'down', utilization: 0 }),
        svc2: makeMetrics('svc2', { utilization: 0.65 }),
      },
      { global: { errorRatePct: 2.5 } },
    );

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'failover_active',
      priority: 7,
      severity: 'info',
      nodeId: 'svc1',
      message:
        'Failover Active: Auth Node 1 is offline, and upstream routing automatically shifted traffic to healthy peers.',
    });
  });

  it('Rule 8 (cache_effective): triggers when cache/cdn has hitRps > 0 and hitRate >= 0.70', () => {
    const doc = makeDoc([{ id: 'cache', type: 'cache', label: 'Session Redis' }]);
    const snapshot = makeSnapshot({
      cache: makeMetrics('cache', {
        hitRps: 850,
        hitRate: 0.854,
        latencyMs: 1.56,
        utilization: 0.2,
      }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'cache_effective',
      priority: 8,
      severity: 'info',
      nodeId: 'cache',
      message:
        'Session Redis is serving 85% of requests directly at 1.6ms, shielding downstream services from load.',
    });
  });

  it('Rule 9 (healthy_idle): returns default fallback when no higher-priority rule matches', () => {
    const doc = makeDoc([{ id: 'svc', type: 'microservice', label: 'Core API' }]);
    const snapshot = makeSnapshot({
      svc: makeMetrics('svc', { utilization: 0.4 }),
    });

    const insight = evaluateInsight(doc, snapshot);
    expect(insight).toEqual({
      ruleId: 'healthy_idle',
      priority: 9,
      severity: 'info',
      message:
        'System healthy: Traffic is flowing smoothly within capacity limits. Try raising Traffic or clicking a node to test failures.',
    });
  });
});

describe('evaluateInsight — priority ordering', () => {
  it('spof_down (1) overrides cache_effective (8)', () => {
    const doc = makeDoc([
      { id: 'lb', type: 'load_balancer', label: 'Main LB' },
      { id: 'cache', type: 'cache', label: 'Redis' },
    ]);
    const snapshot = makeSnapshot(
      {
        lb: makeMetrics('lb', { faultState: 'down', status: 'down', utilization: 0 }),
        cache: makeMetrics('cache', { hitRps: 900, hitRate: 0.9, latencyMs: 2 }),
      },
      { global: { errorRatePct: 80 } },
    );

    expect(evaluateInsight(doc, snapshot).ruleId).toBe('spof_down');
  });

  it('cache_stampede (2) overrides node_overloaded (5)', () => {
    const doc = makeDoc(
      [
        { id: 'cache', type: 'cache', label: 'Redis' },
        { id: 'db', type: 'database', label: 'Postgres' },
      ],
      [{ from: 'cache', to: 'db' }],
    );
    const snapshot = makeSnapshot({
      cache: makeMetrics('cache', { faultState: 'down', status: 'down', utilization: 0 }),
      db: makeMetrics('db', { utilization: 1.15, incomingRps: 2300, effectiveCapacity: 2000 }),
    });

    expect(evaluateInsight(doc, snapshot).ruleId).toBe('cache_stampede');
  });

  it('queue_overflow (3) overrides queue_buffering (6) and node_overloaded (5)', () => {
    const doc = makeDoc([
      { id: 'mq', type: 'message_queue', label: 'Event Bus', config: { maxQueueDepth: 1000 } },
      { id: 'svc', type: 'microservice', label: 'Worker' },
    ]);
    const snapshot = makeSnapshot({
      mq: makeMetrics('mq', { queueDepth: 990, maxQueueDepth: 1000, utilization: 1.0 }),
      svc: makeMetrics('svc', { utilization: 1.05 }),
    });

    expect(evaluateInsight(doc, snapshot).ruleId).toBe('queue_overflow');
  });
});

describe('InsightTracker — cadence and hysteresis cooldown', () => {
  const baseNodes: Array<Partial<SysDesignNode> & Record<string, unknown>> = [
    { id: 'lb', type: 'load_balancer', label: 'Edge LB' },
    { id: 'cache', type: 'cache', label: 'Redis' },
    { id: 'svc', type: 'microservice', label: 'API' },
  ];
  const doc = makeDoc(baseNodes);

  it('exports expected cadence and cooldown constants', () => {
    expect(INSIGHT_EVAL_TICK_INTERVAL).toBe(5);
    expect(INSIGHT_COOLDOWN_SEC).toBe(3.0);
  });

  it('evaluates immediately on first update, then only on multiples of 5 ticks', () => {
    const tracker = new InsightTracker();

    const first = tracker.update(
      doc,
      makeSnapshot(
        { lb: makeMetrics('lb'), cache: makeMetrics('cache'), svc: makeMetrics('svc') },
        { tick: 1, simTimeSec: 0.1 },
      ),
    );
    expect(first.ruleId).toBe('healthy_idle');

    // Tick 2..4 should not re-evaluate even if an overload happens
    const overloadedMetrics = {
      lb: makeMetrics('lb'),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 1.1, incomingRps: 2200, effectiveCapacity: 2000 }),
    };
    expect(
      tracker.update(doc, makeSnapshot(overloadedMetrics, { tick: 2, simTimeSec: 0.2 })).ruleId,
    ).toBe('healthy_idle');
    expect(
      tracker.update(doc, makeSnapshot(overloadedMetrics, { tick: 4, simTimeSec: 0.4 })).ruleId,
    ).toBe('healthy_idle');

    // Tick 5 triggers evaluation and higher-priority escalation switches immediately
    expect(
      tracker.update(doc, makeSnapshot(overloadedMetrics, { tick: 5, simTimeSec: 0.5 })).ruleId,
    ).toBe('node_overloaded');
  });

  it('holds lower-priority transitions during 3.0s cooldown and switches once >= 3.0s elapses', () => {
    const tracker = new InsightTracker();

    const overloaded = {
      lb: makeMetrics('lb'),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 1.1, incomingRps: 2200, effectiveCapacity: 2000 }),
    };
    const healthy = {
      lb: makeMetrics('lb'),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 0.3 }),
    };

    // Start in node_overloaded at t=0.5s
    expect(tracker.update(doc, makeSnapshot(overloaded, { tick: 5, simTimeSec: 0.5 })).ruleId).toBe(
      'node_overloaded',
    );

    // At t=1.5s (1.0s elapsed < 3.0s), healthy_idle (priority 9) is held back
    expect(tracker.update(doc, makeSnapshot(healthy, { tick: 15, simTimeSec: 1.5 })).ruleId).toBe(
      'node_overloaded',
    );

    // At t=3.0s (2.5s elapsed < 3.0s), still held back
    expect(tracker.update(doc, makeSnapshot(healthy, { tick: 30, simTimeSec: 3.0 })).ruleId).toBe(
      'node_overloaded',
    );

    // At t=3.5s (3.0s elapsed >= 3.0s), switches to healthy_idle
    expect(tracker.update(doc, makeSnapshot(healthy, { tick: 35, simTimeSec: 3.5 })).ruleId).toBe(
      'healthy_idle',
    );
  });

  it('escalates immediately to higher priority during cooldown and resets cleanly', () => {
    const tracker = new InsightTracker();

    const overloaded = {
      lb: makeMetrics('lb'),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 1.1, incomingRps: 2200, effectiveCapacity: 2000 }),
    };
    const spofDown = {
      lb: makeMetrics('lb', { faultState: 'down', status: 'down', utilization: 0 }),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 0 }),
    };

    expect(tracker.update(doc, makeSnapshot(overloaded, { tick: 5, simTimeSec: 0.5 })).ruleId).toBe(
      'node_overloaded',
    );

    // Only 0.5s later, priority 1 spof_down preempts priority 5 node_overloaded immediately
    expect(
      tracker.update(
        doc,
        makeSnapshot(spofDown, { tick: 10, simTimeSec: 1.0, global: { errorRatePct: 95 } }),
      ).ruleId,
    ).toBe('spof_down');

    // reset() clears active insight and cooldown state
    tracker.reset();
    const healthy = {
      lb: makeMetrics('lb'),
      cache: makeMetrics('cache'),
      svc: makeMetrics('svc', { utilization: 0.2 }),
    };
    expect(tracker.update(doc, makeSnapshot(healthy, { tick: 1, simTimeSec: 0.1 })).ruleId).toBe(
      'healthy_idle',
    );
  });
});
