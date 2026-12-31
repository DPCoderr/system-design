import { create } from 'zustand';
import { loadUiPreferences, saveUiPreferences } from '../io/autosave';

export type WorkspaceMode = 'design' | 'simulate';
export type SidebarTab = 'components' | 'code';
export type ActiveModal = 'templates' | 'share' | null;
export type ToastTone = 'info' | 'success' | 'error';

export interface UiToast {
  id: number;
  message: string;
  tone: ToastTone;
}

export const DESKTOP_BREAKPOINT_PX = 1024;
const MIN_SIDEBAR_WIDTH = 280;
const MAX_SIDEBAR_WIDTH = 420;
const DEFAULT_SIDEBAR_WIDTH = 300;

function getInitialSidebarOpen(): boolean {
  if (typeof window === 'undefined' || window.innerWidth <= 0) {
    return true;
  }
  return window.innerWidth >= DESKTOP_BREAKPOINT_PX;
}

export interface UiState {
  mode: WorkspaceMode;
  sidebarTab: SidebarTab;
  sidebarOpen: boolean;
  sidebarWidth: number;
  minimapVisible: boolean;
  beginnerGuideEnabled: boolean;
  paletteTooltipsEnabled: boolean;
  activeModal: ActiveModal;
  viewportBannerDismissed: boolean;
  fitViewNonce: number;
  toast: UiToast | null;

  setMode: (mode: WorkspaceMode) => void;
  toggleMode: () => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  setMinimapVisible: (visible: boolean) => void;
  toggleMinimap: () => void;
  setBeginnerGuideEnabled: (enabled: boolean) => void;
  setPaletteTooltipsEnabled: (enabled: boolean) => void;
  setActiveModal: (modal: ActiveModal) => void;
  dismissViewportBanner: () => void;
  requestFitView: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
  clearToast: () => void;
}

const initialPrefs = loadUiPreferences();
let toastCounter = 0;

export const useUiStore = create<UiState>((set, get) => ({
  mode: 'design',
  sidebarTab: 'components',
  sidebarOpen: getInitialSidebarOpen(),
  sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
  minimapVisible: true,
  beginnerGuideEnabled: initialPrefs.beginnerGuideEnabled,
  paletteTooltipsEnabled: initialPrefs.paletteTooltipsEnabled,
  activeModal: null,
  viewportBannerDismissed: false,
  fitViewNonce: 0,
  toast: null,

  setMode: (mode) => set({ mode }),
  toggleMode: () => set((state) => ({ mode: state.mode === 'design' ? 'simulate' : 'design' })),
  setSidebarTab: (sidebarTab) => set({ sidebarTab, sidebarOpen: true }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarWidth: (width) =>
    set({
      sidebarWidth: Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(width))),
    }),
  setMinimapVisible: (minimapVisible) => set({ minimapVisible }),
  toggleMinimap: () => set((state) => ({ minimapVisible: !state.minimapVisible })),
  setBeginnerGuideEnabled: (beginnerGuideEnabled) => {
    set({ beginnerGuideEnabled });
    saveUiPreferences({
      beginnerGuideEnabled,
      paletteTooltipsEnabled: get().paletteTooltipsEnabled,
    });
  },
  setPaletteTooltipsEnabled: (paletteTooltipsEnabled) => {
    set({ paletteTooltipsEnabled });
    saveUiPreferences({
      beginnerGuideEnabled: get().beginnerGuideEnabled,
      paletteTooltipsEnabled,
    });
  },
  setActiveModal: (activeModal) => set({ activeModal }),
  dismissViewportBanner: () => set({ viewportBannerDismissed: true }),
  requestFitView: () => set((state) => ({ fitViewNonce: state.fitViewNonce + 1 })),
  showToast: (message, tone = 'info') => {
    toastCounter += 1;
    set({ toast: { id: toastCounter, message, tone } });
  },
  clearToast: () => set({ toast: null }),
}));
