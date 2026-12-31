import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileCode2, FileJson, Image, Link2 } from 'lucide-react';

export interface ExportMenuProps {
  onExportPng: () => void | Promise<void>;
  onExportSvg: () => void | Promise<void>;
  onExportJson: () => void;
  onOpenShareModal: () => void;
}

export function ExportMenu({
  onExportPng,
  onExportSvg,
  onExportJson,
  onOpenShareModal,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [busyFormat, setBusyFormat] = useState<'png' | 'svg' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const runImageExport = async (format: 'png' | 'svg', handler: () => void | Promise<void>) => {
    setBusyFormat(format);
    setOpen(false);
    try {
      await handler();
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        disabled={busyFormat !== null}
        className="inline-flex items-center gap-1 rounded border border-border-subtle bg-card px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:border-slate-500 disabled:cursor-wait disabled:opacity-60"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{busyFormat ? `Exporting ${busyFormat.toUpperCase()}...` : 'Export'}</span>
        <ChevronDown className="h-3 w-3 text-text-secondary" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Export options"
          data-testid="export-menu-dropdown"
          className="absolute right-0 z-40 mt-1.5 w-48 overflow-hidden rounded-lg border border-border-subtle bg-surface py-1 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void runImageExport('png', onExportPng);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-primary transition-colors hover:bg-card"
          >
            <Image className="h-3.5 w-3.5 text-accent-blue" aria-hidden="true" />
            Export PNG
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void runImageExport('svg', onExportSvg);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-primary transition-colors hover:bg-card"
          >
            <FileCode2 className="h-3.5 w-3.5 text-accent-purple" aria-hidden="true" />
            Export SVG
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onExportJson();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-primary transition-colors hover:bg-card"
          >
            <FileJson className="h-3.5 w-3.5 text-status-healthy" aria-hidden="true" />
            Export JSON
          </button>

          <div className="my-1 border-t border-border-subtle" role="separator" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenShareModal();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-primary transition-colors hover:bg-card"
          >
            <Link2 className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
            Copy Shareable Link
          </button>
        </div>
      )}
    </div>
  );
}
