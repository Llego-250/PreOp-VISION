import { create } from 'zustand';

/** Workspace-local UI state (not domain state): active body-system module and open drawers. */
interface ExplorerUi {
  activeSystemId: string | null;
  drawer: 'info' | 'tree' | 'layers' | 'sections' | null;
  setActiveSystem: (id: string | null) => void;
  openDrawer: (drawer: ExplorerUi['drawer']) => void;
}

export const useExplorerUi = create<ExplorerUi>()((set) => ({
  activeSystemId: null,
  drawer: null,
  setActiveSystem: (activeSystemId) => set({ activeSystemId }),
  openDrawer: (drawer) => set({ drawer }),
}));
