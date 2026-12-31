import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Link2, ShieldAlert } from 'lucide-react';
import { buildShareUrl, MAX_RECOMMENDED_SHARE_URL_LENGTH } from '../../io/urlShare';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { ModalShell } from './ModalShell';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to selection-based fallback below.
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ShareModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const showToast = useUiStore((s) => s.showToast);

  const yamlSource = useDesignStore((s) => s.yamlSource);
  const lastGoodYamlSource = useDesignStore((s) => s.lastGoodYamlSource);
  const hasYamlErrors = useDesignStore((s) => s.hasYamlErrors);

  const [copied, setCopied] = useState(false);

  const yamlToShare = hasYamlErrors ? lastGoodYamlSource : yamlSource;
  const shareUrl = useMemo(() => buildShareUrl(yamlToShare), [yamlToShare]);

  if (activeModal !== 'share') {
    return null;
  }

  const isLongUrl = shareUrl.length > MAX_RECOMMENDED_SHARE_URL_LENGTH;

  const close = () => {
    setCopied(false);
    setActiveModal(null);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      showToast('Shareable link copied to clipboard', 'success');
    } else {
      showToast('Select the link manually to copy it', 'error');
    }
  };

  return (
    <ModalShell
      title="Share Architecture Link"
      subtitle="Generate a 100% local URL fragment containing your compressed YAML diagram."
      onClose={close}
      maxWidthClass="max-w-xl"
      testId="share-modal"
    >
      <div className="space-y-4">
        <div
          role="note"
          data-testid="share-privacy-notice"
          className="rounded-lg border border-status-warning/40 bg-status-warning/10 p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
              aria-hidden="true"
            />
            <div className="space-y-1 text-xs leading-relaxed text-text-secondary">
              <p className="font-semibold text-text-primary">
                Privacy notice: your full architecture is embedded in this link
              </p>
              <p>
                No data is uploaded to any server. The diagram is compressed into the{' '}
                <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px] text-text-primary">
                  #design=
                </code>{' '}
                URL fragment, which browsers never send in HTTP requests. Anyone who receives this
                link can decode and read all component names, settings, notes, and YAML comments.
              </p>
            </div>
          </div>
        </div>

        {hasYamlErrors && (
          <div className="flex items-start gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 p-3 text-xs text-text-secondary">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-status-critical"
              aria-hidden="true"
            />
            <span>
              Your YAML editor currently has unresolved errors. This link encodes the last valid
              diagram state so recipients can open it cleanly.
            </span>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="share-url-input" className="font-medium text-text-primary">
              Shareable URL
            </label>
            <span
              className={`font-mono text-[11px] ${
                isLongUrl ? 'text-status-warning' : 'text-text-secondary'
              }`}
            >
              {shareUrl.length.toLocaleString()} chars
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Link2
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-secondary"
                aria-hidden="true"
              />
              <input
                id="share-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-md border border-border-subtle bg-canvas py-2 pr-3 pl-8 font-mono text-xs text-text-primary outline-none focus:border-accent-blue"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                void handleCopy();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent-blue px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Link
                </>
              )}
            </button>
          </div>

          {isLongUrl && (
            <p className="mt-1.5 text-[11px] text-status-warning">
              This architecture produces a long URL. Some chat apps may truncate very long links;
              consider saving and sharing the <code className="font-mono">.sysdesign.yaml</code>{' '}
              file instead.
            </p>
          )}
        </div>

        <div className="flex justify-end border-t border-border-subtle pt-3">
          <button
            type="button"
            onClick={close}
            className="rounded-md border border-border-subtle bg-card px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-slate-500"
          >
            Done
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
