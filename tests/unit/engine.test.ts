import { describe, expect, it } from 'vitest';
import { SimulationRunner } from '../../src/engine/simulator';
import type { SimulationControls, SimulationSnapshot } from '../../src/engine/types';
import { parseYamlDocument } from '../../src/schema/yamlSync';
import { validateSysDesignDocument } from '../../src/schema/validators';
import { DEFAULT_TEMPLATE, TEMPLATES } from '../../src/templates';

function defaultControls(overrides: Partial<SimulationControls> = {}): SimulationControls {
  return {
    isPlaying: true,
    speed: 1,
    trafficRps: 1000,
    failureRate: 0,
    ...overrides,
  };
}

function assertSnapshotFinite(snapshot: SimulationSnapshot): void {
  const g = snapshot.global;
  for (const val of [
    g.effectiveTrafficRps,
    g.throughputRps,
    g.avgLatencyMs,
    g.totalQueueDepth,
    g.errorRatePct,
    g.spikeRemainingSec,
  ]) {
    expect(Number.isFinite(val)).toBe(true);
    expect(Number.isNaN(val)).toBe(false);
  }

  for (const m of Object.values(snapshot.nodeMetrics)) {
    for (const val of [
      m.incomingRps,
      m.processedRps,
      m.successRps,
      m.errorRps,
      m.errorRate,
      m.effectiveCapacity,
      m.utilization,
      m.latencyMs,
      m.cumulativeLatencyMs,
    ]) {
      expect(Number.isFinite(val)).toBe(true);
      expect(Number.isNaN(val)).toBe(false);
    }
  }

  for (const e of Object.values(snapshot.edgeFlows)) {
    expect(Number.isFinite(e.rps)).toBe(true);
    expect(Number.isFinite(e.errorRatio)).toBe(true);
    expect(Number.isFinite(e.targetUtilization)).toBe(true);
  }
}

