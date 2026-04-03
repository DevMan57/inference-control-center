import React, { useState, useEffect } from 'react'
import { Save, Eye, EyeOff, ChevronDown, ChevronRight, Wand2, Plus, Minus } from 'lucide-react'
import { useProfileStore } from '../../store/profiles'
import { useUIStore } from '../../store/ui'
import type { Profile } from '../../../../shared/types'

export function ProfileEditor() {
  const profile = useProfileStore((s) => s.selected())
  const update = useProfileStore((s) => s.update)
  const notify = useUIStore((s) => s.notify)
  const { mainTab, setMainTab } = useUIStore()

  const [draft, setDraft] = useState<Profile | null>(null)
  const [dirty, setDirty] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  useEffect(() => {
    if (profile) {
      setDraft({ ...profile })
      setDirty(false)
    }
  }, [profile?.id])

  if (!profile || !draft) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 px-8 text-center">
        <div style={{ color: 'var(--text-muted)', opacity: 0.4 }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 12h6M9 15h4"/>
          </svg>
        </div>
        <p className="text-display uppercase tracking-wider" style={{ color: 'var(--text-label)', fontSize: '13px' }}>
          No Profile Selected
        </p>
        <p className="text-sm" style={{ color: 'var(--text-muted)', maxWidth: 280 }}>
          Pick a profile from the list on the left, or click <strong style={{ color: 'var(--text-secondary)' }}>New</strong> to create one.
        </p>
      </div>
    )
  }

  function patch<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft((d) => d ? { ...d, [key]: value } : d)
    setDirty(true)
  }

  function patchNested<K extends keyof Profile, NK extends keyof NonNullable<Profile[K]>>(
    section: K,
    key: NK,
    value: NonNullable<Profile[K]>[NK]
  ) {
    setDraft((d) => {
      if (!d) return d
      return { ...d, [section]: { ...(d[section] as object), [key]: value } }
    })
    setDirty(true)
  }

  async function save() {
    if (!draft) return
    try {
      await update(draft.id, draft)
      setDirty(false)
      notify('Profile saved', 'success')
    } catch (e) {
      notify(`Save failed: ${e}`, 'error')
    }
  }

  const engineTabLabel: Record<string, string> = { tensorrt: 'TRT-LLM', vllm: 'vLLM', sglang: 'SGLang' }
  const tabs = [
    { id: 'identity', label: 'Identity' },
    { id: 'runtime', label: 'Runtime' },
    { id: 'inference', label: 'Inference' },
    { id: draft.targetEngine, label: engineTabLabel[draft.targetEngine] ?? draft.targetEngine }
  ] as const

  return (
    <div className="flex flex-col h-full">
      {/* Profile header */}
      <div
        className="flex items-center gap-3 px-6 py-4 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex-1 min-w-0">
          <input
            className="text-base font-semibold bg-transparent border-none outline-none w-full"
            style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-body)', fontSize: '16px' }}
            value={draft.name}
            onChange={(e) => patch('name', e.target.value)}
            placeholder="Profile name"
          />
        </div>
        {dirty && (
          <button className="btn btn-primary btn-sm" onClick={save}>
            <Save size={11} /> Save
          </button>
        )}
      </div>

      {/* Tab nav */}
      <div className="tab-nav px-6 flex-shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`tab-item ${mainTab === t.id ? 'active' : ''}`}
            onClick={() => setMainTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-6">
        {mainTab === 'identity' && (
          <IdentityTab draft={draft} patch={patch} />
        )}
        {mainTab === 'runtime' && (
          <RuntimeTab draft={draft} patch={patch} />
        )}
        {mainTab === 'inference' && (
          <InferenceTab draft={draft} patchNested={patchNested} patchDraft={(key, val) => { setDraft((d) => d ? { ...d, [key]: val } : d); setDirty(true) }} />
        )}
        {mainTab === draft.targetEngine && draft.targetEngine === 'tensorrt' && (
          <TensorRTTab draft={draft} patchNested={patchNested} />
        )}
        {mainTab === draft.targetEngine && draft.targetEngine === 'vllm' && (
          <VLLMTab draft={draft} patchNested={patchNested} />
        )}
        {mainTab === draft.targetEngine && draft.targetEngine === 'sglang' && (
          <SGLangTab draft={draft} patchNested={patchNested} />
        )}
      </div>
    </div>
  )
}

