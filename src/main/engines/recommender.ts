import type {
  HFModelDetail,
  EngineRecommendation,
  EngineScore,
  EngineId,
  Confidence
} from '../../shared/types'
import { HuggingFaceService } from '../services/huggingface'
import { assessTensorRTCompatibility, assessNVFP4Compatibility } from './tensorrt'

export type UserGoal =
  | 'best-performance'
  | 'best-compatibility'
  | 'easiest-launch'
  | 'long-context'
  | 'structured-output'
  | 'multimodal'
  | 'nvidia-optimized'
  | 'default'

// Known good families per engine
const TENSORRT_FAMILIES = [
  'llama', 'llama2', 'llama3', 'mistral', 'falcon', 'gpt2', 'gptj',
  'gpt-neox', 'bloom', 'chatglm', 'baichuan', 'qwen', 'qwen2',
  'phi', 'gemma', 'gemma2', 'mpt', 'opt', 'codellama', 'starcoder'
]

const SGLANG_STRONG_FAMILIES = [
  'llama', 'llama3', 'mistral', 'qwen', 'qwen2', 'gemma', 'gemma2',
  'llava', 'phi3', 'deepseek'
]

const MULTIMODAL_TAGS = ['vision', 'image-text-to-text', 'visual-question-answering', 'llava']
const AUDIO_TAGS = ['automatic-speech-recognition', 'audio', 'whisper']

function matchesFamily(text: string, families: string[]): string | null {
  const lower = text.toLowerCase()
  return families.find((f) => lower.includes(f)) ?? null
}

function confidenceFromScore(score: number): Confidence {
  if (score >= 80) return 'high'
  if (score >= 50) return 'medium'
  if (score >= 20) return 'low'
  return 'unknown'
}

export async function recommendEngine(
  modelId: string,
  userGoal: UserGoal = 'default',
  model?: HFModelDetail
): Promise<EngineRecommendation> {
  const detail = model ?? (await HuggingFaceService.getInstance().getModelDetail(modelId).catch(() => null))

  const tags = detail?.tags ?? []
  const arch = detail?.config?.architectures?.[0] ?? ''
  const modelType = detail?.config?.model_type ?? ''
  const pipelineTag = detail?.pipeline_tag ?? ''
  const searchText = [modelId, arch, modelType, pipelineTag, ...tags].join(' ')

  const isMultimodal = MULTIMODAL_TAGS.some((t) => tags.includes(t) || searchText.toLowerCase().includes(t))
  const isAudio = AUDIO_TAGS.some((t) => tags.includes(t) || searchText.toLowerCase().includes(t))
  const isEncoderDecoder = detail?.config?.is_encoder_decoder === true
  const hasVisionConfig = !!detail?.config?.vision_config
  const isGated = detail?.gated === true || detail?.gated === 'manual'

  const paramCount = detail ? HuggingFaceService.estimateParams(detail) : null
  const paramB = paramCount ? paramCount / 1e9 : null

  // RTX 5090 has 32GB — factor this in
  const vramGB = 32
  const estimatedVRAMFP16 = paramB ? HuggingFaceService.estimateVRAM(paramCount!, 'float16') : null
  const fitsInVRAM = estimatedVRAMFP16 ? estimatedVRAMFP16 <= vramGB * 0.9 : null

  const checkedFactors: string[] = [
    `Model ID: ${modelId}`,
    `Architecture: ${arch || 'unknown'}`,
    `Model type: ${modelType || 'unknown'}`,
    `Pipeline tag: ${pipelineTag || 'unknown'}`,
    `Tags: ${tags.slice(0, 8).join(', ') || 'none'}`,
    `Multimodal: ${isMultimodal}`,
    `Audio: ${isAudio}`,
    `Encoder-decoder: ${isEncoderDecoder}`,
    `Estimated params: ${paramB ? `~${paramB.toFixed(1)}B` : 'unknown'}`,
    `Estimated VRAM (FP16): ${estimatedVRAMFP16 ? `~${estimatedVRAMFP16.toFixed(1)}GB` : 'unknown'}`,
    `Fits in RTX 5090 32GB: ${fitsInVRAM === null ? 'unknown' : fitsInVRAM ? 'yes' : 'needs quantization'}`,
    `Gated model: ${isGated}`,
    `User goal: ${userGoal}`
  ]

  const scores = computeScores(
    searchText,
    { isMultimodal, isAudio, isEncoderDecoder, hasVisionConfig, paramB, fitsInVRAM, isGated },
    userGoal
  )

  const sorted = scores.sort((a, b) => b.score - a.score)
  const primary = sorted[0]
  const alternatives = sorted.slice(1)

  const hardwareContext = `RTX 5090 32GB VRAM, Ryzen 7 7800X3D. ${
    estimatedVRAMFP16
      ? fitsInVRAM
        ? `Model fits at FP16 (~${estimatedVRAMFP16.toFixed(1)}GB).`
        : `Model requires ~${estimatedVRAMFP16.toFixed(1)}GB FP16 — exceeds 32GB, quantization required.`
      : 'Parameter count unknown — VRAM estimate not available.'
  }`

  const summary = buildSummary(primary, modelId, userGoal)

  return {
    modelId,
    generatedAt: new Date().toISOString(),
    primary,
    alternatives,
    checkedFactors,
    hardwareContext,
    summary
  }
}

