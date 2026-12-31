import { Monitor, X } from 'lucide-react';
import { useViewportGuard } from '../../hooks/useViewportGuard';

export function ViewportGuardBanner() {
  const { showBanner, dismissBanner } = useViewportGuard();

  if (!showBanner) {
    return null;
  }

  return (
    <div
      role="status"
      data-testid="viewport-guard-banner"
      className="flex shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-3 py-1.5 text-xs"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Monitor className="h-4 w-4 shrink-0 text-status-warning" aria-hidden="true" />
        <p className="text-text-secondary">
          <span className="font-medium text-text-primary">
            Desktop viewport recommended (1024px+):
          </span>{' '}
          Full architecture editing works best on a wider screen. The sidebar is collapsed by
          default so the canvas stays readable.
        </p>
      </div>

      <button
        type="button"
        onClick={dismissBanner}
        aria-label="Dismiss desktop recommendation"
        className="inline-flex shrink-0 items-center gap-1 rounded border border-border-subtle bg-card px-2 py-0.5 text-xs text-text-secondary transition-colors hover:text-text-primary"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        Dismiss
      </button>
    </div>
  );
}
