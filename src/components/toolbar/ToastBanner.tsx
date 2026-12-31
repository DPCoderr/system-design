import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUiStore } from '../../store/useUiStore';

const AUTO_DISMISS_MS = 3500;

export function ToastBanner() {
  const toast = useUiStore((s) => s.toast);
  const clearToast = useUiStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      clearToast();
    }, AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [clearToast, toast]);

  if (!toast) {
    return null;
  }

  const toneStyles =
    toast.tone === 'success'
      ? 'border-status-healthy/40 bg-surface text-status-healthy'
      : toast.tone === 'error'
        ? 'border-status-critical/40 bg-surface text-status-critical'
        : 'border-accent-blue/40 bg-surface text-accent-blue';

  const Icon =
    toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="ui-toast"
      className={`fixed top-14 right-4 z-50 flex max-w-sm items-center gap-2 rounded-lg border px-3 py-2 text-xs shadow-xl ${toneStyles}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-text-primary">{toast.message}</span>
      <button
        type="button"
        onClick={clearToast}
        aria-label="Dismiss notification"
        className="rounded p-0.5 text-text-secondary transition-colors hover:bg-card hover:text-text-primary"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
