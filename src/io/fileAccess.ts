import type { SysDesignDocument } from '../schema/types';
import { serializeDocumentToJson } from '../schema/jsonSync';

export type DesignFileFormat = 'yaml' | 'json';

export interface OpenedDesignFile {
  content: string;
  fileName: string;
  format: DesignFileFormat;
  fileHandle: FileSystemFileHandle | null;
}

export interface SaveDesignFileOptions {
  yaml: string;
  fileName: string;
  fileHandle?: FileSystemFileHandle | null;
  forceSaveAs?: boolean;
}

export interface SaveDesignFileResult {
  saved: boolean;
  cancelled?: boolean;
  fileName: string;
  fileHandle: FileSystemFileHandle | null;
  mode: 'fsa' | 'download';
}

interface PickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface OpenFilePickerOptions {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: PickerAcceptType[];
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: PickerAcceptType[];
}

interface WindowWithFileSystemAccess extends Window {
  showOpenFilePicker?: (options?: OpenFilePickerOptions) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>;
}

const YAML_EXTENSIONS = ['.sysdesign.yaml', '.yaml', '.yml'];

export function supportsFileSystemAccess(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const fsaWindow = window as WindowWithFileSystemAccess;
  return (
    typeof fsaWindow.showOpenFilePicker === 'function' &&
    typeof fsaWindow.showSaveFilePicker === 'function'
  );
}

export function detectFileFormat(fileName: string): DesignFileFormat {
  return fileName.toLowerCase().endsWith('.json') ? 'json' : 'yaml';
}

export function ensureYamlFileName(fileName: string): string {
  const trimmed = fileName.trim();
  if (trimmed.length === 0) {
    return 'architecture.sysdesign.yaml';
  }
  const lower = trimmed.toLowerCase();
  if (YAML_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return trimmed;
  }
  const withoutJson = lower.endsWith('.json') ? trimmed.slice(0, -5) : trimmed;
  return `${withoutJson}.sysdesign.yaml`;
}

export function toBaseFileStem(fileName: string): string {
  const trimmed = fileName.trim();
  if (trimmed.length === 0) {
    return 'architecture';
  }
  return (
    trimmed
      .replace(/\.sysdesign\.yaml$/i, '')
      .replace(/\.sysdesign\.json$/i, '')
      .replace(/\.(yaml|yml|json)$/i, '') || 'architecture'
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: unknown }).name === 'AbortError';
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

export function triggerDataUrlDownload(dataUrl: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function openFileViaInputFallback(): Promise<OpenedDesignFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.sysdesign.yaml,.yaml,.yml,.json,text/yaml,application/json';
    input.style.display = 'none';

    let settled = false;
    const finish = (result: OpenedDesignFile | null) => {
      if (settled) {
        return;
      }
      settled = true;
      input.remove();
      resolve(result);
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      void file
        .text()
        .then((content) => {
          finish({
            content,
            fileName: file.name,
            format: detectFileFormat(file.name),
            fileHandle: null,
          });
        })
        .catch(() => {
          finish(null);
        });
    });

    input.addEventListener('cancel', () => {
      finish(null);
    });

    document.body.appendChild(input);
    input.click();
  });
}

export async function openDesignFile(): Promise<OpenedDesignFile | null> {
  const fsaWindow = window as WindowWithFileSystemAccess;

  if (typeof fsaWindow.showOpenFilePicker === 'function') {
    try {
      const handles = await fsaWindow.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'SysDesign Architecture Files',
            accept: {
              'text/yaml': ['.sysdesign.yaml', '.yaml', '.yml'],
              'application/json': ['.json'],
            },
          },
        ],
      });
      const handle = handles[0];
      if (!handle) {
        return null;
      }
      const file = await handle.getFile();
      const content = await file.text();
      const format = detectFileFormat(file.name);
      return {
        content,
        fileName: file.name,
        format,
        // Keep handle only for YAML files so Ctrl+S never overwrites a .json file with YAML.
        fileHandle: format === 'yaml' ? handle : null,
      };
    } catch (error) {
      if (isAbortError(error)) {
        return null;
      }
      throw error;
    }
  }

  return openFileViaInputFallback();
}

export async function saveDesignFile(
  options: SaveDesignFileOptions,
): Promise<SaveDesignFileResult> {
  const suggestedName = ensureYamlFileName(options.fileName);
  const fsaWindow = window as WindowWithFileSystemAccess;

  // Direct in-place save when a Chromium FileSystemFileHandle is already open.
  if (options.fileHandle && !options.forceSaveAs) {
    const writable = await options.fileHandle.createWritable();
    await writable.write(options.yaml);
    await writable.close();
    return {
      saved: true,
      fileName: options.fileHandle.name || suggestedName,
      fileHandle: options.fileHandle,
      mode: 'fsa',
    };
  }

  if (typeof fsaWindow.showSaveFilePicker === 'function') {
    try {
      const handle = await fsaWindow.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'SysDesign YAML',
            accept: {
              'text/yaml': ['.sysdesign.yaml', '.yaml', '.yml'],
            },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(options.yaml);
      await writable.close();
      return {
        saved: true,
        fileName: handle.name || suggestedName,
        fileHandle: handle,
        mode: 'fsa',
      };
    } catch (error) {
      if (isAbortError(error)) {
        return {
          saved: false,
          cancelled: true,
          fileName: suggestedName,
          fileHandle: options.fileHandle ?? null,
          mode: 'fsa',
        };
      }
      throw error;
    }
  }

  // Firefox/Safari fallback: clean Blob download.
  const blob = new Blob([options.yaml], { type: 'text/yaml;charset=utf-8' });
  triggerBlobDownload(blob, suggestedName);
  return {
    saved: true,
    fileName: suggestedName,
    fileHandle: null,
    mode: 'download',
  };
}

export function downloadJsonFile(doc: SysDesignDocument, fileName: string): string {
  const jsonText = serializeDocumentToJson(doc, true);
  const targetName = `${toBaseFileStem(fileName)}.sysdesign.json`;
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, targetName);
  return targetName;
}
