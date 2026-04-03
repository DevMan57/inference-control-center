import { create } from 'zustand'
import type { Profile } from '../../../shared/types'

interface ProfileStore {
  profiles: Profile[]
  selectedId: string | null
  loading: boolean
  error: string | null

  load(): Promise<void>
  select(id: string | null): void
  selected(): Profile | null
  create(data: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>): Promise<Profile>
  update(id: string, patch: Partial<Profile>): Promise<void>
  remove(id: string): Promise<void>
  duplicate(id: string): Promise<void>
}

export const useProfileStore = create<ProfileStore>((set, get) => ({
  profiles: [],
  selectedId: null,
  loading: false,
  error: null,

  selected(): Profile | null {
    const { profiles, selectedId } = get()
    return profiles.find((p) => p.id === selectedId) ?? null
  },

  async load() {
    set({ loading: true, error: null })
    try {
      const profiles = await window.api.listProfiles()
      set({ profiles, loading: false })
      // Auto-select first if none selected
      if (!get().selectedId && profiles.length > 0) {
        set({ selectedId: profiles[0].id })
      }
    } catch (e) {
      set({ error: String(e), loading: false })
    }
  },

  select(id) {
    set({ selectedId: id })
  },

  async create(data) {
    const profile = await window.api.createProfile(data)
    set((s) => ({ profiles: [profile, ...s.profiles], selectedId: profile.id }))
    return profile
  },

  async update(id, patch) {
    const updated = await window.api.updateProfile(id, patch)
    set((s) => ({
      profiles: s.profiles.map((p) => (p.id === id ? updated : p))
    }))
  },

  async remove(id) {
    await window.api.deleteProfile(id)
    set((s) => {
      const profiles = s.profiles.filter((p) => p.id !== id)
      const selectedId = s.selectedId === id ? (profiles[0]?.id ?? null) : s.selectedId
      return { profiles, selectedId }
    })
  },

  async duplicate(id) {
    const copy = await window.api.duplicateProfile(id)
    set((s) => ({ profiles: [copy, ...s.profiles], selectedId: copy.id }))
  }
}))
