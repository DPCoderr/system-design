import { useId } from 'react';
import { Flame, Lightbulb, Pause, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import type { SimulationSpeed } from '../../schema/types';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';

const SPEED_OPTIONS: readonly SimulationSpeed[] = [0.25, 0.5, 1, 2, 4];

function formatTraffic(rps: number): string {
  if (rps >= 1000) {
    const k = rps / 1000;
    return `${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return String(Math.round(rps));
}

export function SimulationControls() {
  const isPlaying = useSimulationStore((s) => s.isPlaying);
  const speed = useSimulationStore((s) => s.speed);
  const trafficRps = useSimulationStore((s) => s.trafficRps);
  const failureRate = useSimulationStore((s) => s.failureRate);
  const faultStates = useSimulationStore((s) => s.faultStates);
  const spikeRemainingSec = useSimulationStore((s) => s.globalMetrics.spikeRemainingSec);
  const togglePlay = useSimulationStore((s) => s.togglePlay);
  const setSpeed = useSimulationStore((s) => s.setSpeed);
  const setTrafficRps = useSimulationStore((s) => s.setTrafficRps);
  const setFailureRate = useSimulationStore((s) => s.setFailureRate);
  const triggerSpike = useSimulationStore((s) => s.triggerSpike);
  const clearFaultStates = useSimulationStore((s) => s.clearFaultStates);
  const reset = useSimulationStore((s) => s.reset);
  const play = useSimulationStore((s) => s.play);
  const stepOnce = useSimulationStore((s) => s.stepOnce);

  const beginnerGuideEnabled = useUiStore((s) => s.beginnerGuideEnabled);
  const setBeginnerGuideEnabled = useUiStore((s) => s.setBeginnerGuideEnabled);

  const speedId = useId();
  const trafficId = useId();
  const failureId = useId();

  const isSpiking = spikeRemainingSec > 0;
  const activeFaultCount = Object.keys(faultStates).length;

  const handleResetSimulation = () => {
    const wasPlaying = isPlaying;
    reset();
    clearFaultStates();
    if (wasPlaying) {
      play();
      stepOnce();
    }
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border-subtle/80 bg-canvas/70 px-3 py-1.5"
      data-testid="simulation-controls"
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
            isPlaying
              ? 'border-status-healthy/50 bg-status-healthy/15 text-status-healthy hover:bg-status-healthy/25'
              : 'border-accent-blue/60 bg-accent-blue/15 text-text-primary hover:bg-accent-blue/25'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Play
            </>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          <label htmlFor={speedId} className="text-[11px] font-medium text-text-secondary">
            Speed
          </label>
          <select
            id={speedId}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value) as SimulationSpeed)}
            className="rounded border border-border-subtle bg-card px-2 py-1 font-mono text-xs text-text-primary outline-none focus:border-accent-blue"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="bg-surface text-text-primary">
                {opt}x
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={trafficId} className="text-[11px] font-medium text-text-secondary">
            Traffic
          </label>
          <input
            id={trafficId}
            type="range"
            min={0}
            max={20000}
            step={100}
            value={trafficRps}
            onChange={(e) => setTrafficRps(Number(e.target.value))}
            className="h-1.5 w-28 cursor-pointer accent-accent-blue sm:w-32"
          />
          <span className="min-w-[84px] font-mono text-xs text-text-primary">
            {formatTraffic(trafficRps)} req/s
            {isSpiking && <span className="ml-1 text-status-warning">(3x)</span>}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={failureId} className="text-[11px] font-medium text-text-secondary">
            Failure Rate
          </label>
          <input
            id={failureId}
            type="range"
            min={0}
            max={50}
            step={1}
            value={failureRate}
            onChange={(e) => setFailureRate(Number(e.target.value))}
            className="h-1.5 w-20 cursor-pointer accent-status-critical sm:w-24"
          />
          <span
            className={`min-w-[34px] font-mono text-xs ${
              failureRate >= 20
                ? 'text-status-critical'
                : failureRate >= 5
                  ? 'text-status-warning'
                  : 'text-text-primary'
            }`}
          >
            {failureRate}%
          </span>
        </div>

        <button
          type="button"
          onClick={triggerSpike}
          aria-pressed={isSpiking}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
            isSpiking
              ? 'border-status-warning bg-status-warning/20 text-status-warning'
              : 'border-status-warning/50 bg-card text-status-warning hover:bg-status-warning/15'
          }`}
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          {isSpiking ? `Spike 3x (${spikeRemainingSec.toFixed(1)}s)` : 'Spike (3x)'}
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {activeFaultCount > 0 && (
          <button
            type="button"
            onClick={clearFaultStates}
            className="inline-flex items-center gap-1 rounded border border-status-critical/40 bg-status-critical/10 px-2 py-1 text-[11px] font-medium text-status-critical transition-colors hover:bg-status-critical/20"
            title="Restore all degraded or offline nodes to healthy"
          >
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
            Restore ({activeFaultCount})
          </button>
        )}

        <button
          type="button"
          onClick={handleResetSimulation}
          title="Reset simulation queues and history"
          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>

        {!beginnerGuideEnabled && (
          <button
            type="button"
            onClick={() => setBeginnerGuideEnabled(true)}
            className="inline-flex items-center gap-1 rounded border border-accent-blue/40 bg-accent-blue/10 px-2 py-1 text-[11px] font-medium text-accent-blue transition-colors hover:bg-accent-blue/20"
            title="Show Beginner Guide callout"
          >
            <Lightbulb className="h-3 w-3" aria-hidden="true" />
            Guide
          </button>
        )}
      </div>
    </div>
  );
}
