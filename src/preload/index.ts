import { contextBridge, ipcRenderer } from 'electron'

// Expose window controls (separate from main API to keep it clean)
contextBridge.exposeInMainWorld('electronWindow', {
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized')
})
import { IPC } from '../shared/ipc'
import type { IpcAPI } from '../shared/ipc'
import type { RuntimeState, LogLine } from '../shared/types'

const api: IpcAPI = {
  // ── Profiles ──────────────────────────────────────────────────────────────
  listProfiles: () => ipcRenderer.invoke(IPC.PROFILE_LIST),
  getProfile: (id) => ipcRenderer.invoke(IPC.PROFILE_GET, id),
  createProfile: (data) => ipcRenderer.invoke(IPC.PROFILE_CREATE, data),
  updateProfile: (id, data) => ipcRenderer.invoke(IPC.PROFILE_UPDATE, id, data),
  deleteProfile: (id) => ipcRenderer.invoke(IPC.PROFILE_DELETE, id),
  duplicateProfile: (id) => ipcRenderer.invoke(IPC.PROFILE_DUPLICATE, id),

  // ── Settings ──────────────────────────────────────────────────────────────
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (s) => ipcRenderer.invoke(IPC.SETTINGS_SET, s),

  // ── Docker ────────────────────────────────────────────────────────────────
  getDockerStatus: () => ipcRenderer.invoke(IPC.DOCKER_STATUS),
  getEngineAvailability: () => ipcRenderer.invoke(IPC.ENGINE_AVAILABILITY),

  // ── Engine lifecycle ──────────────────────────────────────────────────────
  launchEngine: (profileId) => ipcRenderer.invoke(IPC.ENGINE_LAUNCH, profileId),
  stopEngine: (profileId) => ipcRenderer.invoke(IPC.ENGINE_STOP, profileId),
  restartEngine: (profileId) => ipcRenderer.invoke(IPC.ENGINE_RESTART, profileId),
  unloadEngine: (profileId) => ipcRenderer.invoke(IPC.ENGINE_UNLOAD, profileId),
  getEngineStatus: () => ipcRenderer.invoke(IPC.ENGINE_STATUS),
  getCommandPreview: (profileId) => ipcRenderer.invoke(IPC.ENGINE_COMMAND_PREVIEW, profileId),

  // ── Logs ──────────────────────────────────────────────────────────────────
  getLogs: (profileId) => ipcRenderer.invoke(IPC.LOGS_GET, profileId),
  clearLogs: (profileId) => ipcRenderer.invoke(IPC.LOGS_CLEAR, profileId),
  saveLogs: (profileId) => ipcRenderer.invoke(IPC.LOGS_SAVE, profileId),

  // ── Metrics ───────────────────────────────────────────────────────────────
  getMetrics: () => ipcRenderer.invoke(IPC.METRICS_GET),

  // ── Hugging Face ──────────────────────────────────────────────────────────
  searchHF: (params) => ipcRenderer.invoke(IPC.HF_SEARCH, params),
  getHFModelDetail: (modelId, token) => ipcRenderer.invoke(IPC.HF_MODEL_DETAIL, modelId, token),

  // ── Recommendation ────────────────────────────────────────────────────────
  recommendEngine: (modelId, userGoal) => ipcRenderer.invoke(IPC.RECOMMEND_ENGINE, modelId, userGoal),

  // ── Test client ───────────────────────────────────────────────────────────
  testChat: (messages, options) => ipcRenderer.invoke(IPC.TEST_CHAT, messages, options),
  testRaw: (endpoint, body) => ipcRenderer.invoke(IPC.TEST_RAW, endpoint, body),
  testModels: () => ipcRenderer.invoke(IPC.TEST_MODELS),
  testHealth: () => ipcRenderer.invoke(IPC.TEST_HEALTH),

  // ── OpenCode ──────────────────────────────────────────────────────────────
  exportOpenCode: (profileId) => ipcRenderer.invoke(IPC.OPENCODE_EXPORT, profileId),
  writeOpenCodeConfig: (profileId, configPath) =>
    ipcRenderer.invoke(IPC.OPENCODE_WRITE_CONFIG, profileId, configPath),

  // ── Shell ─────────────────────────────────────────────────────────────────
  openLogsDir: () => ipcRenderer.invoke(IPC.SHELL_OPEN_LOGS),
  openDataDir: () => ipcRenderer.invoke(IPC.SHELL_OPEN_DATA),
  copyToClipboard: (text) => ipcRenderer.invoke(IPC.SHELL_COPY, text),

  // ── Push events ───────────────────────────────────────────────────────────
  onRuntimeStateChanged: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, state: RuntimeState) => cb(state)
    ipcRenderer.on(IPC.RUNTIME_STATE_CHANGED, handler)
    return () => ipcRenderer.removeListener(IPC.RUNTIME_STATE_CHANGED, handler)
  },
  onLogLine: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, line: LogLine) => cb(line)
    ipcRenderer.on(IPC.RUNTIME_LOG_LINE, handler)
    return () => ipcRenderer.removeListener(IPC.RUNTIME_LOG_LINE, handler)
  }
}

contextBridge.exposeInMainWorld('api', api)

// Type augmentation for renderer
declare global {
  interface Window {
    api: IpcAPI
  }
}
