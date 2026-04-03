import { ipcMain, shell, clipboard, app } from 'electron'
import { join } from 'path'
import { writeFileSync, readFileSync, existsSync } from 'fs'
import type { BrowserWindow } from 'electron'
import { IPC } from '../../shared/ipc'
import { DatabaseService } from '../services/database'
import { HuggingFaceService } from '../services/huggingface'
import { DockerService } from '../services/docker'
import { ProcessManager } from '../services/process-manager'
import { VLLMEngine } from '../engines/vllm'
import { SGLangEngine } from '../engines/sglang'
import { TensorRTEngine } from '../engines/tensorrt'
import { recommendEngine as computeRecommendation } from '../engines/recommender'
import type { EngineId } from '../../shared/types'

const ENGINES = {
  vllm: new VLLMEngine(),
  sglang: new SGLangEngine(),
  tensorrt: new TensorRTEngine()
}

function getEngine(id: EngineId) {
  return ENGINES[id]
}

export function registerAllIPC(getWindow: () => BrowserWindow | null): void {
  const db = DatabaseService.getInstance()
  const hf = HuggingFaceService.getInstance()
  const docker = DockerService.getInstance()
  const pm = ProcessManager.getInstance()

  pm.setWindowGetter(getWindow)

  // ── Profiles ──────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.PROFILE_LIST, () => db.listProfiles())
  ipcMain.handle(IPC.PROFILE_GET, (_, id: string) => db.getProfile(id))
  ipcMain.handle(IPC.PROFILE_CREATE, (_, data) => db.createProfile(data))
  ipcMain.handle(IPC.PROFILE_UPDATE, (_, id: string, patch) => db.updateProfile(id, patch))
  ipcMain.handle(IPC.PROFILE_DELETE, (_, id: string) => db.deleteProfile(id))
  ipcMain.handle(IPC.PROFILE_DUPLICATE, (_, id: string) => db.duplicateProfile(id))

  // ── Settings ──────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.SETTINGS_GET, () => db.getSettings())
  ipcMain.handle(IPC.SETTINGS_SET, (_, patch) => db.setSettings(patch))

  // ── Docker ────────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.DOCKER_STATUS, () => docker.getStatus())
  ipcMain.handle(IPC.ENGINE_AVAILABILITY, () => docker.getEngineAvailability())

  // ── Engine lifecycle ──────────────────────────────────────────────────────
  ipcMain.handle(IPC.ENGINE_LAUNCH, async (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) return { ok: false, error: 'Profile not found' }
    const engine = getEngine(profile.targetEngine)
    return engine.launch(profile)
  })

  ipcMain.handle(IPC.ENGINE_STOP, async (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) return { ok: false, error: 'Profile not found' }
    const engine = getEngine(profile.targetEngine)
    return engine.stop(profile)
  })

  ipcMain.handle(IPC.ENGINE_RESTART, async (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) return { ok: false, error: 'Profile not found' }
    const engine = getEngine(profile.targetEngine)
    return engine.restart(profile)
  })

  ipcMain.handle(IPC.ENGINE_UNLOAD, async (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) return { ok: false, error: 'Profile not found' }
    const engine = getEngine(profile.targetEngine)
    return engine.stop(profile)
  })

  ipcMain.handle(IPC.ENGINE_STATUS, () => pm.getStatus())

  ipcMain.handle(IPC.ENGINE_COMMAND_PREVIEW, (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) return { command: '', env: {} }
    const engine = getEngine(profile.targetEngine)
    const preview = engine.buildCommand(profile)
    return { command: preview.display, env: preview.env }
  })

  // ── Logs ──────────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.LOGS_GET, (_, profileId?: string) => pm.getLogs(profileId))
  ipcMain.handle(IPC.LOGS_CLEAR, (_, profileId?: string) => pm.clearLogs(profileId))
  ipcMain.handle(IPC.LOGS_SAVE, async (_, profileId?: string) => {
    const logs = pm.getLogs(profileId)
    const logsDir = app.getPath('logs')
    const filename = `icc-logs-${Date.now()}.txt`
    const path = join(logsDir, filename)
    const content = logs.map((l) => `[${new Date(l.ts).toISOString()}] [${l.level}] ${l.msg}`).join('\n')
    writeFileSync(path, content, 'utf-8')
    return path
  })

  // ── Metrics ───────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.METRICS_GET, async () => {
    const status = pm.getStatus()
    if (!status.port || status.status !== 'running') {
      return { healthy: false }
    }
    const engine = status.engineId ? getEngine(status.engineId) : null
    if (!engine) return { healthy: false }

    const healthy = await engine.healthCheck(status.port)
    const models = await engine.listModels(status.port)

    return {
      healthy,
      modelsLoaded: models.map((m: unknown) => {
        const mo = m as Record<string, unknown>
        return String(mo.id ?? mo.name ?? 'unknown')
      })
    }
  })

  // ── Hugging Face ──────────────────────────────────────────────────────────
  ipcMain.handle(IPC.HF_SEARCH, (_, params) => hf.search(params))
  ipcMain.handle(IPC.HF_MODEL_DETAIL, (_, modelId: string, token?: string) =>
    hf.getModelDetail(modelId, token)
  )

  // ── Recommendation ────────────────────────────────────────────────────────
  ipcMain.handle(IPC.RECOMMEND_ENGINE, async (_, modelId: string, userGoal?: string) => {
    let detail = null
    try {
      detail = await hf.getModelDetail(modelId)
    } catch {
      // continue without detail — recommender handles null
    }
    return computeRecommendation(modelId, (userGoal as any) ?? 'default', detail ?? undefined)
  })

  // ── Test client ───────────────────────────────────────────────────────────
  ipcMain.handle(IPC.TEST_CHAT, async (_, messages, options = {}) => {
    const status = pm.getStatus()
    if (!status.port || status.status !== 'running') throw new Error('No engine running')

    const body = {
      model: status.modelId ?? 'default',
      messages,
      stream: false,
      ...options
    }
    const res = await fetch(`http://localhost:${status.port}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    })
    const data = await res.json() as Record<string, unknown>
    const choices = data.choices as Array<Record<string, unknown>>
    const msg = choices?.[0]?.message as Record<string, unknown>
    return String(msg?.content ?? JSON.stringify(data))
  })

  ipcMain.handle(IPC.TEST_RAW, async (_, endpoint: string, body) => {
    const status = pm.getStatus()
    if (!status.port || status.status !== 'running') throw new Error('No engine running')
    const url = endpoint.startsWith('http')
      ? endpoint
      : `http://localhost:${status.port}${endpoint}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    })
    return res.json()
  })

  ipcMain.handle(IPC.TEST_MODELS, async () => {
    const status = pm.getStatus()
    if (!status.port) throw new Error('No engine running')
    const engine = status.engineId ? getEngine(status.engineId) : null
    return engine?.listModels(status.port) ?? []
  })

  ipcMain.handle(IPC.TEST_HEALTH, async () => {
    const status = pm.getStatus()
    if (!status.port) return { healthy: false, detail: null }
    const engine = status.engineId ? getEngine(status.engineId) : null
    const healthy = (await engine?.healthCheck(status.port)) ?? false
    return { healthy, detail: { port: status.port, endpoint: status.endpointUrl } }
  })

  // ── OpenCode ──────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.OPENCODE_EXPORT, (_, profileId: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) throw new Error('Profile not found')
    const status = pm.getStatus()
    const url = status.endpointUrl ?? `http://localhost:${profile.port}`
    return {
      name: profile.name,
      type: 'openai',
      url: `${url}/v1`,
      model: profile.hfModelId || profile.localModelPath,
      apiKey: 'local'
    }
  })

  ipcMain.handle(IPC.OPENCODE_WRITE_CONFIG, async (_, profileId: string, configPath: string) => {
    const profile = db.getProfile(profileId)
    if (!profile) throw new Error('Profile not found')
    const status = pm.getStatus()
    const url = status.endpointUrl ?? `http://localhost:${profile.port}`

    const providerKey = profile.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    const modelRef = profile.hfModelId || profile.localModelPath

    // Read existing config and merge — don't overwrite other providers
    let existing: Record<string, unknown> = {}
    if (existsSync(configPath)) {
      try {
        existing = JSON.parse(readFileSync(configPath, 'utf-8'))
      } catch {
        // malformed existing config — start fresh
      }
    }

    const merged = {
      ...existing,
      providers: {
        ...((existing.providers as Record<string, unknown>) ?? {}),
        [providerKey]: {
          type: 'openai',
          url: `${url}/v1`,
          default: modelRef,
          models: [modelRef]
        }
      }
    }

    writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf-8')
    return { ok: true, path: configPath, providerKey }
  })

  // ── Shell ─────────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.SHELL_OPEN_LOGS, () => shell.openPath(app.getPath('logs')))
  ipcMain.handle(IPC.SHELL_OPEN_DATA, () => shell.openPath(app.getPath('userData')))
  ipcMain.handle(IPC.SHELL_COPY, (_, text: string) => clipboard.writeText(text))
}
