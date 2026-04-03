import { app } from 'electron'
import { join } from 'path'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs'
import { randomUUID } from 'crypto'
import type { Profile, AppSettings } from '../../shared/types'
import { defaultProfile } from '../../shared/ipc'

// Pure-JSON persistence — no native module required.
// Data stored in %APPDATA%\Inference Control Center\data.json

const DEFAULT_SETTINGS: AppSettings = {
  hfToken: '',
  openCodeConfigPath: '',
  defaultPort: 8000,
  dockerSocketPath: '\\\\.\\pipe\\docker_engine',
  modelCacheDir: '',
  logsDir: '',
  autoDetectEngines: true,
  theme: 'dark'
}

interface Store {
  profiles: Record<string, Profile>
  settings: Partial<AppSettings>
  hfCache: Record<string, { data: unknown; fetchedAt: string }>
}

function emptyStore(): Store {
  return { profiles: {}, settings: {}, hfCache: {} }
}

export class DatabaseService {
  private static _instance: DatabaseService
  private dataDir!: string
  private storePath!: string
  private store!: Store

  static getInstance(): DatabaseService {
    if (!DatabaseService._instance) {
      DatabaseService._instance = new DatabaseService()
    }
    return DatabaseService._instance
  }

  get dataDirectory(): string {
    return this.dataDir
  }

  initialize(): void {
    this.dataDir = app.getPath('userData')
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true })
    }
    this.storePath = join(this.dataDir, 'data.json')
    this.load()
  }

  private load(): void {
    try {
      if (existsSync(this.storePath)) {
        const raw = readFileSync(this.storePath, 'utf-8')
        this.store = { ...emptyStore(), ...JSON.parse(raw) }
      } else {
        this.store = emptyStore()
      }
    } catch {
      this.store = emptyStore()
    }
  }

  private save(): void {
    try {
      writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), 'utf-8')
    } catch (e) {
      console.error('[DB] Save failed:', e)
    }
  }

  // ── Profiles ───────────────────────────────────────────────────────────────

  listProfiles(): Profile[] {
    return Object.values(this.store.profiles).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )
  }

  getProfile(id: string): Profile | null {
    return this.store.profiles[id] ?? null
  }

  createProfile(data: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>): Profile {
    const now = new Date().toISOString()
    const profile: Profile = {
      ...defaultProfile(),
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now
    }
    this.store.profiles[profile.id] = profile
    this.save()
    return profile
  }

  updateProfile(id: string, patch: Partial<Profile>): Profile {
    const existing = this.store.profiles[id]
    if (!existing) throw new Error(`Profile not found: ${id}`)
    const now = new Date().toISOString()
    const updated: Profile = { ...existing, ...patch, id, updatedAt: now }
    this.store.profiles[id] = updated
    this.save()
    return updated
  }

  deleteProfile(id: string): void {
    delete this.store.profiles[id]
    this.save()
  }

  duplicateProfile(id: string): Profile {
    const source = this.store.profiles[id]
    if (!source) throw new Error(`Profile not found: ${id}`)
    return this.createProfile({
      ...source,
      name: `${source.name} (copy)`,
      isDefault: false
    })
  }

  // ── Settings ──────────────────────────────────────────────────────────────

  getSettings(): AppSettings {
    return { ...DEFAULT_SETTINGS, ...this.store.settings }
  }

  setSettings(patch: Partial<AppSettings>): AppSettings {
    this.store.settings = { ...this.store.settings, ...patch }
    this.save()
    return this.getSettings()
  }

  // ── HF Cache ──────────────────────────────────────────────────────────────

  getHFCache(modelId: string): unknown | null {
    const entry = this.store.hfCache[modelId]
    if (!entry) return null
    const age = Date.now() - new Date(entry.fetchedAt).getTime()
    if (age > 6 * 60 * 60 * 1000) return null  // 6h expiry
    return entry.data
  }

  setHFCache(modelId: string, data: unknown): void {
    this.store.hfCache[modelId] = { data, fetchedAt: new Date().toISOString() }
    this.save()
  }
}
