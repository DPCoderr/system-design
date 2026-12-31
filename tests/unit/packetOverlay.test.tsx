import { act, cleanup, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildSampledPolyline,
  computeEdgeProgressRate,
  computeRawSpawnRate,
  createPacketState,
  getPacketColor,
  getProtocolPacketColor,
  interpolatePolyline,
  MAX_PACKETS,
  PACKET_COLORS,
  stepPackets,
} from '../../src/components/canvas/packetEngine';
import { PacketOverlay } from '../../src/components/canvas/PacketOverlay';
import type { EdgeFlow } from '../../src/engine/types';
import type { ConnectionProtocol } from '../../src/schema/types';
import { simulationFlowRef, useSimulationStore } from '../../src/store/useSimulationStore';
import { useUiStore } from '../../src/store/useUiStore';

function makeFlow(
  edgeId: string,
  overrides: Partial<Omit<EdgeFlow, 'edgeId'>> = {},
): EdgeFlow {
  return {
    edgeId,
    from: 'n1',
    to: 'n2',
    rps: 1000,
    errorRatio: 0,
    protocol: 'http',
    targetUtilization: 0.4,
    ...overrides,
  };
}

describe('packetEngine pure animation engine', () => {
  it('maps protocol colors and rose red error color per spec', () => {
    expect(getProtocolPacketColor('http')).toBe('#34d399');
    expect(getProtocolPacketColor('cache')).toBe('#34d399');
    expect(getProtocolPacketColor('cdn')).toBe('#34d399');
    expect(getProtocolPacketColor('grpc')).toBe('#38bdf8');
    expect(getProtocolPacketColor('sql')).toBe('#38bdf8');
    expect(getProtocolPacketColor('async')).toBe('#a78bfa');

    const protocols: ConnectionProtocol[] = ['http', 'grpc', 'sql', 'cache', 'async', 'cdn'];
    for (const protocol of protocols) {
      expect(getPacketColor(protocol, true)).toBe('#f43f5e');
      expect(getPacketColor(protocol, false)).toBe(getProtocolPacketColor(protocol));
    }
  });

  it('spawns rose red error packets proportionally to errorRatio without randomness', () => {
    const state = createPacketState();
    const flows: Record<string, EdgeFlow> = {
      e1: makeFlow('e1', { rps: 10000, errorRatio: 0.25, protocol: 'grpc' }),
    };

    let totalSpawned = 0;
    let errorSpawned = 0;
    const seen = new Set<object>();

    for (let i = 0; i < 120; i += 1) {
      stepPackets({
        state,
        edgeFlows: flows,
        speed: 1,
        dtSec: 0.05,
        getPathLength: () => 200,
      });
      for (const pkt of state.packets) {
        if (!seen.has(pkt)) {
          seen.add(pkt);
          totalSpawned += 1;
          if (pkt.isError) {
            errorSpawned += 1;
            expect(pkt.color).toBe(PACKET_COLORS.error);
          } else {
            expect(pkt.color).toBe(PACKET_COLORS.service);
          }
        }
      }
    }

    expect(totalSpawned).toBeGreaterThanOrEqual(20);
    expect(errorSpawned / totalSpawned).toBeCloseTo(0.25, 1);

    // Determinism check: identical inputs produce identical error sequence
    const state1 = createPacketState();
    const state2 = createPacketState();
    const seq1: boolean[] = [];
    const seq2: boolean[] = [];
    const seen1 = new Set<object>();
    const seen2 = new Set<object>();

    for (let i = 0; i < 40; i += 1) {
      stepPackets({ state: state1, edgeFlows: flows, speed: 1, dtSec: 0.05 });
      stepPackets({ state: state2, edgeFlows: flows, speed: 1, dtSec: 0.05 });
      for (const p of state1.packets) {
        if (!seen1.has(p)) {
          seen1.add(p);
          seq1.push(p.isError);
        }
      }
      for (const p of state2.packets) {
        if (!seen2.has(p)) {
          seen2.add(p);
          seq2.push(p.isError);
        }
      }
    }
    expect(seq1).toEqual(seq2);
  });

  it('clamps logarithmic spawn rate between 0.3 and 6.0 packets/sec', () => {
    expect(computeRawSpawnRate(0)).toBe(0);
    expect(computeRawSpawnRate(-50)).toBe(0);
    expect(computeRawSpawnRate(0.1)).toBe(0.3);
    expect(computeRawSpawnRate(1_000_000)).toBe(6.0);
    expect(computeRawSpawnRate(100)).toBeCloseTo(Math.log10(101) * 1.4, 5);
  });

  it('slows packet travel speed on congested target edges (targetUtilization > 0.85)', () => {
    const healthyRate = computeEdgeProgressRate(220, 1, 0.5);
    const thresholdRate = computeEdgeProgressRate(220, 1, 0.85);
    const congestedRate = computeEdgeProgressRate(220, 1, 0.9);

    expect(healthyRate).toBe(thresholdRate);
    expect(congestedRate).toBeCloseTo(healthyRate * 0.5, 5);

    const healthyState = createPacketState();
    const congestedState = createPacketState();
    healthyState.packets.push({
      edgeId: 'e-ok',
      progress: 0.1,
      color: PACKET_COLORS.normal,
      isError: false,
    });
    congestedState.packets.push({
      edgeId: 'e-hot',
      progress: 0.1,
      color: PACKET_COLORS.normal,
      isError: false,
    });

    stepPackets({
      state: healthyState,
      edgeFlows: { 'e-ok': makeFlow('e-ok', { targetUtilization: 0.5 }) },
      speed: 1,
      dtSec: 0.1,
      getPathLength: () => 220,
    });
    stepPackets({
      state: congestedState,
      edgeFlows: { 'e-hot': makeFlow('e-hot', { targetUtilization: 0.92 }) },
      speed: 1,
      dtSec: 0.1,
      getPathLength: () => 220,
    });

    const healthyPkt = healthyState.packets[0];
    const congestedPkt = congestedState.packets[0];
    expect(healthyPkt).toBeDefined();
    expect(congestedPkt).toBeDefined();
    if (!healthyPkt || !congestedPkt) return;

    const healthyAdvance = healthyPkt.progress - 0.1;
    const congestedAdvance = congestedPkt.progress - 0.1;
    expect(congestedAdvance).toBeCloseTo(healthyAdvance * 0.5, 5);
  });

  it('interpolates polyline positions accurately and clamps endpoints', () => {
    const polyline = buildSampledPolyline([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ]);
    expect(polyline).not.toBeNull();
    if (!polyline) return;

    expect(polyline.totalLength).toBeCloseTo(200, 5);
    expect(interpolatePolyline(polyline, 0)).toEqual({ x: 0, y: 0 });
    expect(interpolatePolyline(polyline, 0.25)).toEqual({ x: 50, y: 0 });
    expect(interpolatePolyline(polyline, 0.5)).toEqual({ x: 100, y: 0 });
    expect(interpolatePolyline(polyline, 0.75)).toEqual({ x: 100, y: 50 });
    expect(interpolatePolyline(polyline, 1)).toEqual({ x: 100, y: 100 });
    expect(interpolatePolyline(polyline, -2)).toEqual({ x: 0, y: 0 });
    expect(interpolatePolyline(polyline, 5)).toEqual({ x: 100, y: 100 });
  });

  it('strictly enforces MAX_PACKETS = 100 on an 80-node / 150-edge stress topology', () => {
    expect(MAX_PACKETS).toBe(100);

    const protocols: ConnectionProtocol[] = ['http', 'grpc', 'sql', 'cache', 'async', 'cdn'];
    const flows: Record<string, EdgeFlow> = {};
    const polylines = new Map<string, ReturnType<typeof buildSampledPolyline>>();

    for (let i = 0; i < 150; i += 1) {
      const edgeId = `e-${i}`;
      const fromIdx = i % 80;
      const toIdx = (i + 1) % 80;
      flows[edgeId] = makeFlow(edgeId, {
        from: `n-${fromIdx}`,
        to: `n-${toIdx}`,
        rps: 20_000,
        errorRatio: i % 5 === 0 ? 0.2 : 0,
        protocol: protocols[i % protocols.length] ?? 'http',
        targetUtilization: i % 4 === 0 ? 0.95 : 0.6,
      });
      polylines.set(
        edgeId,
        buildSampledPolyline([
          { x: fromIdx * 10, y: 0 },
          { x: fromIdx * 10 + 180, y: 80 },
        ]),
      );
    }

    const state = createPacketState();
    const startMs = performance.now();
    let maxObserved = 0;
    let allWithinCap = true;
    let allFinite = true;

    for (let frame = 0; frame < 300; frame += 1) {
      const packets = stepPackets({
        state,
        edgeFlows: flows,
        speed: 1,
        dtSec: 1 / 60,
        getPathLength: (id) => polylines.get(id)?.totalLength,
      });
      if (packets.length > MAX_PACKETS) {
        allWithinCap = false;
      }
      if (packets.length > maxObserved) {
        maxObserved = packets.length;
      }

      for (const pkt of packets) {
        if (!Number.isFinite(pkt.progress)) {
          allFinite = false;
        }
        const poly = polylines.get(pkt.edgeId);
        if (poly) {
          const pt = interpolatePolyline(poly, pkt.progress);
          if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
            allFinite = false;
          }
        }
      }
    }

    const elapsedMs = performance.now() - startMs;
    expect(allWithinCap).toBe(true);
    expect(allFinite).toBe(true);
    expect(maxObserved).toBeGreaterThan(0);
    expect(maxObserved).toBeLessThanOrEqual(MAX_PACKETS);
    expect(elapsedMs).toBeLessThan(500);
  });
});

