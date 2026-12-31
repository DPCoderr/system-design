import { Lightbulb, X } from 'lucide-react';
import type { Insight } from '../../engine/types';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useUiStore } from '../../store/useUiStore';

const DEFAULT_MESSAGE =
  'System healthy: Traffic is flowing smoothly within capacity limits. Try raising Traffic or clicking a node to test failures.';

function getSeverityStyles(severity: Insight['severity'] | undefined): {
  container: string;
  icon: string;
  badge: string;
} {
  if (severity === 'critical') {
    return {
      container: 'border-status-critical/50 bg-surface/95',
      icon: 'text-status-critical',
      badge: 'text-status-critical',
    };
  }
  if (severity === 'warning') {
    return {
      container: 'border-status-warning/50 bg-surface/95',
      icon: 'text-status-warning',
      badge: 'text-status-warning',
    };
  }
  return {
    container: 'border-accent-blue/40 bg-surface/95',
    icon: 'text-accent-blue',
    badge: 'text-accent-blue',
  };
}

export function BeginnerGuideCallout() {
  const beginnerGuideEnabled = useUiStore((s) => s.beginnerGuideEnabled);
  const setBeginnerGuideEnabled = useUiStore((s) => s.setBeginnerGuideEnabled);
  const activeInsight = useSimulationStore((s) => s.activeInsight);

  if (!beginnerGuideEnabled) {
    return (
      <button
        type="button"
        onClick={() => setBeginnerGuideEnabled(true)}
        data-testid="reopen-beginner-guide"
        aria-label="Show Beginner Guide"
        title="Show Beginner Guide insights"
        className="inline-flex items-center gap-1.5 self-end rounded-lg border border-border-subtle bg-surface/95 px-2.5 py-2 text-xs font-medium text-text-secondary shadow-lg backdrop-blur-sm transition-colors hover:border-accent-blue hover:text-text-primary"
      >
        <Lightbulb className="h-3.5 w-3.5 text-accent-blue" aria-hidden="true" />
        Guide
      </button>
    );
  }

  const styles = getSeverityStyles(activeInsight?.severity);
  const message = activeInsight?.message ?? DEFAULT_MESSAGE;

  return (
    <aside
      aria-label="Beginner Guide"
      data-testid="beginner-guide-callout"
      className={`flex max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-xl backdrop-blur-sm ${styles.container}`}
    >
      <Lightbulb className={`mt-0.5 h-4 w-4 shrink-0 ${styles.icon}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[10px] font-semibold tracking-wider uppercase ${styles.badge}`}
          >
            Beginner Guide
          </span>
          <button
            type="button"
            onClick={() => setBeginnerGuideEnabled(false)}
            aria-label="Dismiss Beginner Guide"
            title="Dismiss Beginner Guide"
            className="rounded p-0.5 text-text-secondary transition-colors hover:bg-card hover:text-text-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-0.5 text-xs leading-snug text-text-primary" data-testid="beginner-guide-message">
          {message}
        </p>
      </div>
    </aside>
  );
}
