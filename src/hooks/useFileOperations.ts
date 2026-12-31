import { useCallback } from 'react';
import {
  downloadJsonFile,
  ensureYamlFileName,
  openDesignFile,
  saveDesignFile,
} from '../io/fileAccess';
import { exportDiagramImage, type ImageExportFormat } from '../io/imageExport';
import { parseJsonDocument } from '../schema/jsonSync';
import { serializeDocumentToYaml } from '../schema/yamlSync';
import type { SysDesignDocument } from '../schema/types';
import { useDesignStore } from '../store/useDesignStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { useUiStore } from '../store/useUiStore';

function hasExplicitLayout(doc: SysDesignDocument): boolean {
  if (!doc.layout) {
    return false;
  }
  const hasNodes = Object.keys(doc.layout.nodes).length > 0;
  const hasGroups = Object.keys(doc.layout.groups).length > 0;
  return hasNodes || hasGroups;
}

export function useFileOperations() {
  const handleSave = useCallback(async (forceSaveAs = false): Promise<boolean> => {
    const { yamlSource, fileName, fileHandle, markSaved } = useDesignStore.getState();
    const { showToast } = useUiStore.getState();

    try {
      const result = await saveDesignFile({
        yaml: yamlSource,
        fileName,
        fileHandle,
        forceSaveAs,
      });

      if (!result.saved) {
        return false;
      }

      markSaved(result.fileName, result.fileHandle);
      const suffix = result.mode === 'download' ? ' (downloaded)' : '';
      showToast(`Saved ${result.fileName}${suffix}`, 'success');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save file.';
      showToast(`Save failed: ${message}`, 'error');
      return false;
    }
  }, []);

  const handleOpen = useCallback(async (): Promise<boolean> => {
    const { showToast } = useUiStore.getState();
    const { loadDocumentFromYaml, applyAutoLayout } = useDesignStore.getState();
    const { reset, clearFaultStates } = useSimulationStore.getState();

    try {
      const opened = await openDesignFile();
      if (!opened) {
        return false;
      }

      let yamlToLoad = opened.content;
      let targetFileName = opened.fileName;
      let handleToKeep = opened.fileHandle;

      if (opened.format === 'json') {
        const parsedJson = parseJsonDocument(opened.content);
        if (!parsedJson.document) {
          const firstError =
            parsedJson.diagnostics.find((d) => d.severity === 'error')?.message ??
            'Invalid JSON architecture file.';
          showToast(`Open failed: ${firstError}`, 'error');
          return false;
        }
        yamlToLoad = serializeDocumentToYaml(parsedJson.document);
        targetFileName = ensureYamlFileName(opened.fileName);
        handleToKeep = null;
      }

      const loaded = loadDocumentFromYaml(yamlToLoad, targetFileName, handleToKeep);
      if (!loaded) {
        const firstError =
          useDesignStore.getState().diagnostics.find((d) => d.severity === 'error')?.message ??
          'Invalid SysDesign YAML file.';
        showToast(`Open failed: ${firstError}`, 'error');
        return false;
      }

      reset();
      clearFaultStates();
      useUiStore.getState().setMode('design');

      const loadedDoc = useDesignStore.getState().document;
      if (loadedDoc.nodes.length > 0 && !hasExplicitLayout(loadedDoc)) {
        await applyAutoLayout();
        useDesignStore.getState().markSaved(targetFileName, handleToKeep);
      }

      useUiStore.getState().requestFitView();
      showToast(`Opened ${targetFileName}`, 'success');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open file.';
      showToast(`Open failed: ${message}`, 'error');
      return false;
    }
  }, []);

  const handleExportJson = useCallback((): void => {
    const { document, fileName } = useDesignStore.getState();
    const { showToast } = useUiStore.getState();
    try {
      const exportedName = downloadJsonFile(document, fileName);
      showToast(`Exported ${exportedName}`, 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to export JSON.';
      showToast(`Export failed: ${message}`, 'error');
    }
  }, []);

  const handleExportImage = useCallback(async (format: ImageExportFormat): Promise<boolean> => {
    const { document, fileName } = useDesignStore.getState();
    const { showToast } = useUiStore.getState();
    try {
      const result = await exportDiagramImage(document, format, fileName);
      showToast(`Exported ${result.fileName}`, 'success');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : `Unable to export ${format.toUpperCase()}.`;
      showToast(`Export failed: ${message}`, 'error');
      return false;
    }
  }, []);

  return {
    handleSave,
    handleOpen,
    handleExportJson,
    handleExportImage,
  };
}
