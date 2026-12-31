import { useId } from 'react';
import { Trash2 } from 'lucide-react';
import { GROUP_COLORS } from '../../schema/validators';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { GROUP_COLOR_STYLES } from '../shared/componentMeta';
import { TextField } from './FieldPrimitives';

interface GroupInspectorProps {
  groupId: string;
}

export function GroupInspector({ groupId }: GroupInspectorProps) {
  const group = useDesignStore((s) => s.document.groups.find((g) => g.id === groupId));
  const updateGroup = useDesignStore((s) => s.updateGroup);
  const deleteGroup = useDesignStore((s) => s.deleteGroup);

  const mode = useUiStore((s) => s.mode);
  const isSimulate = mode === 'simulate';
  const notesId = useId();

  if (!group) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        <span className="inline-block rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-text-secondary">
          {group.id}
        </span>

        <TextField
          label="Label"
          value={group.label}
          disabled={isSimulate}
          onChange={(label) => {
            if (label.trim().length > 0) {
              updateGroup(group.id, { label });
            }
          }}
        />

        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-text-secondary">Color</span>
          <div className="flex items-center gap-2">
            {GROUP_COLORS.map((color) => {
              const style = GROUP_COLOR_STYLES[color];
              const isSelected = group.color === color;
              return (
                <button
                  key={color}
                  type="button"
                  disabled={isSimulate}
                  aria-label={`Group color ${style.label}`}
                  aria-pressed={isSelected}
                  title={style.label}
                  onClick={() => updateGroup(group.id, { color })}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? 'border-text-primary ring-2 ring-accent-blue/70'
                      : 'border-border-subtle hover:border-text-secondary'
                  }`}
                >
                  <span className={`h-4 w-4 rounded-full ${style.swatchClass}`} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={notesId} className="block text-[11px] font-medium text-text-secondary">
            Notes
          </label>
          <textarea
            id={notesId}
            rows={4}
            value={group.notes ?? ''}
            disabled={isSimulate}
            placeholder="Describe this cluster or boundary..."
            onChange={(e) => updateGroup(group.id, { notes: e.target.value })}
            className="w-full resize-y rounded-md border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/60 focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
      </div>

      {!isSimulate && (
        <div className="border-t border-border-subtle p-3">
          <button
            type="button"
            onClick={() => deleteGroup(group.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-1.5 text-xs font-medium text-status-critical transition-colors hover:bg-status-critical/20"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Ungroup &amp; Delete
          </button>
        </div>
      )}
    </div>
  );
}