// ── Sub-forms ─────────────────────────────────────────────────────────────────

function FormRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 mb-5">
      <div className="flex items-baseline gap-3">
        <label className="section-label">{label}</label>
        {hint && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{hint}</span>}
      </div>
      <div>{children}</div>
    </div>
  )
}

function IdentityTab({ draft, patch }: { draft: Profile; patch: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  const setHFInspect = useUIStore((s) => s.setHFInspect)

  return (
    <div>
      <p className="section-label mb-4" style={{ color: 'var(--accent-teal)' }}>Model Identity</p>

      <FormRow label="Source" hint="Where the model comes from">
        <select
          className="input"
          value={draft.sourceType}
          onChange={(e) => patch('sourceType', e.target.value as Profile['sourceType'])}
        >
          <option value="huggingface">Hugging Face</option>
          <option value="local">Local Path</option>
        </select>
      </FormRow>

      {draft.sourceType === 'huggingface' ? (
        <FormRow label="HF Model ID" hint="e.g. meta-llama/Llama-3-8B-Instruct">
          <div className="flex gap-2">
            <input
              className="input input-mono flex-1"
              placeholder="org/model-name"
              value={draft.hfModelId}
              onChange={(e) => patch('hfModelId', e.target.value)}
            />
            {draft.hfModelId && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setHFInspect(draft.hfModelId)}
                title="Inspect this model on HF"
              >
                Inspect
              </button>
            )}
          </div>
        </FormRow>
      ) : (
        <FormRow label="Local Path" hint="Absolute path to model directory">
          <input
            className="input input-mono"
            placeholder="C:\models\my-model"
            value={draft.localModelPath}
            onChange={(e) => patch('localModelPath', e.target.value)}
          />
        </FormRow>
      )}

      <FormRow label="Description">
        <textarea
          className="input"
          rows={2}
          style={{ resize: 'vertical', fontFamily: 'var(--font-body)' }}
          value={draft.description}
          onChange={(e) => patch('description', e.target.value)}
          placeholder="Optional notes about this profile"
        />
      </FormRow>

      <FormRow label="Task Type">
        <select
          className="input"
          value={draft.taskType}
          onChange={(e) => patch('taskType', e.target.value as Profile['taskType'])}
        >
          <option value="text-generation">Text Generation</option>
          <option value="text2text-generation">Text-to-Text</option>
          <option value="conversational">Conversational</option>
          <option value="image-to-text">Image to Text</option>
          <option value="automatic-speech-recognition">Speech Recognition</option>
          <option value="other">Other</option>
        </select>
      </FormRow>

      <FormRow label="Modality">
        <select
          className="input"
          value={draft.modality}
          onChange={(e) => patch('modality', e.target.value as Profile['modality'])}
        >
          <option value="text">Text</option>
          <option value="vision">Vision</option>
          <option value="audio">Audio</option>
          <option value="multimodal">Multimodal</option>
        </select>
      </FormRow>

      <FormRow label="Tags" hint="Comma-separated">
        <input
          className="input"
          value={draft.tags.join(', ')}
          onChange={(e) => patch('tags', e.target.value.split(',').map((t) => t.trim()).filter(Boolean))}
          placeholder="llama, instruct, 8b..."
        />
      </FormRow>
    </div>
  )
}

