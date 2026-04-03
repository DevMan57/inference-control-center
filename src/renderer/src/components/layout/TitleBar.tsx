import React, { useState, useEffect } from 'react'
import { Minus, Square, X, Cpu } from 'lucide-react'
import { useRuntimeStore } from '../../store/runtime'

// electronWindow type is declared in types/global.d.ts

export function TitleBar() {
  const dockerStatus = useRuntimeStore((s) => s.dockerStatus)
  const runtimeState = useRuntimeStore((s) => s.state)
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    window.api.getSettings() // warm up
    const checkMax = async () => {
      // Electron window:is-maximized is available via ipcRenderer
    }
    checkMax()
  }, [])

  const statusColor =
    runtimeState.status === 'running'
      ? 'status-dot-green'
      : runtimeState.status === 'starting' || runtimeState.status === 'stopping'
      ? 'status-dot-gold status-dot-pulse'
      : runtimeState.status === 'error'
      ? 'status-dot-red'
      : 'status-dot-grey'

  return (
    <div
      className="flex items-center h-10 px-4 gap-3 select-none flex-shrink-0"
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        WebkitAppRegion: 'drag' as React.CSSProperties['WebkitAppRegion']
      }}
    >
      {/* App identity */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <Cpu size={14} color="var(--accent-green)" strokeWidth={1.5} />
        <span
          className="text-display text-sm font-bold uppercase tracking-widest"
          style={{ color: 'var(--accent-green-bright)', letterSpacing: '0.14em' }}
        >
          ICC
        </span>
        <span
          className="text-display text-xs tracking-wider"
          style={{ color: 'var(--text-label)', fontSize: '10px', letterSpacing: '0.1em' }}
        >
          INFERENCE CONTROL CENTER
        </span>
      </div>

      {/* Drag region fills gap */}
      <div className="flex-1" />

      {/* Status indicators */}
      <div
        className="flex items-center gap-4 text-xs"
        style={{ WebkitAppRegion: 'no-drag' as React.CSSProperties['WebkitAppRegion'] }}
      >
        {/* Docker status */}
        <div className="flex items-center gap-1.5">
          <span className={`status-dot ${dockerStatus?.available ? 'status-dot-green' : 'status-dot-grey'}`} />
          <span className="text-display text-2xs tracking-wider" style={{ color: 'var(--text-label)' }}>
            DOCKER
          </span>
        </div>

        {/* Engine status */}
        <div className="flex items-center gap-1.5">
          <span className={`status-dot ${statusColor}`} />
          <span className="text-display text-2xs tracking-wider" style={{ color: 'var(--text-label)' }}>
            {runtimeState.status === 'running'
              ? runtimeState.engineId?.toUpperCase() ?? 'ENGINE'
              : runtimeState.status.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Window controls */}
      <div
        className="flex items-center gap-1 ml-3"
        style={{ WebkitAppRegion: 'no-drag' as React.CSSProperties['WebkitAppRegion'] }}
      >
        <button
          onClick={() => window.electronWindow?.minimize()}
          className="w-7 h-7 flex items-center justify-center rounded transition-colors hover:bg-white/10"
          style={{ color: 'var(--text-label)' }}
          title="Minimize"
        >
          <Minus size={12} />
        </button>
        <button
          onClick={() => window.electronWindow?.maximize()}
          className="w-7 h-7 flex items-center justify-center rounded transition-colors hover:bg-white/10"
          style={{ color: 'var(--text-label)' }}
          title="Maximize"
        >
          <Square size={10} />
        </button>
        <button
          onClick={() => window.electronWindow?.close()}
          className="w-7 h-7 flex items-center justify-center rounded transition-colors hover:bg-red-900/40 hover:text-red-400"
          style={{ color: 'var(--text-label)' }}
          title="Close"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  )
}
