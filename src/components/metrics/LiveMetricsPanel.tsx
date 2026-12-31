import { useMemo } from 'react';
import { useSimulationStore } from '../../store/useSimulationStore';
import { Sparkline } from './Sparkline';

function formatRps(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function formatLatency(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return ms < 10 ? `${ms.toFixed(1)}ms` : `${Math.round(ms)}ms`;
}

function formatCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return String(Math.round(value));
}

export function LiveMetricsPanel() {
  const globalMetrics = useSimulationStore((s) => s.globalMetrics);
  const history = useSimulationStore((s) => s.history);
  const isPlaying = useSimulationStore((s) => s.isPlaying);

  const throughputSeries = useMemo(() => history.map((pt) => pt.throughputRps), [history]);
  const latencySeries = useMemo(() => history.map((pt) => pt.avgLatencyMs), [history]);

  const errorTone =
    globalMetrics.errorRatePct >= 20
      ? 'text-status-critical'
      : globalMetrics.errorRatePct >= 5
        ? 'text-status-warning'
        : 'text-status-healthy';

  const latencyStroke =
    globalMetrics.avgLatencyMs >= 500
      ? '#f43f5e'
      : globalMetrics.avgLatencyMs >= 150
        ? '#f59e0b'
        : '#3b82f6';

  const queueTone =
    globalMetrics.totalQueueDepth > 0 ? 'text-accent-purple' : 'text-text-primary';

  return (
    <section
      aria-label="Live simulation metrics"
      data-testid="live-metrics-panel"
      className="flex flex-wrap items-center gap-4 rounded-xl border border-border-subtle bg-surface/95 px-3.5 py-2.5 shadow-xl backdrop-blur-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-1 pr-1">
          <span className="text-[10px] font-semibold tracking-wider text-text-secondary uppercase">
            Live Metrics
          </span>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
              isPlaying ? 'text-status-healthy' : 'text-status-warning'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isPlaying ? 'animate-pulse bg-status-healthy' : 'bg-status-warning'
              }`}
              aria-hidden="true"
            />
            {isPlaying ? 'Running' : 'Paused'}
          </span>
        </div>

        <Sparkline
          label="Throughput"
          values={throughputSeries}
          strokeColor="#10b981"
          currentText={`${formatRps(globalMetrics.throughputRps)} rps`}
          testId="sparkline-throughput"
        />

        <Sparkline
          label="Avg Latency"
          values={latencySeries}
          strokeColor={latencyStroke}
          currentText={formatLatency(globalMetrics.avgLatencyMs)}
          testId="sparkline-latency"
        />
      </div>

      <div className="grid grid-cols-4 gap-3 border-l border-border-subtle pl-3.5">
        <div className="flex flex-col" data-testid="kpi-throughput">
          <span className="text-[10px] text-text-secondary">Throughput</span>
          <span className="font-mono text-xs font-semibold text-text-primary">
            {formatRps(globalMetrics.throughputRps)}{' '}
            <span className="font-normal text-text-secondary">rps</span>
          </span>
        </div>

        <div className="flex flex-col" data-testid="kpi-latency">
          <span className="text-[10px] text-text-secondary">Avg Latency</span>
          <span className="font-mono text-xs font-semibold text-text-primary">
            {formatLatency(globalMetrics.avgLatencyMs)}
          </span>
        </div>

        <div className="flex flex-col" data-testid="kpi-queue">
          <span className="text-[10px] text-text-secondary">Queue Depth</span>
          <span className={`font-mono text-xs font-semibold ${queueTone}`}>
            {formatCount(globalMetrics.totalQueueDepth)}{' '}
            <span className="font-normal text-text-secondary">msgs</span>
          </span>
        </div>

        <div className="flex flex-col" data-testid="kpi-error-rate">
          <span className="text-[10px] text-text-secondary">Error Rate</span>
          <span className={`font-mono text-xs font-semibold ${errorTone}`}>
            {globalMetrics.errorRatePct.toFixed(1)}%
          </span>
        </div>
      </div>
    </section>
  );
}
