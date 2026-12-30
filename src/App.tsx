import { ShieldCheck } from 'lucide-react';

export function App() {
  return (
    <div className="flex h-full w-full flex-col bg-canvas text-text-primary">
      <header className="flex h-12 items-center justify-between border-b border-border-subtle bg-surface px-4">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tracking-tight text-text-primary">
            SysDesign.io
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-status-healthy/30 bg-status-healthy/10 px-2 py-0.5 text-xs font-medium text-status-healthy">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% Local
          </span>
        </div>
        <span className="font-mono text-xs text-text-secondary">
          v1.0 · Privacy-First Architecture Simulator
        </span>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-border-subtle bg-card p-6 text-center shadow-lg">
          <h1 className="text-lg font-semibold text-text-primary">SysDesign.io Ready</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Zero-network client-side workspace initialized. Canvas, YAML sync, and simulation engine
            coming in Milestones 2–6.
          </p>
        </div>
      </main>
    </div>
  );
}
