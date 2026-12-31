import type { EdgeFlow } from '../../engine/types';
import type { ConnectionProtocol, SimulationSpeed } from '../../schema/types';

export const MAX_PACKETS = 100;

export const PACKET_COLORS = {
  normal: '#34d399',
  service: '#38bdf8',
  async: '#a78bfa',
  error: '#f43f5e',
} as const;

const BASE_SPEED_PX_PER_SEC = 180;
const DEFAULT_PATH_LENGTH_PX = 220;
const MIN_TRAVEL_SEC = 0.25;
const MAX_TRAVEL_SEC = 4.0;
const CONGESTION_UTIL_THRESHOLD = 0.85;
const CONGESTION_SPEED_MULTIPLIER = 0.5;
const MAX_STEP_DT_SEC = 0.1;
const FLOAT_EPSILON = 1e-9;
const ORIGIN_POINT: Point2D = { x: 0, y: 0 };

export interface Point2D { x: number; y: number }
export interface SampledPolyline {
  points: readonly Point2D[];
  cumulativeLengths: readonly number[];
  totalLength: number;
}
export interface ActivePacket {
  edgeId: string;
  progress: number;
  color: string;
  isError: boolean;
}
export interface EdgeSpawnState { spawnCarry: number; errorCarry: number }
export interface PacketSimulationState {
  packets: ActivePacket[];
  edgeState: Map<string, EdgeSpawnState>;
}
export interface StepPacketsInput {
  state: PacketSimulationState;
  edgeFlows: Readonly<Record<string, EdgeFlow>>;
  speed: SimulationSpeed;
  dtSec: number;
  getPathLength?: (edgeId: string) => number | undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createPacketState(): PacketSimulationState {
  return { packets: [], edgeState: new Map() };
}

export function resetPacketState(state: PacketSimulationState): void {
  state.packets.length = 0;
  state.edgeState.clear();
}

export function getProtocolPacketColor(protocol: ConnectionProtocol): string {
  switch (protocol) {
    case 'http':
    case 'cache':
    case 'cdn':
      return PACKET_COLORS.normal;
    case 'grpc':
    case 'sql':
      return PACKET_COLORS.service;
    case 'async':
      return PACKET_COLORS.async;
  }
}

export function getPacketColor(protocol: ConnectionProtocol, isError: boolean): string {
  return isError ? PACKET_COLORS.error : getProtocolPacketColor(protocol);
}

export function computeRawSpawnRate(rps: number): number {
  if (!Number.isFinite(rps) || rps <= 0) return 0;
  return clamp(Math.log10(rps + 1) * 1.4, 0.3, 6.0);
}

export function computeEdgeProgressRate(
  pathLengthPx: number | undefined,
  speed: SimulationSpeed,
  targetUtilization: number,
): number {
  const safeLen =
    typeof pathLengthPx === 'number' && Number.isFinite(pathLengthPx) && pathLengthPx > 1
      ? pathLengthPx
      : DEFAULT_PATH_LENGTH_PX;
  const baseDurationSec = clamp(safeLen / BASE_SPEED_PX_PER_SEC, MIN_TRAVEL_SEC, MAX_TRAVEL_SEC);
  const congestionMult =
    Number.isFinite(targetUtilization) && targetUtilization > CONGESTION_UTIL_THRESHOLD
      ? CONGESTION_SPEED_MULTIPLIER
      : 1;
  return (speed * congestionMult) / baseDurationSec;
}

export function buildSampledPolyline(points: readonly Point2D[]): SampledPolyline | null {
  if (points.length < 2) return null;
  const cumulativeLengths: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (!prev || !curr) return null;
    if (!Number.isFinite(prev.x) || !Number.isFinite(prev.y) || !Number.isFinite(curr.x) || !Number.isFinite(curr.y)) {
      return null;
    }
    totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    cumulativeLengths.push(totalLength);
  }
  return totalLength > 0 && Number.isFinite(totalLength) ? { points, cumulativeLengths, totalLength } : null;
}

