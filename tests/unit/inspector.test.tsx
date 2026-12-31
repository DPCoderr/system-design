import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { RightInspector } from '../../src/components/inspector';
import { LeftSidebar } from '../../src/components/sidebar';
import { useDesignStore } from '../../src/store/useDesignStore';
import { useSimulationStore } from '../../src/store/useSimulationStore';
import { useUiStore } from '../../src/store/useUiStore';

const COMMENTED_YAML = `# Architecture header comment
version: "1.0"
system:
  name: Inspector Test System
groups:
  # Primary data tier comment
  - id: data_tier
    label: Data Tier
    color: slate
nodes:
  - id: clients
    type: client
    label: Web Clients
    config:
      baseTrafficShare: 1
  # Hot cache node comment
  - id: redis_cache
    type: cache
    label: Redis Cache
    group: data_tier
    config:
      hitRate: 0.85
      maxRps: 15000
      hitLatencyMs: 1.5
      missLatencyMs: 12
      evictionPolicy: LRU
connections:
  # Edge traffic comment
  - id: clients__redis_cache
    from: clients
    to: redis_cache
    protocol: http
    weight: 1
layout:
  direction: LR
  nodes:
    clients:
      x: 40
      y: 80
    redis_cache:
      x: 40
      y: 60
  groups:
    data_tier:
      x: 240
      y: 20
      width: 320
      height: 240
`;

describe('RightInspector & LeftSidebar', () => {
  beforeEach(() => {
    localStorage.clear();
    const loaded = useDesignStore.getState().loadDocumentFromYaml(COMMENTED_YAML, 'test.sysdesign.yaml');
    expect(loaded).toBe(true);
    useDesignStore.getState().clearSelection();
    useSimulationStore.getState().clearFaultStates();
    useUiStore.setState({
      mode: 'design',
      sidebarOpen: true,
      sidebarTab: 'components',
      sidebarWidth: 300,
      paletteTooltipsEnabled: true,
    });
  });

  it('is hidden when selection is null', () => {
    const { container } = render(<RightInspector />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Inspector' })).toBeNull();
  });

  it('updates node label and cache hit rate in document and YAML while preserving comments', () => {
    useDesignStore.getState().setSelection({ type: 'node', id: 'redis_cache' });
    render(<RightInspector />);

    const labelInput = screen.getByLabelText('Label');
    fireEvent.change(labelInput, { target: { value: 'Edge Redis Cluster' } });

    const hitRateInput = screen.getByLabelText('Hit Rate');
    fireEvent.change(hitRateInput, { target: { value: '92' } });

    const state = useDesignStore.getState();
    const updatedNode = state.document.nodes.find((n) => n.id === 'redis_cache');
    expect(updatedNode?.label).toBe('Edge Redis Cluster');
    expect(updatedNode?.type).toBe('cache');
    if (updatedNode?.type === 'cache') {
      expect(updatedNode.config.hitRate).toBe(0.92);
    }

    expect(state.yamlSource).toContain('# Architecture header comment');
    expect(state.yamlSource).toContain('# Hot cache node comment');
    expect(state.yamlSource).toContain('label: Edge Redis Cluster');
    expect(state.yamlSource).toContain('hitRate: 0.92');
  });

  it('updates edge protocol in document and YAML while preserving comments', () => {
    useDesignStore.getState().setSelection({ type: 'edge', id: 'clients__redis_cache' });
    render(<RightInspector />);

    const protocolSelect = screen.getByLabelText('Protocol');
    fireEvent.change(protocolSelect, { target: { value: 'cache' } });

    const state = useDesignStore.getState();
    const updatedEdge = state.document.connections.find((c) => c.id === 'clients__redis_cache');
    expect(updatedEdge?.protocol).toBe('cache');
    expect(state.yamlSource).toContain('# Edge traffic comment');
    expect(state.yamlSource).toContain('protocol: cache');
  });

  it('updates group color in document and YAML while preserving comments', () => {
    useDesignStore.getState().setSelection({ type: 'group', id: 'data_tier' });
    render(<RightInspector />);

    const emeraldButton = screen.getByRole('button', { name: 'Group color Emerald' });
    fireEvent.click(emeraldButton);

    const state = useDesignStore.getState();
    const updatedGroup = state.document.groups.find((g) => g.id === 'data_tier');
    expect(updatedGroup?.color).toBe('emerald');
    expect(state.yamlSource).toContain('# Primary data tier comment');
    expect(state.yamlSource).toContain('color: emerald');
  });

  it('closes the inspector when clicking the close button', () => {
    useDesignStore.getState().setSelection({ type: 'node', id: 'clients' });
    render(<RightInspector />);

    fireEvent.click(screen.getByRole('button', { name: 'Close inspector' }));
    expect(useDesignStore.getState().selection).toBeNull();
  });

  it('disables structural edits and exposes fault state controls in Simulate mode', () => {
    useUiStore.getState().setMode('simulate');
    useDesignStore.getState().setSelection({ type: 'node', id: 'redis_cache' });
    render(<RightInspector />);

    expect(screen.getByLabelText('Label')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delete Component' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Degraded' }));
    expect(useSimulationStore.getState().faultStates.redis_cache).toBe('degraded');

    fireEvent.click(screen.getByRole('button', { name: 'Down' }));
    expect(useSimulationStore.getState().faultStates.redis_cache).toBe('down');
  });

  it('renders LeftSidebar components palette and switches to Code preview tab', () => {
    render(<LeftSidebar />);

    expect(
      screen.getByText('Drag & drop onto canvas. 100% private, zero server storage.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Group / Cluster' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'API Gateway' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    expect(screen.getByRole('button', { name: 'Copy YAML' })).toBeInTheDocument();
    expect(screen.getByText('2 nodes, 1 edge')).toBeInTheDocument();
    expect(screen.getByText('Valid YAML')).toBeInTheDocument();
  });
});
