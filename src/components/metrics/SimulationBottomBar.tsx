import { useUiStore } from '../../store/useUiStore';
import { BeginnerGuideCallout } from './BeginnerGuideCallout';
import { LiveMetricsPanel } from './LiveMetricsPanel';

export function SimulationBottomBar() {
  const mode = useUiStore((s) => s.mode);

  if (mode !== 'simulate') {
    return null;
  }

  return (
    <div
      data-testid="simulation-bottom-bar"
      className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-16"
    >
      <div className="pointer-events-auto flex max-w-full flex-wrap items-end justify-center gap-2.5">
        <LiveMetricsPanel />
        <BeginnerGuideCallout />
      </div>
    </div>
  );
}
