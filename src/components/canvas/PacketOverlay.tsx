import { useEffect, useRef } from 'react';
import { useStoreApi } from '@xyflow/react';
import { simulationFlowRef, useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';
import {
  buildSampledPolyline,
  createPacketState,
  interpolatePolyline,
  resetPacketState,
  stepPackets,
  type ActivePacket,
  type Point2D,
  type SampledPolyline,
} from './packetEngine';

interface CachedEdgePath { d: string; polyline: SampledPolyline }
interface CanvasMetrics { width: number; height: number; dpr: number }

const MIN_PATH_SAMPLES = 8;
const MAX_PATH_SAMPLES = 48;
const SAMPLE_SPACING_PX = 16;
const VIEWPORT_CULL_MARGIN_PX = 16;
const TWO_PI = Math.PI * 2;

function sampleSvgPath(pathEl: SVGPathElement): SampledPolyline | null {
  if (typeof pathEl.getTotalLength !== 'function' || typeof pathEl.getPointAtLength !== 'function') return null;
  try {
    const totalLength = pathEl.getTotalLength();
    if (!Number.isFinite(totalLength) || totalLength <= 0) return null;
    const steps = Math.max(MIN_PATH_SAMPLES, Math.min(MAX_PATH_SAMPLES, Math.ceil(totalLength / SAMPLE_SPACING_PX)));
    const points: Point2D[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const pt = pathEl.getPointAtLength((i / steps) * totalLength);
      points.push({ x: pt.x, y: pt.y });
    }
    return buildSampledPolyline(points);
  } catch {
    return null;
  }
}

function syncEdgeGeometryCache(container: Element | null, cache: Map<string, CachedEdgePath>): void {
  if (!container) {
    cache.clear();
    return;
  }
  const paths = container.querySelectorAll<SVGPathElement>('path.react-flow__edge-path[id]');
  const seenIds = new Set<string>();
  for (const pathEl of paths) {
    const edgeId = pathEl.id;
    const d = pathEl.getAttribute('d') ?? '';
    if (!edgeId || !d) continue;
    seenIds.add(edgeId);
    const existing = cache.get(edgeId);
    if (existing && existing.d === d) continue;
    const polyline = sampleSvgPath(pathEl);
    if (polyline) cache.set(edgeId, { d, polyline });
    else cache.delete(edgeId);
  }
  for (const edgeId of cache.keys()) {
    if (!seenIds.has(edgeId)) cache.delete(edgeId);
  }
}

function drawCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TWO_PI);
  ctx.fill();
}

function drawPackets(
  ctx: CanvasRenderingContext2D,
  packets: readonly ActivePacket[],
  cache: ReadonlyMap<string, CachedEdgePath>,
  metrics: CanvasMetrics,
  transform: readonly [number, number, number],
): void {
  const { width, height, dpr } = metrics;
  const [tx, ty, zoom] = transform;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const coreR = Math.max(2, Math.min(5, 3.2 * Math.sqrt(Math.max(0.1, zoom))));
  const haloR = coreR * 2.4;

  for (const pkt of packets) {
    const cached = cache.get(pkt.edgeId);
    if (!cached) continue;
    const pt = interpolatePolyline(cached.polyline, pkt.progress);
    const sx = pt.x * zoom + tx;
    const sy = pt.y * zoom + ty;
    if (sx < -VIEWPORT_CULL_MARGIN_PX || sy < -VIEWPORT_CULL_MARGIN_PX || sx > width + VIEWPORT_CULL_MARGIN_PX || sy > height + VIEWPORT_CULL_MARGIN_PX) continue;
    drawCircle(ctx, sx, sy, haloR, pkt.color, 0.28);
    drawCircle(ctx, sx, sy, coreR, pkt.color, 0.95);
    drawCircle(ctx, sx, sy, coreR * 0.45, '#ffffff', 0.7);
  }
  ctx.globalAlpha = 1;
}

export function PacketOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rfStore = useStoreApi();
  const packetStateRef = useRef(createPacketState());
  const pathCacheRef = useRef(new Map<string, CachedEdgePath>());
  const metricsRef = useRef<CanvasMetrics>({ width: 0, height: 0, dpr: 1 });
  const rafIdRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  const isSimulateMode = useUiStore((s) => s.mode === 'simulate');
  const isPlaying = useSimulationStore((s) => s.isPlaying);
  const isActive = isSimulateMode && isPlaying;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(0, Math.round(rect.width));
      const height = Math.max(0, Math.round(rect.height));
      const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      metricsRef.current = { width, height, dpr };
      const bw = Math.round(width * dpr);
      const bh = Math.round(height * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
    };
    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(canvas.parentElement ?? canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stopAndReset = () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastTsRef.current = null;
      resetPacketState(packetStateRef.current);
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const { width, height, dpr } = metricsRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
      }
    };

    if (!isActive || !canvas) {
      stopAndReset();
      return;
    }
    let cancelled = false;
    const cache = pathCacheRef.current;
    const packetState = packetStateRef.current;
    const getPathLength = (edgeId: string): number | undefined => cache.get(edgeId)?.polyline.totalLength;

    const renderFrame = (timestamp: number) => {
      if (cancelled) return;
      const prevTs = lastTsRef.current;
      const dtSec = prevTs === null ? 1 / 60 : Math.max(0, (timestamp - prevTs) / 1000);
      lastTsRef.current = timestamp;

      syncEdgeGeometryCache(canvas.closest('.react-flow'), cache);
      const packets = stepPackets({
        state: packetState,
        edgeFlows: simulationFlowRef.current,
        speed: useSimulationStore.getState().speed,
        dtSec,
        getPathLength,
      });
      const ctx = canvas.getContext('2d');
      if (ctx) drawPackets(ctx, packets, cache, metricsRef.current, rfStore.getState().transform);
      if (!cancelled) rafIdRef.current = window.requestAnimationFrame(renderFrame);
    };

    rafIdRef.current = window.requestAnimationFrame(renderFrame);
    return () => {
      cancelled = true;
      stopAndReset();
    };
  }, [isActive, rfStore]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="packet-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
}
