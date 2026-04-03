import React, { useState, useRef } from 'react'
import { Search, ExternalLink, Download, Heart, Lock, AlertTriangle, Wand2 } from 'lucide-react'
import type { HFModelSummary, HFModelDetail } from '../../../../shared/types'
import { useUIStore } from '../../store/ui'
import { useProfileStore } from '../../store/profiles'
import { defaultProfile } from '../../../../shared/ipc'

export function HFSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<HFModelSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inspectId, setInspectId] = useState<string | null>(null)
  const [detail, setDetail] = useState<HFModelDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [recommendation, setRecommendation] = useState<import('../../../../shared/types').EngineRecommendation | null>(null)
  const [recLoading, setRecLoading] = useState(false)
  const notify = useUIStore((s) => s.notify)
  const createProfile = useProfileStore((s) => s.create)

  async function search() {
    if (!query.trim()) return
    setLoading(true)
    setError(null)
    try {
      const res = await window.api.searchHF({ query: query.trim(), limit: 20, sort: 'downloads' })
      setResults(res)
    } catch (e) {
      setError(String(e))
    }
    setLoading(false)
  }

  async function inspect(modelId: string) {
    setInspectId(modelId)
    setDetail(null)
    setRecommendation(null)
    setDetailLoading(true)
    try {
      const d = await window.api.getHFModelDetail(modelId)
      setDetail(d)
    } catch (e) {
      notify(`Failed to load model detail: ${e}`, 'error')
    }
    setDetailLoading(false)
  }

  async function getRecommendation(modelId: string) {
    setRecLoading(true)
    try {
      const rec = await window.api.recommendEngine(modelId)
      setRecommendation(rec)
    } catch (e) {
      notify(`Recommendation failed: ${e}`, 'error')
    }
    setRecLoading(false)
  }

  async function createFromModel(modelId: string) {
    try {
      await createProfile(
        defaultProfile({
          name: modelId.split('/').pop() ?? modelId,
          hfModelId: modelId,
          sourceType: 'huggingface',
          tags: detail?.tags?.slice(0, 5) ?? [],
          description: `Created from HF model: ${modelId}`
        })
      )
      notify('Profile created from HF model', 'success')
    } catch (e) {
      notify(`Failed: ${e}`, 'error')
    }
  }

  return (
    <div className="flex h-full">
      {/* Search column */}
      <div
        className="flex flex-col h-full overflow-hidden"
        style={{ width: inspectId ? '45%' : '100%', borderRight: inspectId ? '1px solid var(--border-subtle)' : 'none' }}
      >
        <div className="p-5 flex-shrink-0">
          <p className="section-label mb-3" style={{ color: 'var(--accent-teal)' }}>Hugging Face Model Search</p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-label)' }} />
              <input
                className="input pl-9"
                placeholder="Search models... e.g. llama 8b instruct"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && search()}
              />
            </div>
            <button className="btn btn-primary" onClick={search} disabled={loading}>
              {loading ? '...' : 'Search'}
            </button>
          </div>
          {error && (
            <p className="text-xs mt-2" style={{ color: 'var(--accent-red-muted)' }}>
              {error}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {results.length === 0 && !loading && (
            <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
              Search for models above
            </p>
          )}

          {results.map((m) => (
            <ModelSummaryCard
              key={m.id}
              model={m}
              selected={inspectId === m.id}
              onInspect={() => inspect(m.id)}
              onCreate={() => createFromModel(m.id)}
            />
          ))}
        </div>
      </div>

      {/* Detail panel */}
      {inspectId && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {detailLoading && (
            <div className="flex items-center justify-center h-full">
              <p className="section-label" style={{ color: 'var(--text-label)' }}>Loading model detail...</p>
            </div>
          )}
          {!detailLoading && detail && (
            <ModelDetailPanel
              detail={detail}
              recommendation={recommendation}
              recLoading={recLoading}
              onRecommend={() => getRecommendation(detail.id)}
              onCreate={() => createFromModel(detail.id)}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ModelSummaryCard({
  model,
  selected,
  onInspect,
  onCreate
}: {
  model: HFModelSummary
  selected: boolean
  onInspect(): void
  onCreate(): void
}) {
  return (
    <div
      className={`card mb-2 p-3 cursor-pointer transition-all ${selected ? 'border-l-2' : ''}`}
      style={{
        borderLeftColor: selected ? 'var(--accent-teal)' : undefined,
        background: selected ? 'rgba(15,158,158,0.04)' : undefined
      }}
      onClick={onInspect}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-display text-xs font-bold truncate"
              style={{ color: selected ? 'var(--accent-teal)' : 'var(--text-primary)' }}
            >
              {model.id}
            </span>
            {model.gated && (
              <Lock size={10} style={{ color: 'var(--accent-gold)', flexShrink: 0 }} />
            )}
            {model.private && (
              <span className="tag" style={{ fontSize: '11px' }}>PRIVATE</span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs mb-1.5" style={{ color: 'var(--text-label)' }}>
            {model.downloads !== undefined && (
              <span className="flex items-center gap-1">
                <Download size={10} />
                {model.downloads.toLocaleString()}
              </span>
            )}
            {model.likes !== undefined && (
              <span className="flex items-center gap-1">
                <Heart size={10} />
                {model.likes.toLocaleString()}
              </span>
            )}
            {model.pipeline_tag && (
              <span className="tag tag-teal" style={{ fontSize: '11px' }}>{model.pipeline_tag}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {model.tags.slice(0, 4).map((t) => (
              <span key={t} className="tag" style={{ fontSize: '11px' }}>{t}</span>
            ))}
          </div>
        </div>
        <button
          className="btn btn-ghost btn-xs flex-shrink-0"
          onClick={(e) => { e.stopPropagation(); onCreate() }}
        >
          + Profile
        </button>
      </div>
    </div>
  )
}

function ModelDetailPanel({
  detail,
  recommendation,
  recLoading,
  onRecommend,
  onCreate
}: {
  detail: HFModelDetail
  recommendation: import('../../../../shared/types').EngineRecommendation | null
  recLoading: boolean
  onRecommend(): void
  onCreate(): void
}) {
  const engineColors: Record<string, string> = {
    tensorrt: '#76B900',
    vllm: 'var(--accent-teal)',
    sglang: 'var(--accent-gold)'
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div
        className="flex items-start justify-between px-5 pt-5 pb-3 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex-1 min-w-0 mr-3">
          <h3
            className="text-display text-sm font-bold break-all mb-1"
            style={{ color: 'var(--accent-teal)' }}
          >
            {detail.id}
          </h3>
          <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-label)' }}>
            {detail.downloads !== undefined && (
              <span>{detail.downloads.toLocaleString()} downloads</span>
            )}
            {detail.pipeline_tag && (
              <span className="tag tag-teal">{detail.pipeline_tag}</span>
            )}
            {detail.gated && (
              <span className="tag tag-gold">GATED</span>
            )}
          </div>
        </div>
        <button className="btn btn-primary btn-sm flex-shrink-0" onClick={onCreate}>
          + Create Profile
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {/* Architecture info */}
        {detail.config && (
          <div className="card p-4 mb-4">
            <p className="section-label mb-3">Architecture</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {detail.config.architectures && (
                <KeyVal label="Architecture" value={detail.config.architectures.join(', ')} />
              )}
              {detail.config.model_type && (
                <KeyVal label="Model Type" value={detail.config.model_type} />
              )}
              {detail.config.hidden_size && (
                <KeyVal label="Hidden Size" value={String(detail.config.hidden_size)} />
              )}
              {detail.config.num_hidden_layers && (
                <KeyVal label="Layers" value={String(detail.config.num_hidden_layers)} />
              )}
              {detail.config.max_position_embeddings && (
                <KeyVal label="Max Positions" value={detail.config.max_position_embeddings.toLocaleString()} />
              )}
              {detail.config.torch_dtype && (
                <KeyVal label="Torch DType" value={detail.config.torch_dtype} />
              )}
            </div>
          </div>
        )}

        {/* Files */}
        {detail.siblings.length > 0 && (
          <div className="card p-4 mb-4">
            <p className="section-label mb-3">Repo Files ({detail.siblings.length})</p>
            <div
              className="overflow-auto"
              style={{ maxHeight: 160, fontFamily: 'var(--font-mono)', fontSize: '13px' }}
            >
              {detail.siblings.slice(0, 30).map((f) => (
                <div
                  key={f.rfilename}
                  className="py-0.5 px-2 hover:bg-white/5 rounded"
                  style={{ color: f.rfilename.endsWith('.safetensors') || f.rfilename.endsWith('.bin') ? 'var(--accent-teal)' : 'var(--text-secondary)' }}
                >
                  {f.rfilename}
                  {f.size && (
                    <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
                      {(f.size / 1e9).toFixed(2)}GB
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Engine recommendation */}
        <div className="card p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <p className="section-label">Engine Recommendation</p>
            <button
              className="btn btn-gold btn-xs"
              onClick={onRecommend}
              disabled={recLoading}
            >
              <Wand2 size={10} />
              {recLoading ? 'Analyzing...' : 'Analyze'}
            </button>
          </div>

          {recommendation ? (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span
                  className="tag text-display font-bold"
                  style={{
                    color: engineColors[recommendation.primary.engine],
                    borderColor: engineColors[recommendation.primary.engine] + '55',
                    background: engineColors[recommendation.primary.engine] + '11',
                    fontSize: '11px'
                  }}
                >
                  {recommendation.primary.engine.toUpperCase()}
                </span>
                <span className={`text-xs conf-${recommendation.primary.confidence}`}>
                  {recommendation.primary.confidence.toUpperCase()} confidence
                </span>
                <span className="text-xs" style={{ color: 'var(--text-label)' }}>
                  score: {recommendation.primary.score}/100
                </span>
              </div>

              <p className="text-xs mb-3" style={{ color: 'var(--text-secondary)' }}>
                {recommendation.summary}
              </p>

              {recommendation.primary.reasons.length > 0 && (
                <div className="mb-2">
                  <p className="section-label mb-1.5" style={{ color: 'var(--accent-green)' }}>Reasons</p>
                  {recommendation.primary.reasons.map((r, i) => (
                    <p key={i} className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                      ✓ {r}
                    </p>
                  ))}
                </div>
              )}

              {recommendation.primary.blockers.length > 0 && (
                <div className="mb-2">
                  <p className="section-label mb-1.5" style={{ color: 'var(--accent-red-muted)' }}>Blockers</p>
                  {recommendation.primary.blockers.map((b, i) => (
                    <p key={i} className="text-xs mb-1" style={{ color: 'var(--accent-red-muted)' }}>
                      ✗ {b}
                    </p>
                  ))}
                </div>
              )}

              {recommendation.primary.unknowns.length > 0 && (
                <div className="mb-2">
                  <p className="section-label mb-1.5" style={{ color: 'var(--accent-gold)' }}>Unknowns</p>
                  {recommendation.primary.unknowns.map((u, i) => (
                    <p key={i} className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                      ? {u}
                    </p>
                  ))}
                </div>
              )}

              <p className="text-xs mt-3" style={{ color: 'var(--text-label)' }}>
                Hardware: {recommendation.hardwareContext}
              </p>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Click Analyze to get engine recommendation for this model.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function KeyVal({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="section-label mb-0.5">{label}</p>
      <p className="text-mono text-xs" style={{ color: 'var(--text-primary)' }}>{value}</p>
    </div>
  )
}
