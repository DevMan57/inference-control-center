import { create } from 'zustand'
import type { RuntimeState, LogLine, DockerStatus, EngineAvailability, ServerMetrics } from '../../../shared/types'

interface RuntimeStore {
  state: RuntimeState
  logs: LogLine[]
  dockerStatus: DockerStatus | null
  engineAvailability: EngineAvailability[]
  metrics: ServerMetrics | null
  launching: boolean
  stopping: boolean

  loadDockerStatus(): Promise<void>
  loadEngineAvailability(): Promise<void>
  loadMetrics(): Promise<void>
  launch(profileId: string): Promise<{ ok: boolean; error?: string }>
  stop(profileId: string): Promise<{ ok: boolean; error?: string }>
  restart(profileId: string): Promise<{ ok: boolean; error?: string }>
  appendLog(line: LogLine): void
  clearLogs(): void
  setState(s: RuntimeState): void
}

const initialRuntime: RuntimeState = {
  profileId: null,
  engineId: null,
  status: 'stopped',
  port: null,
  endpointUrl: null,
  modelId: null,
  pid: null,
  containerId: null,
  startedAt: null,
  lastError: null,
  uptime: null
}

export const useRuntimeStore = create<RuntimeStore>((set, get) => ({
  state: initialRuntime,
  logs: [],
  dockerStatus: null,
  engineAvailability: [],
  metrics: null,
  launching: false,
  stopping: false,

  setState(s) {
    set({ state: s })
  },

  appendLog(line) {
    set((st) => ({ logs: [...st.logs.slice(-4999), line] }))
  },

  clearLogs() {
    set({ logs: [] })
    window.api.clearLogs()
  },

  async loadDockerStatus() {
    try {
      const dockerStatus = await window.api.getDockerStatus()
      set({ dockerStatus })
    } catch {
      // not critical
    }
  },

  async loadEngineAvailability() {
    try {
      const engineAvailability = await window.api.getEngineAvailability()
      set({ engineAvailability })
    } catch {
      // not critical
    }
  },

  async loadMetrics() {
    try {
      const metrics = await window.api.getMetrics()
      set({ metrics })
    } catch {
      // not critical
    }
  },

  async launch(profileId) {
    set({ launching: true })
    try {
      const result = await window.api.launchEngine(profileId)
      if (!result.ok) {
        set({ launching: false })
        return result
      }
      // State will update via event listener
      set({ launching: false })
      return result
    } catch (e) {
      set({ launching: false })
      return { ok: false, error: String(e) }
    }
  },

  async stop(profileId) {
    set({ stopping: true })
    try {
      const result = await window.api.stopEngine(profileId)
      set({ stopping: false })
      return result
    } catch (e) {
      set({ stopping: false })
      return { ok: false, error: String(e) }
    }
  },

  async restart(profileId) {
    set({ launching: true })
    try {
      const result = await window.api.restartEngine(profileId)
      set({ launching: false })
      return result
    } catch (e) {
      set({ launching: false })
      return { ok: false, error: String(e) }
    }
  }
}))
