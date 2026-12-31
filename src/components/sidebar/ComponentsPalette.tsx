import { useState } from 'react';
import { FolderKanban, Info, ShieldCheck } from 'lucide-react';
import { COMPONENT_METADATA } from '../../schema/defaults';
import { COMPONENT_TYPES } from '../../schema/validators';
import type { ComponentType } from '../../schema/types';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import {
  COMPONENT_ACCENT_CLASSES,
  COMPONENT_ICONS,
  DND_COMPONENT_MIME,
  DND_GROUP_TOKEN,
} from '../shared/componentMeta';

const GROUP_DESCRIPTION = 'Organize related components into a labeled cluster or zone.';

function getStaggeredPosition(count: number): { x: number; y: number } {
  const col = count % 5;
  const row = Math.floor(count / 5) % 5;
  return {
    x: 100 + col * 60,
    y: 100 + row * 60,
  };
}

export function ComponentsPalette() {
  const mode = useUiStore((s) => s.mode);
  const paletteTooltipsEnabled = useUiStore((s) => s.paletteTooltipsEnabled);
  const setPaletteTooltipsEnabled = useUiStore((s) => s.setPaletteTooltipsEnabled);

  const addNode = useDesignStore((s) => s.addNode);
  const addGroup = useDesignStore((s) => s.addGroup);
  const itemCount = useDesignStore((s) => s.document.nodes.length + s.document.groups.length);

  const [hoveredTip, setHoveredTip] = useState<{ title: string; description: string } | null>(null);
  const isSimulate = mode === 'simulate';

  const handleDragStart = (event: React.DragEvent<HTMLButtonElement>, token: string) => {
    if (isSimulate) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData(DND_COMPONENT_MIME, token);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleAddComponent = (type: ComponentType) => {
    if (isSimulate) {
      return;
    }
    addNode(type, getStaggeredPosition(itemCount));
  };

  const handleAddGroup = () => {
    if (isSimulate) {
      return;
    }
    addGroup(getStaggeredPosition(itemCount));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border-subtle p-3">
        <div className="flex items-start gap-2 rounded-md border border-status-healthy/30 bg-status-healthy/10 px-2.5 py-2 text-xs text-status-healthy">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Drag &amp; drop onto canvas. 100% private, zero server storage.</span>
        </div>

        <label className="mt-2.5 flex cursor-pointer items-center justify-between text-xs text-text-secondary">
          <span className="flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            Beginner tooltips
          </span>
          <input
            type="checkbox"
            checked={paletteTooltipsEnabled}
            onChange={(e) => setPaletteTooltipsEnabled(e.target.checked)}
            className="h-3.5 w-3.5 accent-accent-blue"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {isSimulate && (
          <p className="mb-2.5 rounded border border-status-warning/30 bg-status-warning/10 px-2 py-1.5 text-[11px] text-status-warning">
            Switch to Design mode to add components.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          {COMPONENT_TYPES.map((type) => {
            const meta = COMPONENT_METADATA[type];
            const Icon = COMPONENT_ICONS[type];
            const accentClass = COMPONENT_ACCENT_CLASSES[type];

            return (
              <button
                key={type}
                type="button"
                draggable={!isSimulate}
                disabled={isSimulate}
                title={paletteTooltipsEnabled ? meta.description : undefined}
                onDragStart={(e) => handleDragStart(e, type)}
                onClick={() => handleAddComponent(type)}
                onMouseEnter={() =>
                  setHoveredTip({ title: meta.displayName, description: meta.description })
                }
                onMouseLeave={() => setHoveredTip(null)}
                onFocus={() =>
                  setHoveredTip({ title: meta.displayName, description: meta.description })
                }
                onBlur={() => setHoveredTip(null)}
                className="group flex flex-col items-start gap-1.5 rounded-lg border border-border-subtle bg-card p-2.5 text-left transition-colors hover:border-accent-blue/70 focus-visible:border-accent-blue focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon className={`h-4 w-4 shrink-0 ${accentClass}`} aria-hidden="true" />
                <span className="line-clamp-2 text-xs font-medium leading-tight text-text-primary">
                  {meta.displayName}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            draggable={!isSimulate}
            disabled={isSimulate}
            title={paletteTooltipsEnabled ? GROUP_DESCRIPTION : undefined}
            onDragStart={(e) => handleDragStart(e, DND_GROUP_TOKEN)}
            onClick={handleAddGroup}
            onMouseEnter={() =>
              setHoveredTip({ title: 'Group / Cluster', description: GROUP_DESCRIPTION })
            }
            onMouseLeave={() => setHoveredTip(null)}
            onFocus={() =>
              setHoveredTip({ title: 'Group / Cluster', description: GROUP_DESCRIPTION })
            }
            onBlur={() => setHoveredTip(null)}
            className="col-span-2 flex items-center gap-2 rounded-lg border border-dashed border-border-subtle bg-card/70 px-3 py-2.5 text-left transition-colors hover:border-accent-blue/70 focus-visible:border-accent-blue focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FolderKanban className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
            <span className="text-xs font-medium text-text-primary">Group / Cluster</span>
          </button>
        </div>
      </div>

      {paletteTooltipsEnabled && hoveredTip && (
        <div
          role="status"
          className="border-t border-border-subtle bg-canvas/80 px-3 py-2 text-xs text-text-secondary"
        >
          <p className="font-medium text-text-primary">{hoveredTip.title}</p>
          <p className="mt-0.5 leading-snug">{hoveredTip.description}</p>
        </div>
      )}
    </div>
  );
}
