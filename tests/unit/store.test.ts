import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, saveDraft } from '../../src/io/autosave';
import { encodeDesignToHash } from '../../src/io/urlShare';
import {
  MAX_HISTORY_ENTRIES,
  useDesignStore,
  useSimulationStore,
  useUiStore,
  simulationFlowRef,
} from '../../src/store';
import { DEFAULT_TEMPLATE, getTemplateById } from '../../src/templates';

describe('useDesignStore (T4.1)', () => {
  beforeEach(() => {
    clearDraft();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    useDesignStore.getState().initFromBoot({ hash: '' });
  });

  it('follows boot precedence: URL #design= hash > localStorage draft > default template', () => {
    const urlShortener = getTemplateById('url_shortener');
    const apiGateway = getTemplateById('api_gateway_rate_limit');
    expect(urlShortener).toBeDefined();
    expect(apiGateway).toBeDefined();

    // 1. Default template when neither hash nor draft exists
    useDesignStore.getState().initFromBoot({ hash: '' });
    expect(useDesignStore.getState().bootSource).toBe('default_template');
    expect(useDesignStore.getState().document.system.name).toBe('E-Commerce Order System');

    // 2. localStorage draft overrides default template
    saveDraft(urlShortener!.yaml, 'url_shortener.sysdesign.yaml');
    useDesignStore.getState().initFromBoot({ hash: '' });
    expect(useDesignStore.getState().bootSource).toBe('local_draft');
    expect(useDesignStore.getState().document.system.name).toBe('URL Shortener');
    expect(useDesignStore.getState().fileName).toBe('url_shortener.sysdesign.yaml');

    // 3. URL #design= hash overrides localStorage draft
    const hash = encodeDesignToHash(apiGateway!.yaml);
    useDesignStore.getState().initFromBoot({ hash });
    expect(useDesignStore.getState().bootSource).toBe('url_hash');
    expect(useDesignStore.getState().document.system.name).toBe('API Gateway + Rate Limiting');
  });

  it('coalesces continuous node drag updates into a single undo entry and snaps to 20px grid', () => {
    const store = useDesignStore.getState();
    const initialPos = store.document.layout?.nodes['clients'];
    expect(initialPos).toEqual({ x: 40, y: 240 });

    store.startNodeDrag();
    store.previewNodePositions([{ id: 'clients', x: 53, y: 247 }]);
    store.previewNodePositions([{ id: 'clients', x: 78, y: 263 }]);
    store.previewNodePositions([{ id: 'clients', x: 109, y: 291 }]);

    // During drag, no history entries are pushed yet
    expect(useDesignStore.getState().past).toHaveLength(0);

    store.commitNodeDrag([{ id: 'clients', x: 109, y: 291 }]);

    const afterDrag = useDesignStore.getState();
    expect(afterDrag.past).toHaveLength(1);
    expect(afterDrag.document.layout?.nodes['clients']).toEqual({ x: 100, y: 300 });
    expect(afterDrag.yamlSource).toContain('# E-Commerce Event-Driven Architecture');

    // Single undo restores the original position
    afterDrag.undo();
    expect(useDesignStore.getState().document.layout?.nodes['clients']).toEqual({ x: 40, y: 240 });
    expect(useDesignStore.getState().future).toHaveLength(1);

    // Redo reapplies the snapped position
    useDesignStore.getState().redo();
    expect(useDesignStore.getState().document.layout?.nodes['clients']).toEqual({ x: 100, y: 300 });
  });

  it('preserves Last Known Good State when YAML has syntax errors and resumes sync when fixed', () => {
    const store = useDesignStore.getState();
    const originalNodeCount = store.document.nodes.length;

    store.setYamlFromEditor('version: "1.0"\nsystem:\n  name: [unclosed');

    const erroredState = useDesignStore.getState();
    expect(erroredState.hasYamlErrors).toBe(true);
    expect(erroredState.diagnostics.some((d) => d.severity === 'error')).toBe(true);
    // Canvas document stays on Last Known Good State
    expect(erroredState.document.nodes).toHaveLength(originalNodeCount);

    // Fixing the YAML restores sync
    const fixedYaml = DEFAULT_TEMPLATE.yaml.replace('E-Commerce Order System', 'Fixed E-Commerce');
    useDesignStore.getState().setYamlFromEditor(fixedYaml);

    const recovered = useDesignStore.getState();
    expect(recovered.hasYamlErrors).toBe(false);
    expect(recovered.document.system.name).toBe('Fixed E-Commerce');
  });

  it('ungroups child nodes to absolute 20px-snapped coordinates when deleting a non-empty group', () => {
    const store = useDesignStore.getState();
    // In E-Commerce template: db_cluster is at (1160, 40), shard_01 is at relative (20, 60)
    expect(store.document.groups.some((g) => g.id === 'db_cluster')).toBe(true);
    expect(store.document.nodes.find((n) => n.id === 'shard_01')?.group).toBe('db_cluster');

    store.deleteGroup('db_cluster');

    const after = useDesignStore.getState();
    expect(after.document.groups.some((g) => g.id === 'db_cluster')).toBe(false);
    const shard01 = after.document.nodes.find((n) => n.id === 'shard_01');
    expect(shard01).toBeDefined();
    expect(shard01?.group).toBeUndefined();
    expect(after.document.layout?.nodes['shard_01']).toEqual({ x: 1180, y: 100 });
    expect(after.document.layout?.groups['db_cluster']).toBeUndefined();
  });

  it('caps undo history at 50 entries', () => {
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 10; i += 1) {
      useDesignStore.getState().updateNode('clients', { label: `Clients ${i}` });
    }
    expect(useDesignStore.getState().past).toHaveLength(MAX_HISTORY_ENTRIES);
  });
});

describe('useSimulationStore & useUiStore (T4.1)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDesignStore.getState().initFromBoot({ hash: '' });
    useSimulationStore.getState().reset();
  });

  it('steps simulation, populates granular nodeMetrics, and updates simulationFlowRef', () => {
    const doc = useDesignStore.getState().document;
    const sim = useSimulationStore.getState();
    sim.syncDocument(doc, { syncControls: true });
    const snapshot = sim.stepOnce();

    expect(snapshot).not.toBeNull();
    expect(useSimulationStore.getState().nodeMetrics['clients']).toBeDefined();
    expect(Object.keys(simulationFlowRef.current).length).toBeGreaterThan(0);

    sim.cycleNodeFaultState('cache');
    expect(useSimulationStore.getState().faultStates['cache']).toBe('degraded');
    sim.cycleNodeFaultState('cache');
    expect(useSimulationStore.getState().faultStates['cache']).toBe('down');
    sim.cycleNodeFaultState('cache');
    expect(useSimulationStore.getState().faultStates['cache']).toBeUndefined();
  });

  it('toggles mode and persists Beginner Guide preference in localStorage', () => {
    const ui = useUiStore.getState();
    ui.setMode('simulate');
    expect(useUiStore.getState().mode).toBe('simulate');

    ui.setBeginnerGuideEnabled(false);
    expect(useUiStore.getState().beginnerGuideEnabled).toBe(false);
    const saved = window.localStorage.getItem('sysdesign:prefs:v1');
    expect(saved).toContain('"beginnerGuideEnabled":false');
  });
});
