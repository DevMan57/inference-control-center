import React, { useEffect, useState } from 'react'
import { TitleBar } from './components/layout/TitleBar'
import { Sidebar } from './components/layout/Sidebar'
import { ProfileEditor } from './components/profiles/ProfileEditor'
import { ProfileListPanel } from './components/profiles/ProfileList'
import { HFSearch } from './components/hf/HFSearch'
import { LaunchControls } from './components/engine/LaunchControls'
import { RuntimeStatus } from './components/runtime/RuntimeStatus'
import { LogsPanel } from './components/runtime/LogsPanel'
import { TestClient } from './components/test/TestClient'
import { OpenCodePanel } from './components/opencode/OpenCodePanel'
import { useProfileStore } from './store/profiles'
import { useRuntimeStore } from './store/runtime'
import { useUIStore } from './store/ui'
import { useRuntimeEvents } from './hooks/useIPC'
import type { AppSettings } from '../../shared/types'

const RIGHT_TABS = [
  { id: 'status', label: 'STATUS' },
  { id: 'logs', label: 'LOGS' },
  { id: 'test', label: 'TEST' },
  { id: 'opencode', label: 'OPENCODE' }
] as const

export default function App() {
  const loadProfiles = useProfileStore((s) => s.load)
  const loadDockerStatus = useRuntimeStore((s) => s.loadDockerStatus)
  const loadEngineAvailability = useRuntimeStore((s) => s.loadEngineAvailability)
  const { sidebarSection, rightTab, setRightTab, notif, clearNotif, isSettingsOpen, setSettingsOpen } = useUIStore()

  // Subscribe to runtime push events
  useRuntimeEvents()

  useEffect(() => {
    loadProfiles()
    loadDockerStatus()
    loadEngineAvailability()

    // Recheck docker status periodically
    const interval = setInterval(() => {
      loadDockerStatus()
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  const mainContent = () => {
    if (sidebarSection === 'hf-search') {
      return <HFSearch />
    }
    if (sidebarSection === 'profiles') {
      return (
        <div className="flex h-full">
          <div
            className="h-full overflow-hidden flex-shrink-0"
            style={{ width: 300, borderRight: '1px solid var(--border-subtle)' }}
          >
            <ProfileListPanel />
          </div>
          <div className="flex-1 h-full overflow-hidden">
            <ProfileEditor />
          </div>
        </div>
      )
    }
    if (sidebarSection === 'engines') {
      return <EnginesOverview />
    }
    return null
  }

  return (
    <div
      className="flex flex-col w-full h-full overflow-hidden hex-bg"
      style={{ background: 'var(--bg-base)' }}
    >
      {/* Custom titlebar */}
      <TitleBar />

      {/* Main 3-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar: navigation */}
        <Sidebar />

        {/* Center panel: profiles / hf search / engines */}
        <div
          className="flex-1 flex flex-col overflow-hidden"
          style={{ background: 'var(--bg-base)' }}
        >
          {mainContent()}
        </div>

        {/* Right panel: operations */}
        <div
          className="flex flex-col overflow-hidden flex-shrink-0"
          style={{
            width: 380,
            background: 'var(--bg-surface)',
            borderLeft: '1px solid var(--border-subtle)'
          }}
        >
          {/* Launch controls */}
          <LaunchControls />

          {/* Right tab nav */}
          <div className="tab-nav px-4 flex-shrink-0">
            {RIGHT_TABS.map((t) => (
              <button
                key={t.id}
                className={`tab-item ${rightTab === t.id ? 'active' : ''}`}
                onClick={() => setRightTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Right panel content */}
          <div className="flex-1 overflow-auto">
            {rightTab === 'status' && <RuntimeStatus />}
            {rightTab === 'logs' && <LogsPanel />}
            {rightTab === 'test' && <TestClient />}
            {rightTab === 'opencode' && <OpenCodePanel />}
          </div>
        </div>
      </div>

      {/* Notification toast */}
      {notif && (
        <div
          className="fixed bottom-4 right-4 px-4 py-3 rounded fade-in flex items-center gap-2 cursor-pointer"
          style={{
            background: 'var(--bg-raised)',
            border: `1px solid ${
              notif.type === 'success'
                ? 'var(--border-green)'
                : notif.type === 'error'
                ? 'var(--border-red)'
                : 'var(--border-default)'
            }`,
            boxShadow:
              notif.type === 'success'
                ? 'var(--glow-green)'
                : notif.type === 'error'
                ? 'var(--glow-red)'
                : 'var(--glow-base)',
            maxWidth: 360,
            zIndex: 9999
          }}
          onClick={clearNotif}
        >
          <span
            className="status-dot"
            style={{
              background:
                notif.type === 'success'
                  ? 'var(--accent-green)'
                  : notif.type === 'error'
                  ? 'var(--accent-red)'
                  : 'var(--accent-teal)'
            }}
          />
          <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {notif.msg}
          </span>
        </div>
      )}

      {/* Settings overlay */}
      {isSettingsOpen && (
        <SettingsOverlay onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}

function EnginesOverview() {
  const availability = useRuntimeStore((s) => s.engineAvailability)
  const dockerStatus = useRuntimeStore((s) => s.dockerStatus)
  const loadDockerStatus = useRuntimeStore((s) => s.loadDockerStatus)
  const loadEngineAvailability = useRuntimeStore((s) => s.loadEngineAvailability)

  return (
    <div className="p-6 overflow-y-auto h-full">
      <h2 className="text-display font-bold uppercase tracking-wider mb-6" style={{ color: 'var(--text-primary)', fontSize: '15px' }}>
        Engine Status
      </h2>

      {/* Docker status */}
      <div className="card p-4 mb-4">
        <div className="flex items-center gap-3 mb-3">
          <span
            className="status-dot"
            style={{
              background: dockerStatus?.available ? 'var(--accent-green)' : 'var(--text-muted)',
              boxShadow: dockerStatus?.available ? 'var(--glow-green)' : 'none'
            }}
          />
          <p className="text-display font-bold" style={{ color: dockerStatus?.available ? 'var(--accent-green)' : 'var(--text-secondary)', fontSize: '14px' }}>
            Docker {dockerStatus?.available ? 'Available' : 'Not Available'}
          </p>
          <button className="btn btn-ghost btn-xs ml-auto" onClick={() => { loadDockerStatus(); loadEngineAvailability() }}>
            Refresh
          </button>
        </div>
        {dockerStatus?.version && (
          <p className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>Version: {dockerStatus.version}</p>
        )}
        <div className="flex items-center gap-2 mt-2">
          <span
            className="status-dot"
            style={{
              background: dockerStatus?.nvidiaRuntime ? 'var(--accent-green)' : 'var(--text-muted)',
              boxShadow: dockerStatus?.nvidiaRuntime ? 'var(--glow-green)' : 'none'
            }}
          />
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            NVIDIA Runtime: {dockerStatus?.nvidiaRuntime ? 'Available' : 'Not detected'}
          </span>
        </div>
        {dockerStatus?.error && (
          <p className="text-xs mt-2" style={{ color: 'var(--accent-red-muted)' }}>
            {dockerStatus.error}
          </p>
        )}
      </div>

      {/* Per-engine availability */}
      <div className="grid grid-cols-1 gap-3">
        {availability.map((av) => {
          const engineColors: Record<string, string> = {
            tensorrt: '#76B900',
            vllm: 'var(--accent-teal)',
            sglang: 'var(--accent-gold)'
          }
          const color = engineColors[av.engine] ?? 'var(--text-secondary)'
          return (
            <div key={av.engine} className="card p-4">
              <div className="flex items-center gap-3 mb-2">
                <span
                  className="status-dot"
                  style={{
                    background: av.available ? color : 'var(--text-muted)',
                    boxShadow: av.available ? `0 0 8px ${color}88` : 'none'
                  }}
                />
                <span className="text-display font-bold" style={{ color, fontSize: '14px' }}>
                  {av.engine === 'tensorrt' ? 'TensorRT-LLM' : av.engine === 'vllm' ? 'vLLM' : 'SGLang'}
                </span>
                <span className="tag text-display ml-auto">
                  {av.method.toUpperCase()}
                </span>
              </div>
              {av.version && (
                <p className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Version: {av.version}
                </p>
              )}
              {av.notes && (
                <p className="text-xs" style={{ color: 'var(--text-label)' }}>{av.notes}</p>
              )}
              {!av.available && !dockerStatus?.available && (
                <p className="text-xs mt-2" style={{ color: 'var(--accent-gold)' }}>
                  Install Docker Desktop with NVIDIA Container Toolkit to enable this engine.
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SettingsOverlay({ onClose }: { onClose(): void }) {
  const [settings, setSettingsLocal] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const notify = useUIStore((s) => s.notify)

  useEffect(() => {
    window.api.getSettings().then((s) => {
      setSettingsLocal(s)
      setLoading(false)
    })
  }, [])

  async function save() {
    if (!settings) return
    try {
      await window.api.setSettings(settings)
      notify('Settings saved', 'success')
      onClose()
    } catch (e) {
      notify(`Save failed: ${e}`, 'error')
    }
  }

  function patch<K extends keyof AppSettings>(k: K, v: AppSettings[K]) {
    setSettingsLocal((s) => s ? { ...s, [k]: v } : s)
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.7)', zIndex: 9998 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className="card p-7 flex flex-col gap-5"
        style={{ width: 560, maxHeight: '85vh', overflow: 'auto' }}
      >
        <h2 className="text-display text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
          Settings
        </h2>

        {loading || !settings ? (
          <p className="section-label">Loading...</p>
        ) : (
          <>
            <SettingsRow label="HF Token" hint="For accessing gated/private models">
              <input
                className="input input-mono"
                type="password"
                value={settings.hfToken}
                onChange={(e) => patch('hfToken', e.target.value)}
                placeholder="hf_..."
              />
            </SettingsRow>

            <SettingsRow label="Default Port">
              <input
                className="input"
                type="number"
                value={settings.defaultPort}
                onChange={(e) => patch('defaultPort', parseInt(e.target.value) || 8000)}
              />
            </SettingsRow>

            <SettingsRow label="OpenCode Config Path" hint="Default path for OpenCode config export">
              <input
                className="input input-mono"
                value={settings.openCodeConfigPath}
                onChange={(e) => patch('openCodeConfigPath', e.target.value)}
                placeholder="C:\Users\you\.config\opencode\config.json"
              />
            </SettingsRow>

            <SettingsRow label="Model Cache Dir">
              <input
                className="input input-mono"
                value={settings.modelCacheDir}
                onChange={(e) => patch('modelCacheDir', e.target.value)}
                placeholder="C:\models"
              />
            </SettingsRow>

            <SettingsRow label="Auto-detect Engines">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoDetectEngines}
                  onChange={(e) => patch('autoDetectEngines', e.target.checked)}
                  className="w-4 h-4"
                />
                <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Enabled</span>
              </label>
            </SettingsRow>

            <div className="flex gap-2 justify-end pt-2">
              <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" onClick={save}>Save Settings</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function SettingsRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="section-label block mb-1">{label}</label>
      {hint && <p className="text-xs mb-1.5" style={{ color: 'var(--text-muted)' }}>{hint}</p>}
      {children}
    </div>
  )
}