function RuntimeTab({ draft, patch }: { draft: Profile; patch: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  return (
    <div>
      <p className="section-label mb-4" style={{ color: 'var(--accent-teal)' }}>Runtime Settings</p>

      <FormRow label="Target Engine">
        <select
          className="input"
          value={draft.targetEngine}
          onChange={(e) => patch('targetEngine', e.target.value as Profile['targetEngine'])}
        >
          <option value="vllm">vLLM</option>
          <option value="tensorrt">TensorRT-LLM</option>
          <option value="sglang">SGLang</option>
        </select>
      </FormRow>

      <FormRow label="Port" hint="Server listen port">
        <input
          className="input"
          type="number"
          min={1024}
          max={65535}
          value={draft.port}
          onChange={(e) => patch('port', parseInt(e.target.value) || 8000)}
        />
      </FormRow>

      <FormRow label="Context Window">
        <div className="flex gap-2 items-center">
          <input
            className="input flex-1"
            type="number"
            min={512}
            value={draft.contextWindow}
            onChange={(e) => patch('contextWindow', parseInt(e.target.value) || 4096)}
          />
          <div className="flex gap-1">
            {[2048, 4096, 8192, 16384, 32768].map((v) => (
              <button
                key={v}
                className={`btn btn-xs ${draft.contextWindow === v ? 'btn-gold' : 'btn-ghost'}`}
                onClick={() => patch('contextWindow', v)}
              >
                {v >= 1024 ? `${v / 1024}K` : String(v)}
              </button>
            ))}
          </div>
        </div>
      </FormRow>

      <FormRow label="GPU Indices" hint="Comma-separated GPU device indices">
        <input
          className="input"
          value={draft.gpuIndices.join(', ')}
          onChange={(e) =>
            patch('gpuIndices', e.target.value.split(',').map((v) => parseInt(v.trim())).filter((v) => !isNaN(v)))
          }
          placeholder="0"
        />
      </FormRow>

      <FormRow label="Auto-start" hint="Launch this engine when the app starts">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.autoStart}
            onChange={(e) => patch('autoStart', e.target.checked)}
            className="w-4 h-4 accent-green-500"
          />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Enabled
          </span>
        </label>
      </FormRow>

      <FormRow label="HW Notes">
        <textarea
          className="input"
          rows={2}
          style={{ resize: 'vertical', fontFamily: 'var(--font-body)' }}
          value={draft.hwNotes}
          onChange={(e) => patch('hwNotes', e.target.value)}
          placeholder="Notes about GPU requirements, VRAM, etc."
        />
      </FormRow>
    </div>
  )
}

function InferenceTab({
  draft,
  patchNested,
  patchDraft
}: {
  draft: Profile
  patchNested: <K extends keyof Profile, NK extends keyof NonNullable<Profile[K]>>(s: K, k: NK, v: NonNullable<Profile[K]>[NK]) => void
  patchDraft: <K extends keyof Profile>(key: K, val: Profile[K]) => void
}) {
  const p = draft.inferenceDefaults

  function f<K extends keyof typeof p>(k: K, v: typeof p[K]) {
    patchNested('inferenceDefaults', k, v)
  }

  return (
    <div>
      <p className="section-label mb-4" style={{ color: 'var(--accent-teal)' }}>Request-time Defaults</p>
      <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>
        These are sampling defaults sent with requests. They can be overridden per-request in the test client.
      </p>

      <FormRow label="Temperature">
        <div className="flex gap-3 items-center">
          <input
            className="input"
            type="number" min={0} max={2} step={0.05}
            value={p.temperature}
            onChange={(e) => f('temperature', parseFloat(e.target.value))}
          />
          <input
            type="range" min={0} max={2} step={0.05}
            value={p.temperature}
            onChange={(e) => f('temperature', parseFloat(e.target.value))}
            className="flex-1 h-1 accent-green-500"
          />
        </div>
      </FormRow>

      <FormRow label="Top-P">
        <input
          className="input"
          type="number" min={0} max={1} step={0.05}
          value={p.topP}
          onChange={(e) => f('topP', parseFloat(e.target.value))}
        />
      </FormRow>

      <FormRow label="Top-K">
        <input
          className="input"
          type="number" min={0} max={500}
          value={p.topK}
          onChange={(e) => f('topK', parseInt(e.target.value))}
        />
      </FormRow>

      <FormRow label="Max Tokens">
        <input
          className="input"
          type="number" min={1} max={32768}
          value={p.maxTokens}
          onChange={(e) => f('maxTokens', parseInt(e.target.value))}
        />
      </FormRow>

      <FormRow label="Rep. Penalty">
        <input
          className="input"
          type="number" min={1} max={2} step={0.05}
          value={p.repetitionPenalty}
          onChange={(e) => f('repetitionPenalty', parseFloat(e.target.value))}
        />
      </FormRow>

      <FormRow label="System Prompt">
        <textarea
          className="input input-mono"
          rows={4}
          style={{ resize: 'vertical' }}
          value={p.systemPrompt}
          onChange={(e) => f('systemPrompt', e.target.value)}
          placeholder="Optional default system prompt..."
        />
      </FormRow>

      <FormRow label="Test Prompt">
        <textarea
          className="input"
          rows={2}
          style={{ resize: 'vertical', fontFamily: 'var(--font-body)' }}
          value={draft.testPrompt}
          onChange={(e) => patchDraft('testPrompt', e.target.value)}
        />
      </FormRow>
    </div>
  )
}

