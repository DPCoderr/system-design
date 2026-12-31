import { create } from 'zustand';
import { loadUiPreferences, saveUiPreferences } from '../io/autosave';

export type WorkspaceMode = 'design' | 'simulate';
export type SidebarTab = 'components' | 'code';
export type ActiveModal = 'templates' | 'share' | null;

const MIN_SIDEBAR_WIDTH = 280;
const MAX_SIDEBAR_WIDTH = 420;
const DEFAULT_SIDEBAR_WIDTH = 300;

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
}

const initialPrefs = loadUiPreferences();

export const useUiStore = create<UiState>((set, get) => ({
  mode: 'design',
  sidebarTab: 'components',
  sidebarOpen: true,
  sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
  minimapVisible: true,
  beginnerGuideEnabled: initialPrefs.beginnerGuideEnabled,
  paletteTooltipsEnabled: initialPrefs.paletteTooltipsEnabled,
  activeModal: null,
  viewportBannerDismissed: false,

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
}));
