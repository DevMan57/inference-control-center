import React, { useEffect, useRef, useState } from 'react'
import { Trash2, Save, Copy, ArrowDown } from 'lucide-react'
import { useRuntimeStore } from '../../store/runtime'
import { useUIStore } from '../../store/ui'
import type { LogLine } from '../../../../shared/types'

export function LogsPanel() {
  const logs = useRuntimeStore((s) => s.logs)
  const clearLogs = useRuntimeStore((s) => s.clearLogs)
  const notify = useUIStore((s) => s.notify)
  const bottomRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const [filter, setFilter] = useState<LogLine['level'] | 'all'>('all')

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logs, autoScroll])

  const filtered = filter === 'all' ? logs : logs.filter((l) => l.level === filter)

  async function saveLogs() {
    try {
      const path = await window.api.saveLogs()
      notify(`Saved to ${path}`, 'success')
    } catch (e) {
      notify(`Save failed: ${e}`, 'error')
    }
  }

  function copyLogs() {
    const text = filtered
      .map((l) => `[${new Date(l.ts).toISOString()}] [${l.level}] ${l.msg}`)
      .join('\n')
    window.api.copyToClipboard(text)
    notify('Logs copied', 'success')
  }

  function levelColor(level: LogLine['level']): string {
    switch (level) {
      case 'error': return 'var(--accent-red-muted)'
      case 'warn':  return 'var(--accent-gold)'
      case 'stderr': return '#E8813A'
      case 'stdout': return 'var(--text-secondary)'
      case 'info': return 'var(--accent-teal)'
      default: return 'var(--text-muted)'
    }
  }

  function levelBg(level: LogLine['level']): string {
    switch (level) {
      case 'error': return 'rgba(204,34,0,0.08)'
      case 'warn':  return 'rgba(212,172,13,0.06)'
      default: return 'transparent'
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div
        className="flex items-center gap-2 px-3 py-2 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <select
          className="input text-display"
          style={{ width: 90, padding: '4px 8px', fontSize: '12px' }}
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
        >
          <option value="all">ALL</option>
          <option value="stdout">STDOUT</option>
          <option value="stderr">STDERR</option>
          <option value="error">ERROR</option>
          <option value="info">INFO</option>
        </select>

        <span className="section-label ml-1">{filtered.length} lines</span>

        <div className="flex-1" />

        <button
          className={`btn btn-ghost btn-xs ${autoScroll ? 'btn-primary' : ''}`}
          onClick={() => setAutoScroll(!autoScroll)}
          title="Auto-scroll"
        >
          <ArrowDown size={10} />
        </button>
        <button className="btn btn-ghost btn-xs" onClick={copyLogs} title="Copy logs">
          <Copy size={10} />
        </button>
        <button className="btn btn-ghost btn-xs" onClick={saveLogs} title="Save logs">
          <Save size={10} />
        </button>
        <button
          className="btn btn-ghost btn-xs"
          onClick={clearLogs}
          title="Clear logs"
          style={{ color: 'var(--accent-red-muted)' }}
        >
          <Trash2 size={10} />
        </button>
      </div>

      {/* Log output */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-3 py-2"
        style={{ fontFamily: 'var(--font-mono)', fontSize: '13px' }}
        onScroll={() => {
          const el = containerRef.current
          if (!el) return
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30
          setAutoScroll(atBottom)
        }}
      >
        {filtered.length === 0 ? (
          <p className="text-center py-6 section-label">No logs yet</p>
        ) : (
          filtered.map((line, i) => (
            <div
              key={i}
              className="flex gap-2 py-0.5 px-1 rounded mb-px"
              style={{ background: levelBg(line.level) }}
            >
              <span style={{ color: 'var(--text-muted)', flexShrink: 0, fontSize: '12px' }}>
                {new Date(line.ts).toLocaleTimeString()}
              </span>
              <span
                style={{ color: levelColor(line.level), flexShrink: 0, fontSize: '12px', letterSpacing: '0.05em' }}
              >
                {line.level.toUpperCase().padEnd(6)}
              </span>
              <span style={{ color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                {line.msg}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
