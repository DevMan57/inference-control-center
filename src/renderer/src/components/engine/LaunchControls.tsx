import React, { useState } from 'react'
import { Play, Square, RotateCcw, Terminal, Copy } from 'lucide-react'
import { useRuntimeStore } from '../../store/runtime'
import { useProfileStore } from '../../store/profiles'
import { useUIStore } from '../../store/ui'

export function LaunchControls() {
  const runtimeState = useRuntimeStore((s) => s.state)
  const launching = useRuntimeStore((s) => s.launching)
  const stopping = useRuntimeStore((s) => s.stopping)
  const launch = useRuntimeStore((s) => s.launch)
  const stop = useRuntimeStore((s) => s.stop)
  const restart = useRuntimeStore((s) => s.restart)
  const selectedProfile = useProfileStore((s) => s.selected())
  const notify = useUIStore((s) => s.notify)
  const { cmdPreviewOpen, setCmdPreviewOpen, setRightTab } = useUIStore()
  const [cmdPreview, setCmdPreview] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  const isRunning = runtimeState.status === 'running'
  const isBusy = launching || stopping || runtimeState.status === 'starting' || runtimeState.status === 'stopping'

  async function handleLaunch() {
    if (!selectedProfile) {
      notify('Select a profile first', 'error')
      return
    }
    const result = await launch(selectedProfile.id)
    if (!result.ok) {
      notify(`Launch failed: ${result.error}`, 'error')
      setRightTab('logs')
    } else {
      notify('Engine launching...', 'info')
      setRightTab('logs')
    }
  }

  async function handleStop() {
    if (!selectedProfile && !runtimeState.profileId) {
      notify('Nothing running', 'error')
      return
    }
    const id = runtimeState.profileId ?? selectedProfile!.id
    const result = await stop(id)
    if (!result.ok) {
      notify(`Stop failed: ${result.error}`, 'error')
    }
  }

  async function handleRestart() {
    if (!runtimeState.profileId && !selectedProfile) {
      notify('Nothing to restart', 'error')
      return
    }
    const id = runtimeState.profileId ?? selectedProfile!.id
    const result = await restart(id)
    if (!result.ok) {
      notify(`Restart failed: ${result.error}`, 'error')
    }
  }

  async function showCmdPreview() {
    if (!selectedProfile) return
    setLoadingPreview(true)
    try {
      const preview = await window.api.getCommandPreview(selectedProfile.id)
      setCmdPreview(preview.command)
      setCmdPreviewOpen(true)
    } catch (e) {
      notify(`Preview failed: ${e}`, 'error')
    }
    setLoadingPreview(false)
  }

  const engineLabel: Record<string, string> = { tensorrt: 'TRT-LLM', vllm: 'vLLM', sglang: 'SGLang' }
  const engineColor: Record<string, string> = {
    tensorrt: '#76B900',
    vllm: 'var(--accent-teal)',
    sglang: 'var(--accent-gold)'
  }

  return (
    <div
      className="flex flex-col gap-4 p-5"
      style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}
    >
      {/* Target info */}
      {selectedProfile && (
        <div className="flex items-center gap-3 mb-1">
          <div className="flex-1 min-w-0">
            <p className="text-display font-bold truncate" style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
              {selectedProfile.name}
            </p>
            <p className="text-mono truncate" style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
              {selectedProfile.hfModelId || selectedProfile.localModelPath || 'No model set'}
            </p>
          </div>
          <span
            className="tag text-display"
            style={{
              color: engineColor[selectedProfile.targetEngine],
              borderColor: engineColor[selectedProfile.targetEngine] + '55',
              background: engineColor[selectedProfile.targetEngine] + '11'
            }}
          >
            {engineLabel[selectedProfile.targetEngine] ?? selectedProfile.targetEngine}
          </span>
          <span className="tag text-display">:{selectedProfile.port}</span>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        {!isRunning ? (
          <button
            className="btn btn-primary flex-1"
            onClick={handleLaunch}
            disabled={isBusy || !selectedProfile}
          >
            <Play size={12} />
            {launching ? 'Launching...' : 'Launch'}
          </button>
        ) : (
          <>
            <button
              className="btn btn-danger flex-1"
              onClick={handleStop}
              disabled={isBusy}
            >
              <Square size={12} />
              {stopping ? 'Stopping...' : 'Stop'}
            </button>
            <button
              className="btn btn-ghost"
              onClick={handleRestart}
              disabled={isBusy}
              title="Restart"
            >
              <RotateCcw size={12} />
            </button>
          </>
        )}

        <button
          className="btn btn-ghost btn-sm"
          onClick={showCmdPreview}
          disabled={loadingPreview || !selectedProfile}
          title="Preview launch command"
        >
          <Terminal size={12} /> CMD
        </button>
      </div>

      {/* Command preview panel */}
      {cmdPreviewOpen && cmdPreview && (
        <div className="relative">
          <div
            className="flex items-center justify-between mb-1"
          >
            <p className="section-label">Launch Command</p>
            <div className="flex gap-1">
              <button
                className="btn btn-ghost btn-xs"
                onClick={() => { window.api.copyToClipboard(cmdPreview); notify('Copied', 'success') }}
              >
                <Copy size={10} /> Copy
              </button>
              <button
                className="btn btn-ghost btn-xs"
                onClick={() => setCmdPreviewOpen(false)}
              >
                ✕
              </button>
            </div>
          </div>
          <div
            className="code-block"
            style={{ fontSize: '11px', maxHeight: 120, wordBreak: 'break-all' }}
          >
            {cmdPreview}
          </div>
        </div>
      )}
    </div>
  )
}
