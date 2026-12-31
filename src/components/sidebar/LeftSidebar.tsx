import { useEffect, useState } from 'react';
import { Check, Code2, Copy, LayoutGrid, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { ComponentsPalette } from './ComponentsPalette';

function CodePreviewPane() {
  const yamlSource = useDesignStore((s) => s.yamlSource);
  const nodeCount = useDesignStore((s) => s.document.nodes.length);
  const edgeCount = useDesignStore((s) => s.document.connections.length);
  const hasYamlErrors = useDesignStore((s) => s.hasYamlErrors);
  const errorCount = useDesignStore(
    (s) => s.diagnostics.filter((d) => d.severity === 'error').length,
  );
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yamlSource);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
        <span className="text-[11px] text-text-secondary">Real-time YAML preview</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-[11px] font-medium text-text-primary transition-colors hover:border-accent-blue"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-status-healthy" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copy YAML
            </>
          )}
        </button>
      </div>

      <pre className="flex-1 overflow-auto bg-canvas p-3 font-mono text-[11px] leading-relaxed text-text-primary">
        <code>{yamlSource}</code>
      </pre>

      <div className="flex items-center justify-between border-t border-border-subtle bg-surface px-3 py-2 text-[11px]">
        <span className="font-mono text-text-secondary">
          {nodeCount} {nodeCount === 1 ? 'node' : 'nodes'}, {edgeCount}{' '}
          {edgeCount === 1 ? 'edge' : 'edges'}
        </span>
        {hasYamlErrors ? (
          <span className="font-medium text-status-critical">
            {errorCount} {errorCount === 1 ? 'error' : 'errors'}
          </span>
        ) : (
          <span className="font-medium text-status-healthy">Valid YAML</span>
        )}
      </div>
    </div>
  );
}

export function LeftSidebar() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const sidebarTab = useUiStore((s) => s.sidebarTab);
  const sidebarWidth = useUiStore((s) => s.sidebarWidth);
  const setSidebarTab = useUiStore((s) => s.setSidebarTab);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const setSidebarWidth = useUiStore((s) => s.setSidebarWidth);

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
        {sidebarTab === 'components' ? <ComponentsPalette /> : <CodePreviewPane />}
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