describe('T3.2 simulation engine evaluators and 10Hz runner', () => {
  it('forwards only cache misses downstream and serves hits locally', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Cache Test' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        {
          id: 'redis',
          type: 'cache',
          label: 'Redis',
          config: { hitRate: 0.8, maxRps: 10000, hitLatencyMs: 2, missLatencyMs: 10 },
        },
        {
          id: 'db',
          type: 'database',
          label: 'DB',
          config: { maxReadRps: 1000, maxWriteRps: 1000, readWriteRatio: 0.5, replication: 'none' },
        },
      ],
      connections: [
        { from: 'clients', to: 'redis', protocol: 'cache' },
        { from: 'redis', to: 'db', protocol: 'sql' },
      ],
    });
    const runner = new SimulationRunner(res.document!);
    const snap = runner.step(defaultControls({ trafficRps: 1000 }));

    expect(snap.nodeMetrics['redis']?.hitRps).toBeCloseTo(800, 1);
    expect(snap.nodeMetrics['redis']?.missRps).toBeCloseTo(200, 1);
    expect(snap.nodeMetrics['db']?.incomingRps).toBeCloseTo(200, 1);
    expect(snap.global.throughputRps).toBeCloseTo(1000, 1);
    expect(snap.global.errorRatePct).toBe(0);
  });

  it('triggers cache-down stampede sending 100% traffic to downstream database', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Stampede Test' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        { id: 'redis', type: 'cache', label: 'Redis', config: { hitRate: 0.9 } },
        {
          id: 'db',
          type: 'database',
          label: 'DB',
          config: { maxReadRps: 500, maxWriteRps: 500, readWriteRatio: 0.5, replication: 'none' },
        },
      ],
      connections: [
        { from: 'clients', to: 'redis', protocol: 'cache' },
        { from: 'redis', to: 'db', protocol: 'sql' },
      ],
    });
    const runner = new SimulationRunner(res.document!);
    runner.setNodeFaultState('redis', 'down');

    const snap = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(snap.nodeMetrics['redis']?.status).toBe('down');
    expect(snap.nodeMetrics['redis']?.hitRps).toBe(0);
    expect(snap.nodeMetrics['db']?.incomingRps).toBeCloseTo(1000, 1);
    expect(snap.nodeMetrics['db']?.utilization).toBeCloseTo(2.0, 2);
    expect(snap.nodeMetrics['db']?.status).toBe('critical');
    expect(snap.global.errorRatePct).toBeGreaterThan(40);
  });

  it('fails over load balancer traffic when one microservice is down and errors when all are down', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'LB Failover' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        { id: 'lb', type: 'load_balancer', label: 'LB', config: { algorithm: 'round_robin' } },
        { id: 'svc_a', type: 'microservice', label: 'Service A', config: { instances: 2, maxRpsPerInstance: 1000 } },
        { id: 'svc_b', type: 'microservice', label: 'Service B', config: { instances: 2, maxRpsPerInstance: 1000 } },
      ],
      connections: [
        { from: 'clients', to: 'lb' },
        { from: 'lb', to: 'svc_a' },
        { from: 'lb', to: 'svc_b' },
      ],
    });
    const runner = new SimulationRunner(res.document!);

    // Healthy split 50/50
    const healthySnap = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(healthySnap.nodeMetrics['svc_a']?.incomingRps).toBeCloseTo(500, 1);
    expect(healthySnap.nodeMetrics['svc_b']?.incomingRps).toBeCloseTo(500, 1);

    // Kill svc_a -> 100% fails over to svc_b
    runner.setNodeFaultState('svc_a', 'down');
    const failoverSnap = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(failoverSnap.nodeMetrics['svc_a']?.incomingRps).toBe(0);
    expect(failoverSnap.nodeMetrics['svc_b']?.incomingRps).toBeCloseTo(1000, 1);
    expect(failoverSnap.global.errorRatePct).toBe(0);

    // Kill svc_b too -> LB drops all traffic
    runner.setNodeFaultState('svc_b', 'down');
    const allDownSnap = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(allDownSnap.nodeMetrics['lb']?.errorRate).toBe(1);
    expect(allDownSnap.global.errorRatePct).toBe(100);
  });

  it('builds up Kafka queue depth across ticks and triggers overflow backpressure', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Queue Overflow' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        {
          id: 'kafka',
          type: 'message_queue',
          label: 'Kafka',
          config: { maxQueueDepth: 200, maxThroughputRps: 5000, baseLatencyMs: 5 },
        },
        {
          id: 'worker',
          type: 'microservice',
          label: 'Worker',
          config: { instances: 1, maxRpsPerInstance: 200 },
        },
      ],
      connections: [
        { from: 'clients', to: 'kafka', protocol: 'async' },
        { from: 'kafka', to: 'worker', protocol: 'async' },
      ],
    });

    const runner = new SimulationRunner(res.document!);
    // Incoming 1000 rps vs consumer cap 200 rps => +80 msgs per 0.1s tick
    const tick1 = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(tick1.nodeMetrics['kafka']?.queueDepth).toBeCloseTo(80, 1);
    expect(tick1.nodeMetrics['kafka']?.errorRps).toBe(0);

    const tick2 = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(tick2.nodeMetrics['kafka']?.queueDepth).toBeCloseTo(160, 1);

    // Tick 3: 160 + 80 = 240 > maxQueueDepth 200 => 40 msgs dropped (400 rps error)
    const tick3 = runner.step(defaultControls({ trafficRps: 1000 }));
    expect(tick3.nodeMetrics['kafka']?.queueDepth).toBe(200);
    expect(tick3.nodeMetrics['kafka']?.errorRps).toBeCloseTo(400, 1);
    expect(tick3.nodeMetrics['kafka']?.status).toBe('critical');
    expect(tick3.global.totalQueueDepth).toBe(200);
  });

  it('distributes traffic proportionally to database_shard trafficSkew for hot-shard detection', () => {
    const res = validateSysDesignDocument({
      version: '1.0',
      system: { name: 'Hot Shard' },
      nodes: [
        { id: 'clients', type: 'client', label: 'Clients' },
        { id: 'svc', type: 'microservice', label: 'Service', config: { instances: 5, maxRpsPerInstance: 1000 } },
        {
          id: 'shard_hot',
          type: 'database_shard',
          label: 'Hot Shard',
          config: { maxReadRps: 1000, maxWriteRps: 1000, readWriteRatio: 0.5, trafficSkew: 4.0 },
        },
        {
          id: 'shard_cool',
          type: 'database_shard',
          label: 'Cool Shard',
          config: { maxReadRps: 1000, maxWriteRps: 1000, readWriteRatio: 0.5, trafficSkew: 1.0 },
        },
      ],
      connections: [
        { from: 'clients', to: 'svc' },
        { from: 'svc', to: 'shard_hot', protocol: 'sql' },
        { from: 'svc', to: 'shard_cool', protocol: 'sql' },
      ],
    });

    const runner = new SimulationRunner(res.document!);
    const snap = runner.step(defaultControls({ trafficRps: 1250 }));

    expect(snap.nodeMetrics['shard_hot']?.incomingRps).toBeCloseTo(1000, 1);
    expect(snap.nodeMetrics['shard_cool']?.incomingRps).toBeCloseTo(250, 1);
    expect(snap.nodeMetrics['shard_hot']?.utilization).toBeCloseTo(1.0, 2);
    expect(snap.nodeMetrics['shard_cool']?.utilization).toBeCloseTo(0.25, 2);
    expect(snap.nodeMetrics['shard_hot']?.status).toBe('critical');
    expect(snap.nodeMetrics['shard_cool']?.status).toBe('healthy');
  });

  it('applies 3x traffic spike for 5 simulated seconds and caps rolling history at 60 points', () => {
    const parsed = parseYamlDocument(DEFAULT_TEMPLATE.yaml);
    const runner = new SimulationRunner(parsed.document!);

    runner.triggerTrafficSpike();
    const spikeSnap = runner.step(defaultControls({ trafficRps: 1000, speed: 1 }));
    expect(spikeSnap.global.effectiveTrafficRps).toBe(3000);
    expect(spikeSnap.global.spikeRemainingSec).toBeCloseTo(4.9, 2);

    // Advance 80 simulated seconds (at speed=4 => dt=0.4s => 200 ticks)
    let latest = spikeSnap;
    for (let i = 0; i < 200; i += 1) {
      latest = runner.step(defaultControls({ trafficRps: 1000, speed: 4 }));
    }
    expect(latest.global.spikeRemainingSec).toBe(0);
    expect(latest.global.effectiveTrafficRps).toBe(1000);
    expect(latest.history.length).toBeLessThanOrEqual(60);
    expect(latest.history.length).toBe(60);
  });

  it('produces zero NaN or Infinity across extreme inputs (0 and 20,000 rps) on all templates', () => {
    for (const template of TEMPLATES) {
      const parsed = parseYamlDocument(template.yaml);
      expect(parsed.document).not.toBeNull();
      const runner = new SimulationRunner(parsed.document!);

      for (const trafficRps of [0, 20000]) {
        for (const failureRate of [0, 50]) {
          const snap = runner.step(defaultControls({ trafficRps, failureRate }));
          assertSnapshotFinite(snap);
        }
      }
    }
  });
});
