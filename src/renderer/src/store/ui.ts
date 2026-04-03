import { create } from 'zustand'

export type SidebarSection = 'profiles' | 'hf-search' | 'engines' | 'settings'
export type RightTab = 'status' | 'logs' | 'test' | 'opencode' | 'advisor'
export type MainTab = 'identity' | 'runtime' | 'inference' | 'tensorrt' | 'vllm' | 'sglang'

interface UIStore {
  sidebarSection: SidebarSection
  rightTab: RightTab
  mainTab: MainTab
  sidebarWidth: number
  rightPanelWidth: number
  isSettingsOpen: boolean
  cmdPreviewOpen: boolean
  hfSearchQuery: string
  hfSearchResults: import('../../../shared/types').HFModelSummary[]
  hfSearchLoading: boolean
  hfInspectId: string | null
  notif: { msg: string; type: 'success' | 'error' | 'info' } | null

  setSidebarSection(s: SidebarSection): void
  setRightTab(t: RightTab): void
  setMainTab(t: MainTab): void
  setSettingsOpen(v: boolean): void
  setCmdPreviewOpen(v: boolean): void
  setHFSearch(q: string, results: import('../../../shared/types').HFModelSummary[], loading: boolean): void
  setHFInspect(id: string | null): void
  notify(msg: string, type?: 'success' | 'error' | 'info'): void
  clearNotif(): void
}

export const useUIStore = create<UIStore>((set) => ({
  sidebarSection: 'profiles',
  rightTab: 'status',
  mainTab: 'identity',
  sidebarWidth: 224,
  rightPanelWidth: 340,
  isSettingsOpen: false,
  cmdPreviewOpen: false,
  hfSearchQuery: '',
  hfSearchResults: [],
  hfSearchLoading: false,
  hfInspectId: null,
  notif: null,

  setSidebarSection: (s) => set({ sidebarSection: s }),
  setRightTab: (t) => set({ rightTab: t }),
  setMainTab: (t) => set({ mainTab: t }),
  setSettingsOpen: (v) => set({ isSettingsOpen: v }),
  setCmdPreviewOpen: (v) => set({ cmdPreviewOpen: v }),
  setHFSearch: (q, results, loading) => set({ hfSearchQuery: q, hfSearchResults: results, hfSearchLoading: loading }),
  setHFInspect: (id) => set({ hfInspectId: id }),
  notify(msg, type = 'info') {
    set({ notif: { msg, type } })
    setTimeout(() => set({ notif: null }), 3500)
  },
  clearNotif: () => set({ notif: null })
}))
