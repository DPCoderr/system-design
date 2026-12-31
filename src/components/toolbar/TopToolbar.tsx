import {
  Activity,
  LayoutGrid,
  PanelLeft,
  PencilRuler,
  Redo2,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { useDesignStore } from '../../store/useDesignStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';
import { TEMPLATES, getTemplateById } from '../../templates';
import { SimulationControls } from './SimulationControls';

export function TopToolbar() {
  const fileName = useDesignStore((s) => s.fileName);
  const isDirty = useDesignStore((s) => s.isDirty);
  const canUndo = useDesignStore((s) => s.past.length > 0);
  const canRedo = useDesignStore((s) => s.future.length > 0);
  const undo = useDesignStore((s) => s.undo);
  const redo = useDesignStore((s) => s.redo);
  const applyAutoLayout = useDesignStore((s) => s.applyAutoLayout);
  const loadDocumentFromYaml = useDesignStore((s) => s.loadDocumentFromYaml);

  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  const isPlaying = useSimulationStore((s) => s.isPlaying);
  const resetSimulation = useSimulationStore((s) => s.reset);
  const clearFaultStates = useSimulationStore((s) => s.clearFaultStates);

  const isSimulate = mode === 'simulate';

  const handleTemplateChange = (templateId: string) => {
    if (isSimulate) {
      return;
    }
    const tpl = getTemplateById(templateId);
    if (!tpl) {
      return;
    }
    resetSimulation();
    clearFaultStates();
    loadDocumentFromYaml(tpl.yaml, `${tpl.id}.sysdesign.yaml`);
  };

  return (
    <header className="flex shrink-0 flex-col border-b border-border-subtle bg-surface">
      <div className="flex h-12 items-center justify-between gap-3 px-3">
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

          <span className="hidden truncate font-mono text-xs text-text-secondary lg:inline">
            {fileName}{' '}
            <span className={isDirty ? 'text-status-warning' : 'text-status-healthy'}>
              ({isDirty ? 'Unsaved' : 'Saved'})
            </span>
          </span>

          <select
            aria-label="Load template"
            defaultValue=""
            disabled={isSimulate}
            title={isSimulate ? 'Switch to Design mode to load a template' : 'Load a template'}
            onChange={(e) => {
              if (e.target.value) {
                handleTemplateChange(e.target.value);
                e.target.value = '';
              }
            }}
            className="rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary outline-none focus:border-accent-blue disabled:cursor-not-allowed disabled:opacity-45"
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

          <span className="hidden items-center gap-1 rounded-full border border-status-healthy/30 bg-status-healthy/10 px-2 py-0.5 text-xs font-medium text-status-healthy xl:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% Local
          </span>
        </div>

        <div
          role="group"
          aria-label="Workspace mode"
          className="inline-flex shrink-0 items-center rounded-lg border border-border-subtle bg-canvas p-0.5"
        >
          <button
            type="button"
            aria-pressed={!isSimulate}
            onClick={() => setMode('design')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              !isSimulate
                ? 'bg-accent-blue text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <PencilRuler className="h-3.5 w-3.5" aria-hidden="true" />
            Design
          </button>
          <button
            type="button"
            aria-pressed={isSimulate}
            onClick={() => setMode('simulate')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              isSimulate
                ? 'bg-status-healthy/20 text-status-healthy ring-1 ring-status-healthy/50'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {isSimulate && isPlaying ? (
              <span
                className="h-2 w-2 animate-pulse rounded-full bg-status-healthy"
                aria-hidden="true"
              />
            ) : (
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Simulate (Live)
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo || isSimulate}
            title={isSimulate ? 'Undo disabled in Simulate mode' : 'Undo (Ctrl+Z)'}
            aria-label="Undo"
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo || isSimulate}
            title={isSimulate ? 'Redo disabled in Simulate mode' : 'Redo (Ctrl+Y)'}
            aria-label="Redo"
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2 py-1 text-xs text-text-primary transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={isSimulate}
            onClick={() => {
              void applyAutoLayout();
            }}
            title={isSimulate ? 'Auto-Layout disabled in Simulate mode' : 'Auto-Layout'}
            className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-card px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:border-accent-blue hover:text-accent-blue disabled:cursor-not-allowed disabled:opacity-40"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Layout
          </button>
        </div>
      </div>

      {isSimulate && <SimulationControls />}
    </header>
  );
}
