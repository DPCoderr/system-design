const DRAFT_STORAGE_KEY = 'sysdesign:draft:v1';
const PREFS_STORAGE_KEY = 'sysdesign:prefs:v1';

export interface SavedDraft {
  yaml: string;
  fileName: string;
  savedAt: number;
}

export interface UiPreferences {
  beginnerGuideEnabled: boolean;
  paletteTooltipsEnabled: boolean;
}

const DEFAULT_PREFS: UiPreferences = {
  beginnerGuideEnabled: true,
  paletteTooltipsEnabled: true,
};

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveDraft(yaml: string, fileName: string): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    const payload: SavedDraft = {
      yaml,
      fileName,
      savedAt: Date.now(),
    };
    storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function loadDraft(): SavedDraft | null {
  const storage = getSafeStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'yaml' in parsed &&
      typeof (parsed as Record<string, unknown>)['yaml'] === 'string'
    ) {
      const record = parsed as Record<string, unknown>;
      return {
        yaml: record['yaml'] as string,
        fileName:
          typeof record['fileName'] === 'string' && record['fileName'].length > 0
            ? record['fileName']
            : 'untitled.sysdesign.yaml',
        savedAt: typeof record['savedAt'] === 'number' ? record['savedAt'] : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function loadUiPreferences(): UiPreferences {
  const storage = getSafeStorage();
  if (!storage) {
    return { ...DEFAULT_PREFS };
  }
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_PREFS };
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...DEFAULT_PREFS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      beginnerGuideEnabled:
        typeof record['beginnerGuideEnabled'] === 'boolean'
          ? record['beginnerGuideEnabled']
          : DEFAULT_PREFS.beginnerGuideEnabled,
      paletteTooltipsEnabled:
        typeof record['paletteTooltipsEnabled'] === 'boolean'
          ? record['paletteTooltipsEnabled']
          : DEFAULT_PREFS.paletteTooltipsEnabled,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveUiPreferences(prefs: UiPreferences): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors.
  }
}