function TensorRTTab({
  draft,
  patchNested
}: {
  draft: Profile
  patchNested: <K extends keyof Profile, NK extends keyof NonNullable<Profile[K]>>(s: K, k: NK, v: NonNullable<Profile[K]>[NK]) => void
}) {
  const t = draft.tensorrt
  function f<K extends keyof typeof t>(k: K, v: typeof t[K]) {
    patchNested('tensorrt', k, v)
  }

  return (
    <div>
      <p className="section-label mb-1" style={{ color: '#76B900' }}>TensorRT-LLM Config</p>
      <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>
        TensorRT-LLM requires a separate engine build step. This configures the server launch, not the build.
      </p>

      <FormRow label="Docker Image">
        <input
          className="input input-mono"
          value={t.dockerImage}
          onChange={(e) => f('dockerImage', e.target.value)}
        />
      </FormRow>

      <FormRow label="Quant Mode">
        <select className="input" value={t.quantMode} onChange={(e) => f('quantMode', e.target.value as typeof t.quantMode)}>
          <option value="fp16">FP16 (default)</option>
          <option value="fp8">FP8</option>
          <option value="nvfp4">NVFP4 (Blackwell/Ada)</option>
          <option value="int4_awq">INT4 AWQ</option>
          <option value="int8_sq">INT8 SmoothQuant</option>
          <option value="auto">Auto</option>
        </select>
      </FormRow>

      {t.quantMode === 'nvfp4' && (
        <div
          className="card p-3 mb-4"
          style={{
            borderColor: t.nvfp4Compatible === 'likely' ? 'var(--border-gold)' : 'var(--border-red)',
            background: t.nvfp4Compatible === 'likely' ? 'rgba(212,172,13,0.04)' : 'rgba(204,34,0,0.04)'
          }}
        >
          <p className="section-label mb-2" style={{ color: t.nvfp4Compatible === 'likely' ? 'var(--accent-gold)' : 'var(--accent-red-muted)' }}>
            NVFP4 Compatibility: {t.nvfp4Compatible.toUpperCase()}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {t.nvfp4Notes || 'Run the engine recommender to assess NVFP4 compatibility for this model.'}
          </p>
        </div>
      )}

      <FormRow label="Engine Cache Mount" hint="Host path to persistent engine cache">
        <input
          className="input input-mono"
          value={t.cacheMount}
          onChange={(e) => f('cacheMount', e.target.value)}
          placeholder="C:\models\trt-cache"
        />
      </FormRow>

      <FormRow label="Extra TRT Args">
        <input
          className="input input-mono"
          value={t.tensorrtArgs}
          onChange={(e) => f('tensorrtArgs', e.target.value)}
          placeholder="--extra-flag value"
        />
      </FormRow>

      <FormRow label="Notes">
        <textarea
          className="input"
          rows={3}
          style={{ resize: 'vertical', fontFamily: 'var(--font-body)' }}
          value={t.engineNotes}
          onChange={(e) => f('engineNotes', e.target.value)}
          placeholder="Notes about this engine build/deployment..."
        />
      </FormRow>
    </div>
  )
}

