import React, { useState } from 'react'
import { Plus, Copy, Trash2, Star, Search, Play } from 'lucide-react'
import { useProfileStore } from '../../store/profiles'
import { useUIStore } from '../../store/ui'
import { useRuntimeStore } from '../../store/runtime'
import { defaultProfile } from '../../../../shared/ipc'

export function ProfileListPanel() {
  const profiles = useProfileStore((s) => s.profiles)
  const selectedId = useProfileStore((s) => s.selectedId)
  const select = useProfileStore((s) => s.select)
  const create = useProfileStore((s) => s.create)
  const remove = useProfileStore((s) => s.remove)
  const duplicate = useProfileStore((s) => s.duplicate)
  const update = useProfileStore((s) => s.update)
  const notify = useUIStore((s) => s.notify)

  const [filter, setFilter] = useState('')

  const filtered = profiles.filter(
    (p) =>
      filter === '' ||
      p.name.toLowerCase().includes(filter.toLowerCase()) ||
      p.hfModelId.toLowerCase().includes(filter.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(filter.toLowerCase()))
  )

  const launch = useRuntimeStore((s) => s.launch)
  const runtimeState = useRuntimeStore((s) => s.state)
  const launching = useRuntimeStore((s) => s.launching)
  const setRightTab = useUIStore((s) => s.setRightTab)

  async function quickLaunch(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    select(id)
    const result = await launch(id)
    setRightTab('logs')
    if (!result.ok) notify(`Launch failed: ${result.error}`, 'error')
    else notify('Engine launching…', 'info')
  }

  const handleNew = async () => {
    try {
      await create(defaultProfile({ name: 'New Profile' }))
      notify('Profile created', 'success')
    } catch (e) {
      notify(`Failed to create: ${e}`, 'error')
    }
  }

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Delete this profile?')) return
    await remove(id)
    notify('Deleted', 'info')
  }

  const handleDuplicate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    await duplicate(id)
    notify('Duplicated', 'success')
  }

  const toggleFavorite = async (id: string, current: boolean, e: React.MouseEvent) => {
    e.stopPropagation()
    await update(id, { isFavorite: !current })
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-5 pb-3">
        <h2 className="text-display font-bold uppercase tracking-wider flex-1" style={{ color: 'var(--text-primary)', fontSize: '14px' }}>
          Profiles
        </h2>
        <button className="btn btn-primary btn-sm" onClick={handleNew}>
          <Plus size={12} /> New
        </button>
      </div>

      {/* Search */}
      <div className="px-5 pb-3">
        <div className="relative">
          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-label)' }} />
          <input
            className="input pl-8 text-sm"
            placeholder="Filter profiles..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-5 pb-4">
        {filtered.length === 0 && (
          <div className="text-center py-10" style={{ color: 'var(--text-label)' }}>
            <p className="section-label mb-1">
              {filter ? 'No matches' : 'No profiles yet'}
            </p>
            {!filter && (
              <p className="text-xs mt-2" style={{ color: 'var(--text-secondary)' }}>
                Click <strong>New</strong> or search Hugging Face to create a profile.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {filtered.map((p) => {
            const engineLabel: Record<string, string> = { tensorrt: 'TRT-LLM', vllm: 'vLLM', sglang: 'SGLang' }
            const engineColor: Record<string, string> = {
              tensorrt: '#76B900',
              vllm: 'var(--accent-teal)',
              sglang: 'var(--accent-gold)'
            }
            const isRunning = runtimeState.profileId === p.id && runtimeState.status === 'running'
            const isBusy = runtimeState.profileId === p.id && (launching || runtimeState.status === 'starting')
            return (
              <div
                key={p.id}
                className={`card p-4 cursor-pointer transition-all ${selectedId === p.id ? 'border-green' : ''}`}
                style={{
                  borderColor: isRunning ? 'var(--border-green)' : selectedId === p.id ? 'var(--accent-green-dim)' : undefined,
                  background: isRunning ? 'rgba(0,184,118,0.05)' : selectedId === p.id ? 'rgba(0,184,118,0.04)' : undefined,
                  boxShadow: selectedId === p.id ? '0 0 0 1px rgba(0,184,118,0.15)' : undefined
                }}
                onClick={() => select(p.id)}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {isRunning && <span className="status-dot status-dot-green status-dot-pulse flex-shrink-0" />}
                      <span className="font-medium truncate" style={{ color: 'var(--text-primary)', fontSize: '14px' }}>
                        {p.name}
                      </span>
                      {p.isDefault && (
                        <span className="tag tag-green">DEFAULT</span>
                      )}
                    </div>
                    {p.hfModelId && (
                      <p
                        className="text-mono truncate mb-2"
                        style={{ color: 'var(--text-secondary)', fontSize: '12px' }}
                      >
                        {p.hfModelId}
                      </p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="tag"
                        style={{
                          color: engineColor[p.targetEngine],
                          borderColor: engineColor[p.targetEngine] + '55',
                          background: engineColor[p.targetEngine] + '11'
                        }}
                      >
                        {engineLabel[p.targetEngine] ?? p.targetEngine}
                      </span>
                      <span className="tag" style={{ color: 'var(--text-label)' }}>:{p.port}</span>
                      {p.tags.slice(0, 2).map((t) => (
                        <span key={t} className="tag">{t}</span>
                      ))}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {!isRunning && (
                      <button
                        className="btn btn-icon btn-primary"
                        onClick={(e) => quickLaunch(p.id, e)}
                        disabled={isBusy || launching}
                        title="Launch"
                        style={{ padding: '6px 8px' }}
                      >
                        <Play size={12} />
                      </button>
                    )}
                    {isRunning && (
                      <span className="tag tag-green" style={{ fontSize: '11px' }}>LIVE</span>
                    )}
                    <button
                      className="btn btn-icon btn-ghost"
                      onClick={(e) => toggleFavorite(p.id, p.isFavorite, e)}
                      title={p.isFavorite ? 'Unfavorite' : 'Favorite'}
                    >
                      {p.isFavorite
                        ? <Star size={12} style={{ color: 'var(--accent-gold)' }} fill="var(--accent-gold)" />
                        : <Star size={12} style={{ color: 'var(--text-muted)' }} />}
                    </button>
                    <button
                      className="btn btn-icon btn-ghost"
                      onClick={(e) => handleDuplicate(p.id, e)}
                      title="Duplicate"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      className="btn btn-icon"
                      onClick={(e) => handleDelete(p.id, e)}
                      title="Delete"
                      style={{ color: 'var(--accent-red-muted)', borderColor: 'transparent' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
