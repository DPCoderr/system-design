import { useState, type ReactNode } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Zap } from 'lucide-react';
import type { NodeHealthStatus, NodeMetrics } from '../../engine/types';
import type { ComponentType, LayoutDirection } from '../../schema/types';
import { useDesignStore, useSimulationStore, useUiStore } from '../../store';
import { COMPONENT_ACCENT_CLASSES, COMPONENT_ICONS } from '../shared/componentMeta';

interface BaseCardProps {
  nodeId: string;
  type: ComponentType;
  label: string;
  selected: boolean;
  direction: LayoutDirection;
  width: number;
  minHeight: number;
  children: ReactNode;
  liveBadge?: ReactNode;
}

function getStatusBorderClasses(status: NodeHealthStatus | undefined, selected: boolean): string {
  if (status === 'down') {
    return 'border-status-critical shadow-[0_0_16px_rgba(244,63,94,0.35)] opacity-85';
  }
  if (status === 'critical') {
    return 'border-status-critical shadow-[0_0_14px_rgba(244,63,94,0.3)]';
  }
  if (status === 'warning') {
    return 'border-status-warning shadow-[0_0_14px_rgba(245,158,11,0.28)]';
  }
  if (status === 'healthy') {
    return selected
      ? 'border-accent-blue ring-1 ring-accent-blue/60 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
      : 'border-status-healthy/60 shadow-[0_0_12px_rgba(16,185,129,0.18)]';
  }
  return selected
    ? 'border-accent-blue ring-1 ring-accent-blue/60 shadow-lg'
    : 'border-border-subtle hover:border-slate-500';
}

export function BaseCard({
  nodeId,
  type,
  label,
  selected,
  direction,
  width,
  minHeight,
  children,
  liveBadge,
}: BaseCardProps) {
  const mode = useUiStore((s) => s.mode);
  const metrics: NodeMetrics | undefined = useSimulationStore((s) => s.nodeMetrics[nodeId]);
  const faultState = useSimulationStore((s) => s.faultStates[nodeId] ?? 'healthy');
  const cycleNodeFaultState = useSimulationStore((s) => s.cycleNodeFaultState);
  const updateNode = useDesignStore((s) => s.updateNode);

  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(label);

  const Icon = COMPONENT_ICONS[type];
  const accentClass = COMPONENT_ACCENT_CLASSES[type];
  const isSimulate = mode === 'simulate';
  const statusClass = getStatusBorderClasses(isSimulate ? metrics?.status : undefined, selected);

  const targetPos = direction === 'TB' ? Position.Top : Position.Left;
  const sourcePos = direction === 'TB' ? Position.Bottom : Position.Right;

  const commitRename = () => {
    const trimmed = draftLabel.trim();
    if (trimmed.length > 0 && trimmed !== label) {
      updateNode(nodeId, { label: trimmed });
    } else {
      setDraftLabel(label);
    }
    setIsEditing(false);
  };

  return (
    <div
      style={{ width, minHeight }}
      className={`group relative flex flex-col rounded-lg border bg-card text-text-primary transition-shadow ${statusClass}`}
      data-testid={`canvas-node-${nodeId}`}
    >
      <Handle
        type="target"
        position={targetPos}
        isConnectable={!isSimulate}
        className="!h-2.5 !w-2.5 !border-2 !border-surface !bg-accent-blue"
      />

      <div className="flex items-center justify-between gap-1.5 border-b border-border-subtle/80 px-2.5 py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} aria-hidden="true" />
          {isEditing ? (
            <input
              type="text"
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitRename();
                } else if (e.key === 'Escape') {
                  setDraftLabel(label);
                  setIsEditing(false);
                }
              }}
              autoFocus
              className="nodrag nowheel w-full rounded bg-canvas px-1 py-0.5 text-xs font-semibold text-text-primary outline-none ring-1 ring-accent-blue"
              aria-label="Rename component"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                if (isSimulate) {
                  return;
                }
                e.stopPropagation();
                setDraftLabel(label);
                setIsEditing(true);
              }}
              title={isSimulate ? label : `${label} (Double-click to rename)`}
              className="truncate text-xs font-semibold tracking-tight text-text-primary"
            >
              {label}
            </span>
          )}
        </div>

        {isSimulate && (
          <button
            type="button"
            data-testid={`fault-toggle-${nodeId}`}
            aria-label={`Toggle fault state for ${label} (currently ${faultState})`}
            onClick={(e) => {
              e.stopPropagation();
              cycleNodeFaultState(nodeId);
            }}
            title={`Fault state: ${faultState}. Click to cycle Healthy -> Degraded -> Down.`}
            className={`nodrag inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium transition-opacity ${
              faultState === 'down'
                ? 'bg-status-critical/20 text-status-critical opacity-100'
                : faultState === 'degraded'
                  ? 'bg-status-warning/20 text-status-warning opacity-100'
                  : 'bg-surface/80 text-text-secondary opacity-0 hover:text-text-primary focus-visible:opacity-100 group-hover:opacity-100'
            }`}
          >
            <Zap className="h-2.5 w-2.5" aria-hidden="true" />
            {faultState === 'healthy'
              ? 'Fault'
              : faultState === 'degraded'
                ? 'Degraded'
                : 'Down'}
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-center gap-1 px-2.5 py-2 text-[11px]">
        {children}
      </div>

      {isSimulate && liveBadge !== undefined && (
        <div className="border-t border-border-subtle/70 bg-surface/60 px-2.5 py-1 font-mono text-[10px] text-text-secondary">
          {liveBadge}
        </div>
      )}

      <Handle
        type="source"
        position={sourcePos}
        isConnectable={!isSimulate}
        className="!h-2.5 !w-2.5 !border-2 !border-surface !bg-accent-blue"
      />
    </div>
  );
}