function VLLMTab({
  draft,
  patchNested
}: {
  draft: Profile
  patchNested: <K extends keyof Profile, NK extends keyof NonNullable<Profile[K]>>(s: K, k: NK, v: NonNullable<Profile[K]>[NK]) => void
}) {
  const v = draft.vllm
  function f<K extends keyof typeof v>(k: K, val: typeof v[K]) {
    patchNested('vllm', k, val)
  }

  return (
    <div>
      <p className="section-label mb-4" style={{ color: 'var(--accent-teal)' }}>vLLM Config</p>

      <FormRow label="DType">
        <select className="input" value={v.dtype} onChange={(e) => f('dtype', e.target.value as typeof v.dtype)}>
          <option value="auto">Auto</option>
          <option value="float16">float16</option>
          <option value="bfloat16">bfloat16</option>
          <option value="float32">float32</option>
        </select>
      </FormRow>

      <FormRow label="Tensor Parallel">
        <input
          className="input"
          type="number" min={1} max={8}
          value={v.tensorParallelSize}
          onChange={(e) => f('tensorParallelSize', parseInt(e.target.value) || 1)}
        />
      </FormRow>

      <FormRow label="Max Model Len" hint="Override context length (blank = auto)">
        <input
          className="input"
          type="number"
          value={v.maxModelLen ?? ''}
          onChange={(e) => f('maxModelLen', e.target.value ? parseInt(e.target.value) : null)}
          placeholder="auto"
        />
      </FormRow>

      <FormRow label="GPU Memory Util.">
        <div className="flex gap-3 items-center">
          <input
            className="input"
            type="number" min={0.1} max={1} step={0.05}
            value={v.gpuMemoryUtilization}
            onChange={(e) => f('gpuMemoryUtilization', parseFloat(e.target.value))}
          />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {Math.round(v.gpuMemoryUtilization * 100)}%
          </span>
        </div>
      </FormRow>

      <FormRow label="Quantization">
        <select className="input" value={v.quantization ?? 'none'} onChange={(e) => f('quantization', e.target.value === 'none' ? null : e.target.value as typeof v.quantization)}>
          <option value="none">None</option>
          <option value="awq">AWQ</option>
          <option value="gptq">GPTQ</option>
          <option value="squeezellm">SqueezeLLM</option>
        </select>
      </FormRow>

      <FormRow label="Trust Remote Code">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={v.trustRemoteCode}
            onChange={(e) => f('trustRemoteCode', e.target.checked)}
            className="w-4 h-4"
          />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Enabled</span>
        </label>
      </FormRow>

      <FormRow label="Extra Args">
        <input
          className="input input-mono"
          value={v.extraArgs}
          onChange={(e) => f('extraArgs', e.target.value)}
          placeholder="--extra-flag value"
        />
      </FormRow>
    </div>
  )
}

function SGLangTab({
  draft,
  patchNested
}: {
  draft: Profile
  patchNested: <K extends keyof Profile, NK extends keyof NonNullable<Profile[K]>>(s: K, k: NK, v: NonNullable<Profile[K]>[NK]) => void
}) {
  const s = draft.sglang
  function f<K extends keyof typeof s>(k: K, val: typeof s[K]) {
    patchNested('sglang', k, val)
  }

  return (
    <div>
      <p className="section-label mb-4" style={{ color: 'var(--accent-gold)' }}>SGLang Config</p>

      <FormRow label="Context Length" hint="Override context length (blank = auto)">
        <input
          className="input"
          type="number"
          value={s.contextLength ?? ''}
          onChange={(e) => f('contextLength', e.target.value ? parseInt(e.target.value) : null)}
          placeholder="auto"
        />
      </FormRow>

      <FormRow label="Load Format">
        <select className="input" value={s.loadFormat} onChange={(e) => f('loadFormat', e.target.value as typeof s.loadFormat)}>
          <option value="auto">Auto</option>
          <option value="pt">PT</option>
          <option value="safetensors">Safetensors</option>
          <option value="npcache">NPCache</option>
        </select>
      </FormRow>

      <FormRow label="Trust Remote Code">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={s.trustRemoteCode}
            onChange={(e) => f('trustRemoteCode', e.target.checked)}
            className="w-4 h-4"
          />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Enabled</span>
        </label>
      </FormRow>

      <FormRow label="Disable FlashInfer">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={s.disableFlashInfer}
            onChange={(e) => f('disableFlashInfer', e.target.checked)}
            className="w-4 h-4"
          />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Disable</span>
        </label>
      </FormRow>

      <FormRow label="Extra Args">
        <input
          className="input input-mono"
          value={s.extraArgs}
          onChange={(e) => f('extraArgs', e.target.value)}
          placeholder="--extra-flag value"
        />
      </FormRow>

      <FormRow label="Structured Output Notes">
        <textarea
          className="input"
          rows={3}
          style={{ resize: 'vertical', fontFamily: 'var(--font-body)' }}
          value={s.structuredOutputNotes}
          onChange={(e) => f('structuredOutputNotes', e.target.value)}
          placeholder="Notes on structured output / JSON mode usage..."
        />
      </FormRow>
    </div>
  )
}
