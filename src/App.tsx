import { useEffect } from 'react';
import { DesignCanvas } from './components/canvas';
import { RightInspector } from './components/inspector';
import { ShareModal, TemplateGalleryModal } from './components/modals';
import { LeftSidebar } from './components/sidebar';
import { ToastBanner, TopToolbar, ViewportGuardBanner } from './components/toolbar';
import { useFileOperations } from './hooks/useFileOperations';
import { useShortcuts } from './hooks/useShortcuts';
import { useSimulationLoop } from './hooks/useSimulationLoop';
import { decodeDesignFromHash } from './io/urlShare';
import { useDesignStore, useSimulationStore, useUiStore } from './store';

export function App() {
  const document = useDesignStore((s) => s.document);
  const syncDocument = useSimulationStore((s) => s.syncDocument);
  const { handleSave } = useFileOperations();

  useEffect(() => {
    syncDocument(document, { syncControls: true });
  }, [document, syncDocument]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (decodeDesignFromHash(hash) === null) {
        return;
      }
      useDesignStore.getState().initFromBoot({ hash });
      useSimulationStore.getState().reset();
      useSimulationStore.getState().clearFaultStates();
      useUiStore.getState().setMode('design');
      useUiStore.getState().requestFitView();
      useUiStore.getState().showToast('Loaded shared architecture from URL', 'info');
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  useSimulationLoop();
  useShortcuts({
    onSave: async () => {
      await handleSave(false);
    },
  });

  return (
    <div className="flex h-full w-full flex-col bg-canvas text-text-primary">
      <TopToolbar />
      <ViewportGuardBanner />
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar />
        <DesignCanvas />
        <RightInspector />
      </main>
      <TemplateGalleryModal />
      <ShareModal />
      <ToastBanner />
    </div>
  );
}
