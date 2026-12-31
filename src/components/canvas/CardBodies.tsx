import { Monitor, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';
import type { NodeMetrics } from '../../engine/types';
import type { SysDesignNode } from '../../schema/types';

function formatRps(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function formatMs(value: number): string {
  return value < 10 ? `${value.toFixed(1)}ms` : `${Math.round(value)}ms`;
}

function formatAlgorithm(algo: 'round_robin' | 'weighted' | 'least_connections'): string {
  if (algo === 'round_robin') return 'Round Robin';
  if (algo === 'weighted') return 'Weighted';
  return 'Least Conn';
}

function formatReplication(rep: 'none' | 'read_replica' | 'multi_az'): string {
  if (rep === 'read_replica') return 'Read Replica';
  if (rep === 'multi_az') return 'Multi-AZ';
  return 'Primary Only';
}

export function renderCardBody(node: SysDesignNode, metrics?: NodeMetrics): ReactNode {
  switch (node.type) {
    case 'client':
      return (
        <div className="flex items-center justify-center gap-2 py-1 text-sky-400/90">
          <Monitor className="h-5 w-5" aria-hidden="true" />
          <Smartphone className="h-4 w-4" aria-hidden="true" />
        </div>
      );

    case 'load_balancer':
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Algorithm</span>
          <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-primary">
            {formatAlgorithm(node.config.algorithm)}
          </span>
        </div>
      );

    case 'api_gateway': {
      const visibleRoutes = node.config.routes.slice(0, 3);
      const extraCount = Math.max(0, node.config.routes.length - 3);
      return (
        <div className="flex flex-col gap-1.5">
          {visibleRoutes.length > 0 ? (
            <table className="w-full border-collapse font-mono text-[10px]">
              <thead>
                <tr className="border-b border-border-subtle/70 text-left text-text-secondary">
                  <th className="pb-0.5 font-normal">Path</th>
                  <th className="pb-0.5 text-right font-normal">Target</th>
                </tr>
              </thead>
              <tbody>
                {visibleRoutes.map((route, idx) => (
                  <tr key={`${route.path}-${idx}`} className="border-b border-border-subtle/40 last:border-b-0">
                    <td className="max-w-[85px] truncate py-0.5 text-indigo-300">{route.path}</td>
                    <td className="max-w-[85px] truncate py-0.5 text-right text-text-primary">
                      {route.target}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-[10px] text-text-secondary">No routes configured</div>
          )}
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-text-secondary">
              {extraCount > 0 ? `+${extraCount} more` : 'Rate Limit'}
            </span>
            <span className="font-mono text-text-primary">{formatRps(node.config.rateLimitRps)} rps</span>
          </div>
        </div>
      );
    }

    case 'cache': {
      const hitPct = Math.round(node.config.hitRate * 100);
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Policy: {node.config.evictionPolicy}</span>
          <span className="rounded-full border border-status-healthy/40 bg-status-healthy/15 px-1.5 py-0.5 font-mono text-[10px] text-status-healthy">
            Hit: {hitPct}%
          </span>
        </div>
      );
    }

    case 'message_queue': {
      const depth = metrics?.queueDepth ?? 0;
      const maxDepth = node.config.maxQueueDepth;
      const fillPct = Math.min(100, Math.round((depth / Math.max(1, maxDepth)) * 100));
      const barColor =
        fillPct >= 95
          ? 'bg-status-critical'
          : fillPct >= 60
            ? 'bg-status-warning'
            : 'bg-accent-purple';
      return (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-text-secondary">Topics</span>
            <div className="flex flex-wrap gap-1">
              {node.config.topics.slice(0, 4).map((topic) => (
                <span
                  key={topic}
                  className="max-w-full truncate rounded border border-accent-purple/30 bg-accent-purple/10 px-1.5 py-0.5 font-mono text-[10px] text-purple-200"
                >
                  {topic}
                </span>
              ))}
              {node.config.topics.length > 4 && (
                <span className="text-[10px] text-text-secondary">+{node.config.topics.length - 4}</span>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-text-secondary">Buffer</span>
              <span className="font-mono text-text-primary">{fillPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className={`h-full transition-all duration-150 ${barColor}`}
                style={{ width: `${fillPct}%` }}
              />
            </div>
          </div>
        </div>
      );
    }

    case 'microservice': {
      const totalCap = node.config.instances * node.config.maxRpsPerInstance;
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
            {node.config.instances}x
          </span>
          <span className="font-mono text-[10px] text-text-secondary">
            Cap {formatRps(totalCap)} rps
          </span>
        </div>
      );
    }

    case 'database': {
      const readPct = Math.round(node.config.readWriteRatio * 100);
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate font-mono text-[10px] text-text-primary">{node.config.engine}</span>
            <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] text-amber-300">
              {formatReplication(node.config.replication)}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-canvas">
            <div className="bg-accent-blue" style={{ width: `${readPct}%` }} title={`Read ${readPct}%`} />
            <div className="bg-amber-400" style={{ width: `${100 - readPct}%` }} title={`Write ${100 - readPct}%`} />
          </div>
        </div>
      );
    }

    case 'database_shard': {
      const utilPct = Math.min(100, Math.round((metrics?.utilization ?? 0) * 100));
      const readRps = metrics?.readRps ?? Math.round(node.config.maxReadRps);
      const writeRps = metrics?.writeRps ?? Math.round(node.config.maxWriteRps);
      const throughput = metrics?.throughputRps ?? metrics?.processedRps ?? 0;
      const barColor =
        utilPct >= 95
          ? 'bg-status-critical'
          : utilPct >= 75
            ? 'bg-status-warning'
            : 'bg-status-healthy';
      return (
        <div className="flex flex-col gap-1.5">
          <table className="w-full border-collapse font-mono text-[10px]">
            <thead>
              <tr className="border-b border-border-subtle/70 text-left text-text-secondary">
                <th className="pb-0.5 font-normal">Key Range</th>
                <th className="pb-0.5 text-right font-normal">Read</th>
                <th className="pb-0.5 text-right font-normal">Write</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="max-w-[90px] truncate pt-0.5 text-orange-300">
                  {node.config.shardKeyRange}
                </td>
                <td className="pt-0.5 text-right text-text-primary">{formatRps(readRps)}</td>
                <td className="pt-0.5 text-right text-text-primary">{formatRps(writeRps)}</td>
              </tr>
            </tbody>
          </table>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-text-secondary">Throughput</span>
            <span className="font-mono text-text-primary">{formatRps(throughput)} rps</span>
          </div>
          {metrics && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
              <div className={`h-full transition-all duration-150 ${barColor}`} style={{ width: `${utilPct}%` }} />
            </div>
          )}
        </div>
      );
    }

    case 'cdn': {
      const hitPct = Math.round(node.config.hitRate * 100);
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Edge Hit</span>
          <span className="rounded-full border border-teal-400/40 bg-teal-400/15 px-1.5 py-0.5 font-mono text-[10px] text-teal-300">
            {hitPct}%
          </span>
        </div>
      );
    }

    case 'blob_storage': {
      const tierLabel = node.config.storageTier.charAt(0).toUpperCase() + node.config.storageTier.slice(1);
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Tier</span>
          <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-primary">
            {tierLabel}
          </span>
        </div>
      );
    }

    default: {
      const exhaustive: never = node;
      return exhaustive;
    }
  }
}

