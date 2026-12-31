import { useEffect } from 'react';
import { DesignCanvas } from './components/canvas';
import { RightInspector } from './components/inspector';
import { LeftSidebar } from './components/sidebar';
import { TopToolbar } from './components/toolbar';
import { useSimulationLoop } from './hooks/useSimulationLoop';
import { useDesignStore, useSimulationStore } from './store';

export function App() {
  const document = useDesignStore((s) => s.document);
  const syncDocument = useSimulationStore((s) => s.syncDocument);

  useEffect(() => {
    syncDocument(document, { syncControls: true });
  }, [document, syncDocument]);

  useSimulationLoop();

  return (
    <div className="flex h-full w-full flex-col bg-canvas text-text-primary">
      <TopToolbar />
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar />
        <DesignCanvas />
        <RightInspector />
      </main>
    </div>
  );
}