export function interpolatePolyline(polyline: SampledPolyline, progress: number): Point2D {
  const { points, cumulativeLengths, totalLength } = polyline;
  const first = points[0] ?? ORIGIN_POINT;
  const last = points[points.length - 1] ?? first;
  const t = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  if (t <= 0) return first;
  if (t >= 1) return last;

  const targetDist = t * totalLength;
  let low = 0;
  let high = cumulativeLengths.length - 2;
  while (low < high) {
    const mid = (low + high + 1) >>> 1;
    if ((cumulativeLengths[mid] ?? 0) <= targetDist) low = mid;
    else high = mid - 1;
  }
  const startDist = cumulativeLengths[low] ?? 0;
  const segLen = (cumulativeLengths[low + 1] ?? totalLength) - startDist;
  const localT = segLen > 0 ? clamp((targetDist - startDist) / segLen, 0, 1) : 0;
  const p0 = points[low] ?? first;
  const p1 = points[low + 1] ?? p0;
  return { x: p0.x + (p1.x - p0.x) * localT, y: p0.y + (p1.y - p0.y) * localT };
}

export function stepPackets({ state, edgeFlows, speed, dtSec, getPathLength }: StepPacketsInput): readonly ActivePacket[] {
  const dt = Number.isFinite(dtSec) ? clamp(dtSec, 0, MAX_STEP_DT_SEC) : 0;
  if (dt <= 0) return state.packets;

  let writeIdx = 0;
  for (const pkt of state.packets) {
    const flow = edgeFlows[pkt.edgeId];
    if (!flow || !Number.isFinite(flow.rps) || flow.rps <= 0) continue;
    const rate = computeEdgeProgressRate(getPathLength?.(pkt.edgeId), speed, flow.targetUtilization);
    const nextProgress = pkt.progress + rate * dt;
    if (nextProgress < 1) {
      pkt.progress = nextProgress;
      state.packets[writeIdx] = pkt;
      writeIdx += 1;
    }
  }
  state.packets.length = writeIdx;

  const activeEdges: Array<{ flow: EdgeFlow; rawRate: number }> = [];
  let totalExpected = 0;
  for (const flow of Object.values(edgeFlows)) {
    const rawRate = computeRawSpawnRate(flow.rps);
    if (rawRate <= 0) continue;
    const progressRate = computeEdgeProgressRate(getPathLength?.(flow.edgeId), speed, flow.targetUtilization);
    totalExpected += rawRate / progressRate;
    activeEdges.push({ flow, rawRate });
  }
  for (const edgeId of state.edgeState.keys()) {
    const flow = edgeFlows[edgeId];
    if (!flow || !Number.isFinite(flow.rps) || flow.rps <= 0) state.edgeState.delete(edgeId);
  }
  if (activeEdges.length === 0) return state.packets;

  const normScale = totalExpected > MAX_PACKETS ? MAX_PACKETS / totalExpected : 1;
  for (const { flow, rawRate } of activeEdges) {
    let entry = state.edgeState.get(flow.edgeId);
    if (!entry) {
      entry = { spawnCarry: 0, errorCarry: 0 };
      state.edgeState.set(flow.edgeId, entry);
    }
    const errorRatio = clamp(Number.isFinite(flow.errorRatio) ? flow.errorRatio : 0, 0, 1);
    if (errorRatio === 0) entry.errorCarry = 0;
    entry.spawnCarry += rawRate * normScale * dt;

    while (entry.spawnCarry >= 1 && state.packets.length < MAX_PACKETS) {
      entry.spawnCarry -= 1;
      entry.errorCarry += errorRatio;
      const isError = entry.errorCarry >= 1 - FLOAT_EPSILON;
      if (isError) entry.errorCarry = Math.max(0, entry.errorCarry - 1);
      state.packets.push({ edgeId: flow.edgeId, progress: 0, color: getPacketColor(flow.protocol, isError), isError });
    }
    if (entry.spawnCarry > 1) entry.spawnCarry = 1;
  }
  return state.packets;
}
