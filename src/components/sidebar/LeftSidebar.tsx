import { useEffect, useState } from 'react';
import { Code2, LayoutGrid, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { CodeTab } from './CodeTab';
import { ComponentsPalette } from './ComponentsPalette';

export function LeftSidebar() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const sidebarTab = useUiStore((s) => s.sidebarTab);
  const sidebarWidth = useUiStore((s) => s.sidebarWidth);
  const setSidebarTab = useUiStore((s) => s.setSidebarTab);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const setSidebarWidth = useUiStore((s) => s.setSidebarWidth);
  const hasYamlErrors = useDesignStore((s) => s.hasYamlErrors);
  const hasSyncConflict = useDesignStore((s) => s.syncConflict !== null);
  const showCodeAlertDot = hasYamlErrors || hasSyncConflict;

  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    if (!isResizing) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      setSidebarWidth(event.clientX);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isResizing, setSidebarWidth]);

  if (!sidebarOpen) {
    return (
      <aside
        aria-label="Collapsed sidebar"
        className="flex h-full w-11 shrink-0 flex-col items-center gap-2 border-r border-border-subtle bg-surface py-2"
      >
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="rounded p-1.5 text-text-secondary transition-colors hover:bg-card hover:text-text-primary"
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setSidebarTab('components')}
          aria-label="Open Components tab"
          title="Components"
          className={`rounded p-1.5 transition-colors hover:bg-card ${
            sidebarTab === 'components' ? 'text-accent-blue' : 'text-text-secondary'
          }`}
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setSidebarTab('code')}
          aria-label="Open Code tab"
          title="Code (YAML)"
          className={`rounded p-1.5 transition-colors hover:bg-card ${
            sidebarTab === 'code' ? 'text-accent-blue' : 'text-text-secondary'
          }`}
        >
          <Code2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Sidebar"
      style={{ width: sidebarWidth }}
      className="relative flex h-full shrink-0 flex-col border-r border-border-subtle bg-surface"
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-2 py-1.5">
        <div role="tablist" aria-label="Sidebar tabs" className="flex flex-1 gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={sidebarTab === 'components'}
            onClick={() => setSidebarTab('components')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              sidebarTab === 'components'
                ? 'border border-accent-blue/60 bg-accent-blue/15 text-text-primary'
                : 'border border-transparent text-text-secondary hover:bg-card hover:text-text-primary'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Components
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sidebarTab === 'code'}
            onClick={() => setSidebarTab('code')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              sidebarTab === 'code'
                ? 'border border-accent-blue/60 bg-accent-blue/15 text-text-primary'
                : 'border border-transparent text-text-secondary hover:bg-card hover:text-text-primary'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Code
            {showCodeAlertDot && (
              <span
                aria-label="YAML errors present"
                className={`h-1.5 w-1.5 rounded-full ${
                  hasSyncConflict ? 'bg-status-warning' : 'bg-status-critical'
                }`}
              />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="ml-1.5 rounded p-1.5 text-text-secondary transition-colors hover:bg-card hover:text-text-primary"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1">
        {sidebarTab === 'components' ? <ComponentsPalette /> : <CodeTab />}
      </div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onPointerDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        className={`absolute top-0 right-0 h-full w-1 cursor-col-resize transition-colors hover:bg-accent-blue/60 ${
          isResizing ? 'bg-accent-blue' : 'bg-transparent'
        }`}
      />
    </aside>
  );
}