function computeScores(
  searchText: string,
  flags: {
    isMultimodal: boolean
    isAudio: boolean
    isEncoderDecoder: boolean
    hasVisionConfig: boolean
    paramB: number | null
    fitsInVRAM: boolean | null
    isGated: boolean
  },
  userGoal: UserGoal
): EngineScore[] {
  const lower = searchText.toLowerCase()

  // ── TensorRT-LLM scoring ──────────────────────────────────────────────────
  let trtScore = 0
  const trtReasons: string[] = []
  const trtBlockers: string[] = []
  const trtUnknowns: string[] = []

  const trtFamily = matchesFamily(lower, TENSORRT_FAMILIES)
  if (trtFamily) {
    trtScore += 35
    trtReasons.push(`Model family "${trtFamily}" has known TensorRT-LLM support`)
  } else {
    trtUnknowns.push('Model family not in TensorRT-LLM known-supported list — support uncertain')
    trtScore += 5
  }

  if (userGoal === 'best-performance' || userGoal === 'nvidia-optimized') {
    trtScore += 30
    trtReasons.push('TensorRT-LLM provides best throughput on NVIDIA hardware')
  }

  if (flags.isMultimodal || flags.hasVisionConfig) {
    trtScore -= 15
    trtBlockers.push('Multimodal support in TensorRT-LLM is limited to specific variants')
  }

  if (flags.isAudio) {
    trtScore -= 20
    trtBlockers.push('Audio models have limited TensorRT-LLM support')
  }

  if (flags.isEncoderDecoder) {
    trtScore -= 10
    trtUnknowns.push('Encoder-decoder support in TRT-LLM varies by model')
  }

  const nvfp4 = assessNVFP4Compatibility(lower)
  if (nvfp4.compatible === 'likely' || nvfp4.compatible === 'supported') {
    trtScore += 10
    trtReasons.push('NVFP4 quantization likely available on RTX 5090 — excellent VRAM efficiency')
  }

  trtScore = Math.max(0, Math.min(100, trtScore))

  // ── vLLM scoring ──────────────────────────────────────────────────────────
  let vllmScore = 40 // baseline — broadest compatibility
  const vllmReasons: string[] = ['Broadest Hugging Face model compatibility']
  const vllmBlockers: string[] = []
  const vllmUnknowns: string[] = []

  if (userGoal === 'best-compatibility' || userGoal === 'easiest-launch') {
    vllmScore += 30
    vllmReasons.push('Recommended for easy OpenAI-compatible serving of HF models')
  }

  if (userGoal === 'long-context') {
    vllmScore += 20
    vllmReasons.push('vLLM supports extended context windows with paged attention')
  }

  if (!trtFamily) {
    vllmScore += 20
    vllmReasons.push('Best choice when TensorRT-LLM family support is uncertain')
  }

  if (flags.isGated) {
    vllmReasons.push('Supports gated models via HF_TOKEN environment variable')
  }

  vllmScore = Math.max(0, Math.min(100, vllmScore))

  // ── SGLang scoring ────────────────────────────────────────────────────────
  let sglangScore = 25
  const sglangReasons: string[] = []
  const sglangBlockers: string[] = []
  const sglangUnknowns: string[] = []

  const sglangFamily = matchesFamily(lower, SGLANG_STRONG_FAMILIES)
  if (sglangFamily) {
    sglangScore += 20
    sglangReasons.push(`Model family "${sglangFamily}" well-supported in SGLang`)
  }

  if (userGoal === 'structured-output') {
    sglangScore += 40
    sglangReasons.push('SGLang excels at constrained/structured generation (JSON, grammars)')
  }

  if (userGoal === 'multimodal' || flags.isMultimodal || flags.hasVisionConfig) {
    sglangScore += 35
    sglangReasons.push('SGLang has strong multimodal support (LLaVA-style models)')
  }

  if (flags.isAudio) {
    sglangBlockers.push('Audio-only models not typically supported in SGLang')
    sglangScore -= 20
  }

  sglangScore = Math.max(0, Math.min(100, sglangScore))

  return [
    {
      engine: 'tensorrt' as EngineId,
      confidence: confidenceFromScore(trtScore),
      score: trtScore,
      reasons: trtReasons,
      blockers: trtBlockers,
      unknowns: trtUnknowns,
      alternatives: ['vllm', 'sglang']
    },
    {
      engine: 'vllm' as EngineId,
      confidence: confidenceFromScore(vllmScore),
      score: vllmScore,
      reasons: vllmReasons,
      blockers: vllmBlockers,
      unknowns: vllmUnknowns,
      alternatives: ['tensorrt', 'sglang']
    },
    {
      engine: 'sglang' as EngineId,
      confidence: confidenceFromScore(sglangScore),
      score: sglangScore,
      reasons: sglangReasons,
      blockers: sglangBlockers,
      unknowns: sglangUnknowns,
      alternatives: ['vllm', 'tensorrt']
    }
  ]
}

function buildSummary(primary: EngineScore, modelId: string, goal: UserGoal): string {
  const engineNames: Record<EngineId, string> = {
    tensorrt: 'TensorRT-LLM',
    vllm: 'vLLM',
    sglang: 'SGLang'
  }
  const name = engineNames[primary.engine]
  const conf = primary.confidence === 'unknown' ? 'with uncertain confidence' : `with ${primary.confidence} confidence`

  const reasonSummary = primary.reasons.slice(0, 2).join('; ')
  const blockerNote =
    primary.blockers.length > 0 ? ` Note: ${primary.blockers[0]}` : ''

  return `${name} recommended ${conf} for "${modelId}". ${reasonSummary}.${blockerNote}`
}
