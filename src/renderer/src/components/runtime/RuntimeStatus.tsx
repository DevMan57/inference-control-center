import React, { useEffect } from 'react'
import { RefreshCw, ExternalLink } from 'lucide-react'
import { useRuntimeStore } from '../../store/runtime'
import { useMetricsPoll } from '../../hooks/useIPC'

export function RuntimeStatus() {
  const state = useRuntimeStore((s) => s.state)
  const metrics = useRuntimeStore((s) => s.metrics)
  const loadMetrics = useRuntimeStore((s) => s.loadMetrics)

  useMetricsPoll(6000)

  const statusColor =
    state.status === 'running'
      ? 'var(--accent-green)'
      : state.status === 'starting' || state.status === 'stopping'
      ? 'var(--accent-gold)'
      : state.status === 'error'
      ? 'var(--accent-red)'
      : 'var(--text-muted)'

  const statusGlow =
    state.status === 'running'
      ? 'var(--glow-green)'
      : state.status === 'error'
      ? 'var(--glow-red)'
      : 'none'

  const engineLabels: Record<string, string> = {
    tensorrt: 'TensorRT-LLM',
    vllm: 'vLLM',
    sglang: 'SGLang'
  }

  function formatUptime(seconds: number | null): string {
    if (seconds === null) return '—'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    if (h > 0) return `${h}h ${m}m`
    if (m > 0) return `${m}m ${s}s`
    return `${s}s`
  }

  return (
    <div className="p-5 flex flex-col gap-5">
      {/* Status header */}
      <div className="flex items-center gap-3">
        <div
          className={`status-dot ${state.status === 'starting' || state.status === 'stopping' ? 'status-dot-pulse' : ''}`}
          style={{ background: statusColor, boxShadow: statusGlow !== 'none' ? statusGlow : undefined }}
        />
        <span
          className="text-display font-bold uppercase tracking-wider"
          style={{ color: statusColor, fontSize: '13px' }}
        >
          {state.status}
        </span>
        <button
          className="btn btn-ghost btn-xs ml-auto"
          onClick={loadMetrics}
          title="Refresh metrics"
        >
          <RefreshCw size={12} />
        </button>
      </div>

      {/* Info rows */}
      <div className="flex flex-col gap-2">
        <StatusRow label="Engine" value={state.engineId ? engineLabels[state.engineId] ?? state.engineId : '—'} />
        <StatusRow label="Port" value={state.port ? String(state.port) : '—'} mono />
        <StatusRow
          label="Endpoint"
          value={state.endpointUrl ?? '—'}
          mono
          action={state.endpointUrl ? (
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => window.api.copyToClipboard(state.endpointUrl!)}
              title="Copy endpoint URL"
            >
              Copy
            </button>
          ) : undefined}
        />
        <StatusRow label="PID" value={state.pid ? String(state.pid) : '—'} mono />
        <StatusRow label="Uptime" value={formatUptime(state.uptime)} />
        <StatusRow
          label="Health"
          value={metrics ? (metrics.healthy ? '● HEALTHY' : '✗ UNHEALTHY') : '—'}
          style={{ color: metrics ? (metrics.healthy ? 'var(--accent-green)' : 'var(--accent-red)') : 'var(--text-muted)' }}
        />
      </div>

      {/* Loaded models */}
      {metrics?.modelsLoaded && metrics.modelsLoaded.length > 0 && (
        <div>
          <p className="section-label mb-2">Loaded Models</p>
          {metrics.modelsLoaded.map((m) => (
            <div
              key={m}
              className="text-mono py-1.5 px-3 mb-1 rounded"
              style={{
                background: 'var(--bg-raised)',
                color: 'var(--text-code)',
                fontSize: '13px'
              }}
            >
              {m}
            </div>
          ))}
        </div>
      )}

      {/* GPU metrics if available */}
      {metrics && (metrics.gpuMemoryUsedMB !== undefined) && (
        <div>
          <p className="section-label mb-2">GPU</p>
          <div className="grid grid-cols-2 gap-2">
            {metrics.gpuMemoryUsedMB !== undefined && metrics.gpuMemoryTotalMB !== undefined && (
              <div className="metric-card">
                <p className="metric-label">VRAM Used</p>
                <p className="metric-value" style={{ fontSize: '18px' }}>
                  {(metrics.gpuMemoryUsedMB / 1024).toFixed(1)}
                  <span className="text-xs ml-1" style={{ color: 'var(--text-label)' }}>
                    / {(metrics.gpuMemoryTotalMB / 1024).toFixed(0)}GB
                  </span>
                </p>
              </div>
            )}
            {metrics.tokensPerSecond !== undefined && (
              <div className="metric-card">
                <p className="metric-label">Tok/s</p>
                <p className="metric-value" style={{ fontSize: '18px', color: 'var(--accent-green)' }}>
                  {metrics.tokensPerSecond.toFixed(1)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {state.lastError && (
        <div
          className="card p-3"
          style={{ borderColor: 'var(--border-red)', background: 'rgba(204,34,0,0.04)' }}
        >
          <p className="section-label mb-1" style={{ color: 'var(--accent-red-muted)' }}>Last Error</p>
          <p className="text-xs font-mono" style={{ color: 'var(--accent-red-muted)' }}>{state.lastError}</p>
        </div>
      )}
    </div>
  )
}

function StatusRow({
  label,
  value,
  mono,
  action,
  style: extraStyle
}: {
  label: string
  value: string
  mono?: boolean
  action?: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="section-label w-24 flex-shrink-0 pt-0.5">{label}</span>
      <span
        className={`flex-1 ${mono ? 'text-mono' : ''}`}
        style={{ color: 'var(--text-secondary)', fontSize: mono ? '13px' : '14px', ...extraStyle }}
      >
        {value}
      </span>
      {action}
    </div>
  )
}
