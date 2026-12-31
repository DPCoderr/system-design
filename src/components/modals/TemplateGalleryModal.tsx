import { useMemo, useState } from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import { parseYamlDocument } from '../../schema/yamlSync';
import { useDesignStore } from '../../store/useDesignStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';
import { TEMPLATES, type TemplateDefinition } from '../../templates';
import { ModalShell } from './ModalShell';

interface TemplateStats {
  nodes: number;
  connections: number;
  groups: number;
}

function computeTemplateStats(template: TemplateDefinition): TemplateStats {
  const parsed = parseYamlDocument(template.yaml);
  if (!parsed.document) {
    return { nodes: 0, connections: 0, groups: 0 };
  }
  return {
    nodes: parsed.document.nodes.length,
    connections: parsed.document.connections.length,
    groups: parsed.document.groups.length,
  };
}

export function TemplateGalleryModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const setMode = useUiStore((s) => s.setMode);
  const requestFitView = useUiStore((s) => s.requestFitView);
  const showToast = useUiStore((s) => s.showToast);

  const isDirty = useDesignStore((s) => s.isDirty);
  const fileName = useDesignStore((s) => s.fileName);
  const loadDocumentFromYaml = useDesignStore((s) => s.loadDocumentFromYaml);

  const resetSimulation = useSimulationStore((s) => s.reset);
  const clearFaultStates = useSimulationStore((s) => s.clearFaultStates);

  const [pendingTemplate, setPendingTemplate] = useState<TemplateDefinition | null>(null);

  const statsById = useMemo(() => {
    const map = new Map<string, TemplateStats>();
    for (const tpl of TEMPLATES) {
      map.set(tpl.id, computeTemplateStats(tpl));
    }
    return map;
  }, []);

  if (activeModal !== 'templates') {
    return null;
  }

  const close = () => {
    setPendingTemplate(null);
    setActiveModal(null);
  };

  const applyTemplate = (template: TemplateDefinition) => {
    resetSimulation();
    clearFaultStates();
    setMode('design');
    const targetFileName = `${template.id}.sysdesign.yaml`;
    loadDocumentFromYaml(template.yaml, targetFileName, null);
    requestFitView();
    showToast(`Loaded template: ${template.name}`, 'success');
    close();
  };

  const handleSelectTemplate = (template: TemplateDefinition) => {
    if (isDirty) {
      setPendingTemplate(template);
      return;
    }
    applyTemplate(template);
  };

  return (
    <ModalShell
      title="Template Gallery"
      subtitle="Start from a pre-configured system architecture or a blank workspace."
      onClose={close}
      maxWidthClass="max-w-3xl"
      testId="template-gallery-modal"
    >
      {pendingTemplate && (
        <div
          role="alert"
          data-testid="unsaved-template-confirm"
          className="mb-4 rounded-lg border border-status-warning/40 bg-status-warning/10 p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-text-primary">
                Unsaved changes in <span className="font-mono">{fileName}</span>
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Loading <span className="font-medium text-text-primary">{pendingTemplate.name}</span>{' '}
                will replace your current diagram. Save your local file first if you want to keep
                these edits.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyTemplate(pendingTemplate)}
                  className="rounded-md bg-status-warning px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
                >
                  Discard &amp; Load Template
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTemplate(null)}
                  className="rounded-md border border-border-subtle bg-card px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-slate-500"
                >
                  Keep Current Diagram
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEMPLATES.map((template) => {
          const stats = statsById.get(template.id) ?? { nodes: 0, connections: 0, groups: 0 };
          const isPending = pendingTemplate?.id === template.id;

          return (
            <button
              key={template.id}
              type="button"
              data-testid={`template-card-${template.id}`}
              onClick={() => handleSelectTemplate(template)}
              className={`group flex flex-col items-start rounded-lg border p-4 text-left transition-colors ${
                isPending
                  ? 'border-status-warning bg-card ring-1 ring-status-warning/50'
                  : 'border-border-subtle bg-card hover:border-accent-blue'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold text-text-primary group-hover:text-accent-blue">
                  {template.name}
                </span>
                <span className="shrink-0 rounded-full border border-border-subtle bg-surface px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                  {template.category}
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                {template.description}
              </p>

              <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-text-secondary">
                <Layers className="h-3.5 w-3.5 text-accent-blue" aria-hidden="true" />
                <span>
                  {stats.nodes} {stats.nodes === 1 ? 'node' : 'nodes'} · {stats.connections}{' '}
                  {stats.connections === 1 ? 'edge' : 'edges'}
                  {stats.groups > 0
                    ? ` · ${stats.groups} ${stats.groups === 1 ? 'group' : 'groups'}`
                    : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}