export function renderLiveBadge(node: SysDesignNode, metrics?: NodeMetrics): ReactNode {
  if (!metrics) {
    return null;
  }
  if (metrics.status === 'down') {
    return <span className="font-medium text-status-critical">Offline (Down)</span>;
  }
  switch (node.type) {
    case 'client':
      return `${formatRps(metrics.incomingRps)} req/s`;
    case 'load_balancer':
      return `${formatRps(metrics.processedRps)} req/s · ${formatMs(metrics.latencyMs)}`;
    case 'api_gateway': {
      const isRateLimited = metrics.errorRps > 0 && metrics.utilization >= 0.95;
      const tone =
        metrics.status === 'critical'
          ? 'text-status-critical'
          : isRateLimited || metrics.status === 'warning'
            ? 'text-status-warning'
            : undefined;
      return (
        <span className={tone}>
          {formatMs(metrics.latencyMs)}
          {isRateLimited ? ' · Rate Limited' : ''}
        </span>
      );
    }
    case 'cache':
      return `Hit: ${Math.round((metrics.hitRate ?? node.config.hitRate) * 100)}%, ${formatMs(metrics.latencyMs)}`;
    case 'message_queue':
      return `${Math.round(metrics.queueDepth ?? 0)} / ${node.config.maxQueueDepth} msgs`;
    case 'microservice':
      return `${formatRps(metrics.processedRps)} rps · ${formatMs(metrics.latencyMs)}`;
    case 'database':
      return `R:${formatRps(metrics.readRps ?? 0)} / W:${formatRps(metrics.writeRps ?? 0)} rps`;
    case 'database_shard':
      return `Util: ${Math.round(metrics.utilization * 100)}% · ${formatMs(metrics.latencyMs)}`;
    case 'cdn':
      return `Edge: ${Math.round((metrics.hitRate ?? node.config.hitRate) * 100)}%, ${formatMs(metrics.latencyMs)}`;
    case 'blob_storage':
      return `${formatRps(metrics.processedRps)} rps · ${formatMs(metrics.latencyMs)}`;
    default: {
      const exhaustive: never = node;
      return exhaustive;
    }
  }
}
