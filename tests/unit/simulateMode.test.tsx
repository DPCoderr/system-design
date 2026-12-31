import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/App';
import { Sparkline } from '../../src/components/metrics';
import { clearDraft } from '../../src/io/autosave';
import { useDesignStore, useSimulationStore, useUiStore } from '../../src/store';

function resetAllStores(): void {
  clearDraft();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  useDesignStore.getState().initFromBoot({ hash: '' });
  useSimulationStore.getState().reset();
  useSimulationStore.getState().clearFaultStates();
  useSimulationStore
    .getState()
    .syncDocument(useDesignStore.getState().document, { syncControls: true });
  useUiStore.setState({
    mode: 'design',
    sidebarTab: 'components',
    sidebarOpen: true,
    beginnerGuideEnabled: true,
    paletteTooltipsEnabled: true,
  });
}

describe('Simulate mode controls, metrics bar, and Beginner Guide (T6.1)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetAllStores();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('switches to Simulate mode, locks structural controls, and runs 10Hz ticks', () => {
    render(<App />);

    // In Design mode, simulation controls and bottom metrics bar are hidden.
    expect(screen.queryByTestId('simulation-controls')).not.toBeInTheDocument();
    expect(screen.queryByTestId('simulation-bottom-bar')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /auto-layout/i })).not.toBeDisabled();

    // Switch to Simulate (Live)
    fireEvent.click(screen.getByRole('button', { name: /simulate \(live\)/i }));

    expect(useUiStore.getState().mode).toBe('simulate');
    expect(useSimulationStore.getState().isPlaying).toBe(true);
    expect(screen.getByTestId('simulation-controls')).toBeInTheDocument();
    expect(screen.getByTestId('packet-overlay')).toBeInTheDocument();
    expect(screen.getByTestId('simulation-bottom-bar')).toBeInTheDocument();
    expect(screen.getByTestId('live-metrics-panel')).toBeInTheDocument();
    expect(screen.getByTestId('beginner-guide-callout')).toBeInTheDocument();
    expect(screen.getByTestId('sparkline-throughput')).toBeInTheDocument();
    expect(screen.getByTestId('sparkline-latency')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-throughput')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-latency')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-queue')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-error-rate')).toBeInTheDocument();

    // Structural toolbar actions are locked in Simulate mode.
    expect(screen.getByRole('button', { name: /auto-layout/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /templates/i })).toBeDisabled();

    const initialTick = useSimulationStore.getState().snapshot?.tick ?? 0;
    expect(initialTick).toBeGreaterThanOrEqual(1);

    // Advance 1 second -> 10 ticks at 10Hz.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useSimulationStore.getState().snapshot?.tick).toBe(initialTick + 10);
    expect(useSimulationStore.getState().history.length).toBeGreaterThanOrEqual(2);

    // Pausing stops the 10Hz interval completely.
    fireEvent.click(screen.getByRole('button', { name: /pause simulation/i }));
    const pausedTick = useSimulationStore.getState().snapshot?.tick ?? 0;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useSimulationStore.getState().snapshot?.tick).toBe(pausedTick);

    // Switching back to Design hides metrics/controls and keeps simulation paused.
    fireEvent.click(screen.getByRole('button', { name: /^design$/i }));
    expect(useUiStore.getState().mode).toBe('design');
    expect(useSimulationStore.getState().isPlaying).toBe(false);
    expect(screen.queryByTestId('simulation-controls')).not.toBeInTheDocument();
    expect(screen.queryByTestId('simulation-bottom-bar')).not.toBeInTheDocument();
  });

  it('updates Speed, Traffic, Failure Rate, and 3x Spike controls live', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /simulate \(live\)/i }));

    fireEvent.change(screen.getByLabelText(/^speed$/i), { target: { value: '2' } });
    expect(useSimulationStore.getState().speed).toBe(2);

    fireEvent.change(screen.getByLabelText(/^traffic$/i), { target: { value: '6000' } });
    expect(useSimulationStore.getState().trafficRps).toBe(6000);

    fireEvent.change(screen.getByLabelText(/failure rate/i), { target: { value: '15' } });
    expect(useSimulationStore.getState().failureRate).toBe(15);

    // Trigger 3x traffic spike
    fireEvent.click(screen.getByRole('button', { name: /spike \(3x\)/i }));
    expect(useSimulationStore.getState().globalMetrics.spikeRemainingSec).toBe(5);

    act(() => {
      vi.advanceTimersByTime(500);
    });

    const snapshot = useSimulationStore.getState().snapshot;
    expect(snapshot?.global.effectiveTrafficRps).toBe(18000);
    expect(snapshot?.global.errorRatePct).toBeGreaterThanOrEqual(15);
    expect(screen.getByTestId('kpi-error-rate').textContent).toMatch(/%/);
  });

  it('cycles per-node fault state on canvas card, updates status glow, and surfaces SPOF insight', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /simulate \(live\)/i }));

    const lbCard = screen.getByTestId('canvas-node-lb');
    const faultToggle = screen.getByTestId('fault-toggle-lb');

    // Healthy -> Degraded -> Down
    fireEvent.click(faultToggle);
    expect(useSimulationStore.getState().faultStates['lb']).toBe('degraded');
    fireEvent.click(faultToggle);
    expect(useSimulationStore.getState().faultStates['lb']).toBe('down');

    // Advance enough ticks for insight evaluation (5 ticks = 500ms) + hysteresis.
    act(() => {
      vi.advanceTimersByTime(600);
    });

    const lbMetrics = useSimulationStore.getState().nodeMetrics['lb'];
    expect(lbMetrics?.status).toBe('down');
    expect(lbCard.className).toContain('border-status-critical');
    expect(lbCard.textContent).toContain('Offline (Down)');
    expect(useSimulationStore.getState().globalMetrics.errorRatePct).toBeGreaterThan(50);
    expect(screen.getByTestId('beginner-guide-message').textContent).toMatch(
      /Single Point of Failure/i,
    );

    // Restore faults button clears the down state.
    fireEvent.click(screen.getByRole('button', { name: /restore \(1\)/i }));
    expect(useSimulationStore.getState().faultStates['lb']).toBeUndefined();
  });

  it('builds Kafka queue buffer and updates Queue Depth KPI on traffic spike', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /simulate \(live\)/i }));

    // Raise traffic and trigger 3x spike so broker queues messages faster than shards drain.
    fireEvent.change(screen.getByLabelText(/^traffic$/i), { target: { value: '12000' } });
    fireEvent.click(screen.getByRole('button', { name: /spike \(3x\)/i }));

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    const brokerMetrics = useSimulationStore.getState().nodeMetrics['broker'];
    expect(brokerMetrics?.queueDepth ?? 0).toBeGreaterThan(0);
    expect(useSimulationStore.getState().globalMetrics.totalQueueDepth).toBeGreaterThan(0);
    const brokerCard = screen.getByTestId('canvas-node-broker');
    expect(brokerCard.textContent).toMatch(/\d+ \/ 2000 msgs/);
  });

  it('persists Beginner Guide dismissal in localStorage and allows re-enabling it', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /simulate \(live\)/i }));

    expect(screen.getByTestId('beginner-guide-callout')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss beginner guide/i }));
    expect(screen.queryByTestId('beginner-guide-callout')).not.toBeInTheDocument();
    expect(useUiStore.getState().beginnerGuideEnabled).toBe(false);
    expect(window.localStorage.getItem('sysdesign:prefs:v1')).toContain(
      '"beginnerGuideEnabled":false',
    );

    // Re-enable from the compact Guide toggle in the bottom bar.
    fireEvent.click(screen.getByTestId('reopen-beginner-guide'));
    expect(screen.getByTestId('beginner-guide-callout')).toBeInTheDocument();
    expect(useUiStore.getState().beginnerGuideEnabled).toBe(true);
    expect(window.localStorage.getItem('sysdesign:prefs:v1')).toContain(
      '"beginnerGuideEnabled":true',
    );
  });

  it('renders Sparkline safely with empty, single-point, and non-finite inputs', () => {
    const { rerender } = render(
      <Sparkline label="Throughput" values={[]} strokeColor="#10b981" currentText="0 rps" />,
    );
    expect(screen.getByRole('img', { name: /throughput 60 second trend/i })).toBeInTheDocument();

    rerender(
      <Sparkline
        label="Throughput"
        values={[Number.NaN, 100, Number.POSITIVE_INFINITY, 250]}
        strokeColor="#10b981"
        currentText="250 rps"
      />,
    );
    const polyline = document.querySelector('polyline');
    expect(polyline).not.toBeNull();
    expect(polyline?.getAttribute('points')).not.toContain('NaN');
    expect(polyline?.getAttribute('points')).not.toContain('Infinity');
  });
});
