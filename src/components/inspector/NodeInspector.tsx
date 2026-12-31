import { useId } from 'react';
import { Trash2, Zap } from 'lucide-react';
import type { NodeFaultState } from '../../engine/types';
import { COMPONENT_METADATA } from '../../schema/defaults';
import { useDesignStore } from '../../store/useDesignStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';
import { COMPONENT_ACCENT_CLASSES, COMPONENT_ICONS } from '../shared/componentMeta';
import { TextField } from './FieldPrimitives';
import { NodeConfigFields } from './NodeConfigFields';

const FAULT_OPTIONS: readonly { value: NodeFaultState; label: string; activeClass: string }[] = [
  {
    value: 'healthy',
    label: 'Healthy',
    activeClass: 'border-status-healthy bg-status-healthy/20 text-status-healthy',
  },
  {
    value: 'degraded',
    label: 'Degraded',
    activeClass: 'border-status-warning bg-status-warning/20 text-status-warning',
  },
  {
    value: 'down',
    label: 'Down',
    activeClass: 'border-status-critical bg-status-critical/20 text-status-critical',
  },
];

interface NodeInspectorProps {
  nodeId: string;
}

export function NodeInspector({ nodeId }: NodeInspectorProps) {
  const node = useDesignStore((s) => s.document.nodes.find((n) => n.id === nodeId));
  const allNodes = useDesignStore((s) => s.document.nodes);
  const groups = useDesignStore((s) => s.document.groups);
  const updateNode = useDesignStore((s) => s.updateNode);
  const deleteNodes = useDesignStore((s) => s.deleteNodes);

  const mode = useUiStore((s) => s.mode);
  const isSimulate = mode === 'simulate';

  const faultState = useSimulationStore((s) => s.faultStates[nodeId] ?? 'healthy');
  const nodeMetrics = useSimulationStore((s) => s.nodeMetrics[nodeId]);
  const setNodeFaultState = useSimulationStore((s) => s.setNodeFaultState);

  const groupSelectId = useId();
  const notesId = useId();

  if (!node) {
    return null;
  }

  const meta = COMPONENT_METADATA[node.type];
  const Icon = COMPONENT_ICONS[node.type];
  const accentClass = COMPONENT_ACCENT_CLASSES[node.type];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-0.5 text-[11px] font-medium text-text-primary">
            <Icon className={`h-3 w-3 ${accentClass}`} aria-hidden="true" />
            {meta.displayName}
          </span>
          <span className="rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-text-secondary">
            {node.id}
          </span>
        </div>

        <TextField
          label="Label"
          value={node.label}
          disabled={isSimulate}
          onChange={(label) => {
            if (label.trim().length > 0) {
              updateNode(node.id, { label });
            }
          }}
        />

        {isSimulate && (
          <div className="space-y-2 rounded-lg border border-border-subtle bg-card/70 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-text-primary">
              <Zap className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
              Chaos Fault State
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {FAULT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={faultState === opt.value}
                  onClick={() => setNodeFaultState(node.id, opt.value)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                    faultState === opt.value
                      ? opt.activeClass
                      : 'border-border-subtle bg-canvas text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {nodeMetrics && (
              <div className="grid grid-cols-2 gap-1.5 border-t border-border-subtle pt-2 font-mono text-[11px]">
                <div>
                  <span className="text-text-secondary">In: </span>
                  <span className="text-text-primary">
                    {Math.round(nodeMetrics.incomingRps)} rps
                  </span>
                </div>
                <div>
                  <span className="text-text-secondary">Lat: </span>
                  <span className="text-text-primary">{nodeMetrics.latencyMs.toFixed(1)} ms</span>
                </div>
                <div>
                  <span className="text-text-secondary">Util: </span>
                  <span className="text-text-primary">
                    {Math.round(nodeMetrics.utilization * 100)}%
                  </span>
                </div>
                <div>
                  <span className="text-text-secondary">Err: </span>
                  <span className="text-text-primary">
                    {(nodeMetrics.errorRate * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="border-t border-border-subtle pt-3">
          <p className="mb-2.5 text-[10px] font-semibold tracking-wider text-text-secondary uppercase">
            Configuration
          </p>
          <NodeConfigFields
            node={node}
            allNodes={allNodes}
            disabled={isSimulate}
            onUpdateConfig={(config) => updateNode(node.id, { config })}
          />
        </div>

        <div className="space-y-3 border-t border-border-subtle pt-3">
          <div className="space-y-1">
            <label htmlFor={groupSelectId} className="block text-[11px] font-medium text-text-secondary">
              Group
            </label>
            <select
              id={groupSelectId}
              value={node.group ?? ''}
              disabled={isSimulate}
              onChange={(e) =>
                updateNode(node.id, { group: e.target.value ? e.target.value : undefined })
              }
              className="w-full rounded-md border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-text-primary focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="" className="bg-surface text-text-primary">
                None
              </option>
              {groups.map((group) => (
                <option key={group.id} value={group.id} className="bg-surface text-text-primary">
                  {group.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={notesId} className="block text-[11px] font-medium text-text-secondary">
              Notes
            </label>
            <textarea
              id={notesId}
              rows={3}
              value={node.notes ?? ''}
              disabled={isSimulate}
              placeholder="Architecture notes or trade-offs..."
              onChange={(e) => updateNode(node.id, { notes: e.target.value })}
              className="w-full resize-y rounded-md border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/60 focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      {!isSimulate && (
        <div className="border-t border-border-subtle p-3">
          <button
            type="button"
            onClick={() => deleteNodes([node.id])}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-1.5 text-xs font-medium text-status-critical transition-colors hover:bg-status-critical/20"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete Component
          </button>
        </div>
      )}
    </div>
  );
}
