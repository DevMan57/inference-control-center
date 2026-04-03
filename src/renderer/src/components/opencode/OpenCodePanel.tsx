import React, { useState, useEffect } from 'react'
import { Copy, FileOutput, Wand2, AlertTriangle, Check } from 'lucide-react'
import { useProfileStore } from '../../store/profiles'
import { useRuntimeStore } from '../../store/runtime'
import { useUIStore } from '../../store/ui'
import type { OpenCodeProviderConfig, EngineRecommendation } from '../../../../shared/types'

export function OpenCodePanel() {
  const [tab, setTab] = useState<'export' | 'advisor'>('export')
  return (
    <div className="flex flex-col h-full">
      <div className="tab-nav px-3 flex-shrink-0">
        <button className={`tab-item ${tab === 'export' ? 'active' : ''}`} onClick={() => setTab('export')}>
          Export
        </button>
        <button className={`tab-item ${tab === 'advisor' ? 'active' : ''}`} onClick={() => setTab('advisor')}>
          Advisor
        </button>
      </div>
      <div className="flex-1 overflow-auto">
        {tab === 'export' && <ExportTab />}
        {tab === 'advisor' && <AdvisorTab />}
      </div>
    </div>
  )
}

function ExportTab() {
  const profile = useProfileStore((s) => s.selected())
  const runtimeState = useRuntimeStore((s) => s.state)
  const notify = useUIStore((s) => s.notify)
  const [config, setConfig] = useState<OpenCodeProviderConfig | null>(null)
  const [configPath, setConfigPath] = useState('')
  const [writeResult, setWriteResult] = useState<{ path: string; providerKey: string } | null>(null)
  const [loading, setLoading] = useState(false)

  // Pre-fill path from settings on mount
  useEffect(() => {
    window.api.getSettings().then((s) => {
      if (s.openCodeConfigPath && !configPath) setConfigPath(s.openCodeConfigPath)
    }).catch(() => {})
  }, [])

  async function exportConfig() {
    if (!profile) return
    setLoading(true)
    try {
      const cfg = await window.api.exportOpenCode(profile.id)
      setConfig(cfg)
    } catch (e) {
      notify(`Export failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  async function writeConfig() {
    if (!profile || !configPath) return
    setLoading(true)
    try {
      const result = await window.api.writeOpenCodeConfig(profile.id, configPath)
      setWriteResult(result)
      notify(`Provider "${result.providerKey}" written to config`, 'success')
    } catch (e) {
      notify(`Write failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  const snippetJson = config ? JSON.stringify({
    providers: {
      [config.name.toLowerCase().replace(/\s+/g, '-')]: {
        type: config.type,
        url: config.url,
        default: config.model,
        models: [config.model]
      }
    }
  }, null, 2) : null

  return (
    <div className="p-4 flex flex-col gap-4">
      <div>
        <p className="section-label mb-2" style={{ color: 'var(--accent-teal)' }}>
          Export to OpenCode
        </p>
        <p className="text-xs mb-3" style={{ color: 'var(--text-secondary)' }}>
          Generate an OpenCode provider config snippet for the running endpoint.
          Paste it into your OpenCode config or write it directly to a file.
        </p>
      </div>

      {!profile ? (
        <p className="text-xs" style={{ color: 'var(--text-label)' }}>
          Select a profile first
        </p>
      ) : (
        <>
          {runtimeState.status !== 'running' && (
            <div
              className="card p-3"
              style={{ borderColor: 'var(--border-gold)', background: 'rgba(212,172,13,0.04)' }}
            >
              <div className="flex gap-2 items-start">
                <AlertTriangle size={13} style={{ color: 'var(--accent-gold)', flexShrink: 0 }} />
                <p className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                  Engine not running. Export will use configured port. Start the engine first for live endpoint.
                </p>
              </div>
            </div>
          )}

          <button
            className="btn btn-primary"
            onClick={exportConfig}
            disabled={loading}
          >
            <FileOutput size={12} />
            Generate Config Snippet
          </button>

          {snippetJson && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="section-label">Config Snippet</p>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => { window.api.copyToClipboard(snippetJson); notify('Copied', 'success') }}
                  >
                    <Copy size={10} /> Copy
                  </button>
                </div>
                <pre className="code-block" style={{ fontSize: '13px' }}>
                  {snippetJson}
                </pre>
              </div>

              <div>
                <p className="section-label mb-2">Write to Config File</p>
                <div className="flex gap-2 mb-2">
                  <input
                    className="input input-mono flex-1"
                    value={configPath}
                    onChange={(e) => setConfigPath(e.target.value)}
                    placeholder="C:\Users\you\.config\opencode\config.json"
                  />
                  <button
                    className="btn btn-gold"
                    onClick={writeConfig}
                    disabled={loading || !configPath}
                  >
                    Write
                  </button>
                </div>
                {writeResult && (
                  <div className="card p-3" style={{ borderColor: 'var(--border-green)', background: 'rgba(0,184,118,0.04)' }}>
                    <div className="flex items-center gap-2 mb-1">
                      <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      <span className="section-label" style={{ color: 'var(--accent-green)' }}>Written</span>
                    </div>
                    <p className="text-mono text-xs" style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                      Provider: <strong style={{ color: 'var(--accent-teal)' }}>{writeResult.providerKey}</strong>
                    </p>
                    <p className="text-mono" style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: 2 }}>
                      {writeResult.path}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function AdvisorTab() {
  const profile = useProfileStore((s) => s.selected())
  const updateProfile = useProfileStore((s) => s.update)
  const notify = useUIStore((s) => s.notify)
  const [recommendation, setRecommendation] = useState<EngineRecommendation | null>(null)
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [goal, setGoal] = useState<string>('default')

  async function analyze() {
    if (!profile?.hfModelId) {
      notify('Profile needs a HF Model ID to analyze', 'error')
      return
    }
    setLoading(true)
    try {
      const rec = await window.api.recommendEngine(profile.hfModelId, goal)
      setRecommendation(rec)
    } catch (e) {
      notify(`Analysis failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  async function applyRecommendation() {
    if (!profile || !recommendation) return
    setApplying(true)
    try {
      await updateProfile(profile.id, { targetEngine: recommendation.primary.engine as import('../../../../shared/types').EngineId })
      notify(`Engine set to ${recommendation.primary.engine}`, 'success')
    } catch (e) {
      notify(`Apply failed: ${e}`, 'error')
    }
    setApplying(false)
  }

  const engineColors: Record<string, string> = {
    tensorrt: '#76B900',
    vllm: 'var(--accent-teal)',
    sglang: 'var(--accent-gold)'
  }

  return (
    <div className="p-4">
      <p
        className="section-label mb-2"
        style={{ color: 'var(--accent-gold)' }}
      >
        Engine Advisor
      </p>
      <p className="text-xs mb-4" style={{ color: 'var(--text-secondary)' }}>
        Analysis-only advisor. Suggestions here will not modify your profile settings automatically.
        Apply them yourself via the profile editor.
      </p>

      {!profile ? (
        <p className="text-xs" style={{ color: 'var(--text-label)' }}>Select a profile to analyze</p>
      ) : (
        <>
          <div className="mb-3">
            <label className="section-label block mb-1">Goal</label>
            <select
              className="input"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            >
              <option value="default">Default</option>
              <option value="best-performance">Best Performance</option>
              <option value="best-compatibility">Best Compatibility</option>
              <option value="easiest-launch">Easiest Launch</option>
              <option value="long-context">Long Context</option>
              <option value="structured-output">Structured Output</option>
              <option value="multimodal">Multimodal</option>
              <option value="nvidia-optimized">NVIDIA Optimized</option>
            </select>
          </div>

          <button
            className="btn btn-gold mb-4"
            onClick={analyze}
            disabled={loading || !profile.hfModelId}
          >
            <Wand2 size={12} />
            {loading ? 'Analyzing...' : 'Analyze Profile'}
          </button>

          {!profile.hfModelId && (
            <p className="text-xs" style={{ color: 'var(--accent-gold)' }}>
              ⚠ Set a Hugging Face Model ID in the Identity tab to enable analysis.
            </p>
          )}

          {recommendation && (
            <div className="fade-in">
              <div className="card p-4 mb-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="section-label">Recommendation</p>
                  {profile && recommendation.primary.engine !== profile.targetEngine && (
                    <button
                      className="btn btn-primary btn-xs"
                      onClick={applyRecommendation}
                      disabled={applying}
                      title="Apply this engine to the current profile"
                    >
                      <Check size={11} />
                      {applying ? 'Applying…' : 'Apply to Profile'}
                    </button>
                  )}
                  {profile && recommendation.primary.engine === profile.targetEngine && (
                    <span className="tag tag-green" style={{ fontSize: '11px' }}>Already set</span>
                  )}
                </div>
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
                </div>

                <p className="text-xs mb-4" style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {recommendation.summary}
                </p>

                <p className="text-xs mb-3" style={{ color: 'var(--text-label)' }}>
                  {recommendation.hardwareContext}
                </p>

                {recommendation.primary.reasons.map((r, i) => (
                  <p key={i} className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--accent-green)' }}>✓</span> {r}
                  </p>
                ))}
                {recommendation.primary.blockers.map((b, i) => (
                  <p key={i} className="text-xs mb-1" style={{ color: 'var(--accent-red-muted)' }}>
                    <span>✗</span> {b}
                  </p>
                ))}
                {recommendation.primary.unknowns.map((u, i) => (
                  <p key={i} className="text-xs mb-1" style={{ color: 'var(--accent-gold)' }}>
                    <span>?</span> {u}
                  </p>
                ))}
              </div>

              {/* Alternatives */}
              {recommendation.alternatives.length > 0 && (
                <div>
                  <p className="section-label mb-2">Alternatives</p>
                  {recommendation.alternatives.map((alt) => (
                    <div key={alt.engine} className="card p-3 mb-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="tag text-display text-xs"
                          style={{
                            color: engineColors[alt.engine],
                            borderColor: engineColors[alt.engine] + '55'
                          }}
                        >
                          {alt.engine.toUpperCase()}
                        </span>
                        <span className={`text-xs conf-${alt.confidence}`}>{alt.confidence}</span>
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {alt.score}/100
                        </span>
                      </div>
                      {alt.reasons.slice(0, 2).map((r, i) => (
                        <p key={i} className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          • {r}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Checked factors */}
              <div className="mt-3">
                <p className="section-label mb-1">What was checked</p>
                <div
                  className="code-block"
                  style={{ fontSize: '12px', lineHeight: 1.7, maxHeight: 150, overflow: 'auto' }}
                >
                  {recommendation.checkedFactors.join('\n')}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