describe('<PacketOverlay /> RAF lifecycle', () => {
  let nextFrameId = 1;
  let scheduledCallbacks: Map<number, FrameRequestCallback>;

  beforeEach(() => {
    nextFrameId = 1;
    scheduledCallbacks = new Map();

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextFrameId;
      nextFrameId += 1;
      scheduledCallbacks.set(id, cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      scheduledCallbacks.delete(id);
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillStyle: '',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D);

    useUiStore.setState({ mode: 'design' });
    useSimulationStore.setState({ isPlaying: false, speed: 1 });
    simulationFlowRef.current = {
      e1: makeFlow('e1', { rps: 1500 }),
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useUiStore.setState({ mode: 'design' });
    useSimulationStore.setState({ isPlaying: false, speed: 1 });
    simulationFlowRef.current = {};
  });

  it('does not start RAF in design mode even if isPlaying is true', () => {
    useUiStore.setState({ mode: 'design' });
    useSimulationStore.setState({ isPlaying: true });

    render(
      <ReactFlowProvider>
        <PacketOverlay />
      </ReactFlowProvider>,
    );

    expect(screen.getByTestId('packet-overlay')).toBeInTheDocument();
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    expect(scheduledCallbacks.size).toBe(0);
  });

  it('starts RAF in simulate mode when playing and cancels immediately when paused or switched to design', () => {
    const { unmount } = render(
      <ReactFlowProvider>
        <PacketOverlay />
      </ReactFlowProvider>,
    );

    expect(window.requestAnimationFrame).not.toHaveBeenCalled();

    // Enter simulate mode + play -> starts RAF loop
    act(() => {
      useUiStore.setState({ mode: 'simulate' });
      useSimulationStore.setState({ isPlaying: true });
    });

    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(scheduledCallbacks.size).toBe(1);

    // Step one RAF frame -> schedules the next frame
    const firstEntry = scheduledCallbacks.entries().next().value;
    expect(firstEntry).toBeDefined();
    if (!firstEntry) return;
    const [firstId, firstCb] = firstEntry;
    scheduledCallbacks.delete(firstId);
    act(() => {
      firstCb(16.67);
    });
    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(2);
    expect(scheduledCallbacks.size).toBe(1);

    // Pause -> cancels active RAF and schedules nothing further
    const pendingBeforePause = scheduledCallbacks.keys().next().value;
    act(() => {
      useSimulationStore.setState({ isPlaying: false });
    });

    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(pendingBeforePause);
    expect(scheduledCallbacks.size).toBe(0);

    // Resume, then switch back to design mode -> cancels RAF immediately
    act(() => {
      useSimulationStore.setState({ isPlaying: true });
    });
    expect(scheduledCallbacks.size).toBe(1);
    const pendingBeforeDesign = scheduledCallbacks.keys().next().value;

    act(() => {
      useUiStore.setState({ mode: 'design' });
    });

    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(pendingBeforeDesign);
    expect(scheduledCallbacks.size).toBe(0);

    // Resume again then unmount -> cancels RAF cleanly
    act(() => {
      useUiStore.setState({ mode: 'simulate' });
      useSimulationStore.setState({ isPlaying: true });
    });
    expect(scheduledCallbacks.size).toBe(1);
    const pendingBeforeUnmount = scheduledCallbacks.keys().next().value;

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(pendingBeforeUnmount);
    expect(scheduledCallbacks.size).toBe(0);
  });
});
