import { memo, useState } from 'react';
import { NodeResizer, type Node, type NodeProps, type ResizeParams } from '@xyflow/react';
import { snapToGrid } from '../../schema/defaults';
import type { SysDesignGroup } from '../../schema/types';
import { useDesignStore, useUiStore } from '../../store';
import { GROUP_COLOR_STYLES } from '../shared/componentMeta';

export type GroupFlowNodeData = {
  group: SysDesignGroup;
};

export type GroupFlowNode = Node<GroupFlowNodeData, 'groupContainer'>;

function GroupNodeInner({ data, selected }: NodeProps<GroupFlowNode>) {
  const { group } = data;
  const mode = useUiStore((s) => s.mode);
  const updateGroup = useDesignStore((s) => s.updateGroup);
  const resizeGroup = useDesignStore((s) => s.resizeGroup);

  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(group.label);

  const style = GROUP_COLOR_STYLES[group.color];
  const isSimulate = mode === 'simulate';

  const commitRename = () => {
    const trimmed = draftLabel.trim();
    if (trimmed.length > 0 && trimmed !== group.label) {
      updateGroup(group.id, { label: trimmed });
    } else {
      setDraftLabel(group.label);
    }
    setIsEditing(false);
  };

  const handleResizeEnd = (_event: unknown, params: ResizeParams) => {
    resizeGroup(group.id, {
      x: snapToGrid(params.x),
      y: snapToGrid(params.y),
      width: Math.max(160, snapToGrid(params.width)),
      height: Math.max(120, snapToGrid(params.height)),
    });
  };

  return (
    <div
      className={`relative h-full w-full rounded-xl border border-dashed transition-colors ${style.borderClass} ${style.bgClass} ${
        selected ? 'ring-1 ring-accent-blue/70' : ''
      }`}
      data-testid={`canvas-group-${group.id}`}
    >
      {!isSimulate && (
        <NodeResizer
          isVisible={Boolean(selected)}
          minWidth={160}
          minHeight={120}
          lineClassName="!border-accent-blue"
          handleClassName="!h-2.5 !w-2.5 !rounded-sm !border !border-surface !bg-accent-blue"
          onResizeEnd={handleResizeEnd}
        />
      )}

      <div className="absolute left-3 top-2.5 z-10">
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
                setDraftLabel(group.label);
                setIsEditing(false);
              }
            }}
            autoFocus
            className="nodrag nowheel rounded-full border border-accent-blue bg-canvas px-2.5 py-0.5 text-xs font-medium text-text-primary outline-none"
            aria-label="Rename group"
          />
        ) : (
          <span
            onDoubleClick={(e) => {
              if (isSimulate) {
                return;
              }
              e.stopPropagation();
              setDraftLabel(group.label);
              setIsEditing(true);
            }}
            title={isSimulate ? group.label : `${group.label} (Double-click to rename)`}
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.pillClass}`}
          >
            {group.label}
          </span>
        )}
      </div>
    </div>
  );
}

export const GroupNode = memo(GroupNodeInner);
