import { Plus, Trash2 } from 'lucide-react';
import type { ApiGatewayRoute, SysDesignNode } from '../../schema/types';

interface GatewayRoutesFieldProps {
  nodeId: string;
  routes: ApiGatewayRoute[];
  availableNodes: SysDesignNode[];
  disabled?: boolean;
  onChange: (routes: ApiGatewayRoute[]) => void;
}

export function GatewayRoutesField({
  nodeId,
  routes,
  availableNodes,
  disabled,
  onChange,
}: GatewayRoutesFieldProps) {
  const targetOptions = availableNodes.filter((n) => n.id !== nodeId);

  const handleAddRoute = () => {
    const defaultTarget = targetOptions[0]?.id;
    if (!defaultTarget) {
      return;
    }
    const nextRoute: ApiGatewayRoute = {
      path: `/route-${routes.length + 1}/*`,
      target: defaultTarget,
    };
    onChange([...routes, nextRoute]);
  };

  const handleUpdateRoute = (index: number, patch: Partial<ApiGatewayRoute>) => {
    const next = routes.map((route, idx) => (idx === index ? { ...route, ...patch } : route));
    onChange(next);
  };

  const handleRemoveRoute = (index: number) => {
    onChange(routes.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-text-secondary">Routes</span>
        <button
          type="button"
          disabled={disabled || targetOptions.length === 0}
          onClick={handleAddRoute}
          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-0.5 text-[11px] text-text-primary transition-colors hover:border-accent-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add route
        </button>
      </div>

      {routes.length === 0 ? (
        <p className="rounded border border-dashed border-border-subtle px-2.5 py-2 text-[11px] text-text-secondary">
          No explicit routes configured.
        </p>
      ) : (
        <div className="space-y-2">
          {routes.map((route, index) => (
            <div
              key={`${route.path}-${index}`}
              className="space-y-1.5 rounded-md border border-border-subtle bg-card/70 p-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label={`Route ${index + 1} path`}
                  value={route.path}
                  disabled={disabled}
                  placeholder="/api/*"
                  onChange={(e) => {
                    if (e.target.value.trim().length > 0) {
                      handleUpdateRoute(index, { path: e.target.value });
                    }
                  }}
                  className="min-w-0 flex-1 rounded border border-border-subtle bg-canvas px-2 py-1 font-mono text-[11px] text-text-primary focus:border-accent-blue focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove route ${index + 1}`}
                  onClick={() => handleRemoveRoute(index)}
                  className="rounded p-1 text-text-secondary transition-colors hover:bg-status-critical/15 hover:text-status-critical disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label={`Route ${index + 1} target`}
                  value={route.target}
                  disabled={disabled}
                  onChange={(e) => handleUpdateRoute(index, { target: e.target.value })}
                  className="min-w-0 flex-1 rounded border border-border-subtle bg-canvas px-2 py-1 text-[11px] text-text-primary focus:border-accent-blue focus:outline-none disabled:opacity-60"
                >
                  {!targetOptions.some((n) => n.id === route.target) && (
                    <option value={route.target} className="bg-surface text-text-primary">
                      {route.target}
                    </option>
                  )}
                  {targetOptions.map((targetNode) => (
                    <option
                      key={targetNode.id}
                      value={targetNode.id}
                      className="bg-surface text-text-primary"
                    >
                      {targetNode.label} ({targetNode.id})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  aria-label={`Route ${index + 1} traffic percent`}
                  min={0}
                  max={100}
                  placeholder="%"
                  value={route.trafficPct ?? ''}
                  disabled={disabled}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (raw === '') {
                      const next = routes.map((r, idx) => {
                        if (idx !== index) {
                          return r;
                        }
                        const { trafficPct: _removed, ...rest } = r;
                        void _removed;
                        return rest;
                      });
                      onChange(next);
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) {
                      handleUpdateRoute(index, {
                        trafficPct: Math.max(0, Math.min(100, parsed)),
                      });
                    }
                  }}
                  className="w-16 rounded border border-border-subtle bg-canvas px-2 py-1 font-mono text-[11px] text-text-primary focus:border-accent-blue focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
