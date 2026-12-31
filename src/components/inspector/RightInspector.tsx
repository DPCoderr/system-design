import { X } from 'lucide-react';
import { useDesignStore } from '../../store/useDesignStore';
import { EdgeInspector } from './EdgeInspector';
import { GroupInspector } from './GroupInspector';
import { NodeInspector } from './NodeInspector';

function getInspectorTitle(type: 'node' | 'edge' | 'group'): string {
  switch (type) {
    case 'node':
      return 'Component Inspector';
    case 'edge':
      return 'Connection Inspector';
    case 'group':
      return 'Group Inspector';
  }
}

export function RightInspector() {
  const selection = useDesignStore((s) => s.selection);
  const clearSelection = useDesignStore((s) => s.clearSelection);

  if (selection === null) {
    return null;
  }

  return (
    <aside
      aria-label="Inspector"
      className="flex h-full w-[300px] shrink-0 flex-col border-l border-border-subtle bg-surface"
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-3.5 py-2.5">
        <h2 className="text-xs font-semibold text-text-primary">
          {getInspectorTitle(selection.type)}
        </h2>
        <button
          type="button"
          onClick={clearSelection}
          aria-label="Close inspector"
          className="rounded p-1 text-text-secondary transition-colors hover:bg-card hover:text-text-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {selection.type === 'node' && <NodeInspector nodeId={selection.id} />}
      {selection.type === 'edge' && <EdgeInspector edgeId={selection.id} />}
      {selection.type === 'group' && <GroupInspector groupId={selection.id} />}
    </aside>
  );
}
