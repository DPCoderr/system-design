import { ArrowRight, Trash2 } from 'lucide-react';
import { PROTOCOLS } from '../../schema/validators';
import type { ConnectionProtocol } from '../../schema/types';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { PROTOCOL_STYLES } from '../shared/componentMeta';
import { NumberField, SelectField, TextField, type SelectOption } from './FieldPrimitives';

const PROTOCOL_OPTIONS: readonly SelectOption<ConnectionProtocol>[] = PROTOCOLS.map((protocol) => ({
  value: protocol,
  label: PROTOCOL_STYLES[protocol].label,
}));

interface EdgeInspectorProps {
  edgeId: string;
}

export function EdgeInspector({ edgeId }: EdgeInspectorProps) {
  const edge = useDesignStore((s) => s.document.connections.find((c) => c.id === edgeId));
  const nodes = useDesignStore((s) => s.document.nodes);
  const updateConnection = useDesignStore((s) => s.updateConnection);
  const deleteConnections = useDesignStore((s) => s.deleteConnections);

  const mode = useUiStore((s) => s.mode);
  const isSimulate = mode === 'simulate';

  if (!edge) {
    return null;
  }

  const fromNode = nodes.find((n) => n.id === edge.from);
  const toNode = nodes.find((n) => n.id === edge.to);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        <div className="rounded-md border border-border-subtle bg-card/70 p-2.5">
          <p className="mb-1 text-[10px] font-semibold tracking-wider text-text-secondary uppercase">
            Route
          </p>
          <div className="flex items-center gap-1.5 font-mono text-xs text-text-primary">
            <span className="truncate" title={fromNode ? `${fromNode.label} (${edge.from})` : edge.from}>
              {edge.from}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
            <span className="truncate" title={toNode ? `${toNode.label} (${edge.to})` : edge.to}>
              {edge.to}
            </span>
          </div>
        </div>

        <TextField
          label="Label"
          value={edge.label ?? ''}
          maxLength={40}
          placeholder="Optional edge label"
          disabled={isSimulate}
          onChange={(label) => updateConnection(edge.id, { label })}
        />

        <SelectField
          label="Protocol"
          value={edge.protocol}
          options={PROTOCOL_OPTIONS}
          disabled={isSimulate}
          onChange={(protocol) => updateConnection(edge.id, { protocol })}
        />

        <NumberField
          label="Weight"
          value={edge.weight}
          min={0.1}
          step={0.1}
          disabled={isSimulate}
          onChange={(weight) => updateConnection(edge.id, { weight })}
        />
      </div>

      {!isSimulate && (
        <div className="border-t border-border-subtle p-3">
          <button
            type="button"
            onClick={() => deleteConnections([edge.id])}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-1.5 text-xs font-medium text-status-critical transition-colors hover:bg-status-critical/20"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete Connection
          </button>
        </div>
      )}
    </div>
  );
}
