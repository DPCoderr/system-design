import { useEffect } from 'react';
import { LayoutGrid, PanelLeft, Redo2, ShieldCheck, Undo2 } from 'lucide-react';
import { DesignCanvas } from './components/canvas';
import { RightInspector } from './components/inspector';
import { LeftSidebar } from './components/sidebar';
import { useDesignStore, useSimulationStore, useUiStore } from './store';
import { TEMPLATES, getTemplateById } from './templates';

export function App() {
  const document = useDesignStore((s) => s.document);
  const fileName = useDesignStore((s) => s.fileName);
  const isDirty = useDesignStore((s) => s.isDirty);
  const canUndo = useDesignStore((s) => s.past.length > 0);
  const canRedo = useDesignStore((s) => s.future.length > 0);
  const undo = useDesignStore((s) => s.undo);
  const redo = useDesignStore((s) => s.redo);
  const applyAutoLayout = useDesignStore((s) => s.applyAutoLayout);
  const loadDocumentFromYaml = useDesignStore((s) => s.loadDocumentFromYaml);

  const syncDocument = useSimulationStore((s) => s.syncDocument);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  useEffect(() => {
    syncDocument(document, { syncControls: true });
  }, [document, syncDocument]);

  const handleTemplateChange = (templateId: string) => {
    const tpl = getTemplateById(templateId);
    if (!tpl) {
      return;
    }
    loadDocumentFromYaml(tpl.yaml, `${tpl.id}.sysdesign.yaml`);
  };

  return (
    <div className="flex h-full w-full flex-col bg-canvas text-text-primary">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={toggleSidebar}
            className={`rounded p-1.5 transition-colors ${
              sidebarOpen
                ? 'bg-card text-text-primary'
                : 'text-text-secondary hover:bg-card hover:text-text-primary'
            }`}
            title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
            aria-label={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="text-sm font-semibold tracking-tight text-text-primary">
            SysDesign.io
          </span>

          <span className="hidden truncate font-mono text-xs text-text-secondary sm:inline">
            {fileName}{' '}
            <span className={isDirty ? 'text-status-warning' : 'text-status-healthy'}>
              ({isDirty ? 'Unsaved' : 'Saved'})
            </span>
          </span>

          <select
            aria-label="Load template"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                handleTemplateChange(e.target.value);
                e.target.value = '';
              }
            }}
            className="rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary outline-none focus:border-accent-blue"
          >
            <option value="" disabled>
              Templates...
            </option>
            {TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>

          <span className="hidden items-center gap-1 rounded-full border border-status-healthy/30 bg-status-healthy/10 px-2 py-0.5 text-xs font-medium text-status-healthy md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% Local
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              void applyAutoLayout();
            }}
            className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-card px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:border-accent-blue hover:text-accent-blue"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Layout
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar />
        <DesignCanvas />
        <RightInspector />
      </main>
    </div>
  );
}
