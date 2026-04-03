// ─── Engine Types ────────────────────────────────────────────────────────────

export type EngineId = 'tensorrt' | 'vllm' | 'sglang'

export interface EngineInfo {
  id: EngineId
  name: string
  version?: string
  available: boolean
  dockerImage?: string
  requiresDocker: boolean
  notes?: string
}

export type EngineStatus = 'stopped' | 'starting' | 'running' | 'stopping' | 'error' | 'unknown'

export interface RuntimeState {
  profileId: string | null
  engineId: EngineId | null
  status: EngineStatus
  port: number | null
  endpointUrl: string | null
  modelId: string | null
  pid: number | null
  containerId: string | null
  startedAt: string | null
  lastError: string | null
  uptime: number | null
}

// ─── Hugging Face Types ───────────────────────────────────────────────────────

export interface HFModelSummary {
  id: string
  modelId: string
  author: string
  tags: string[]
  pipeline_tag?: string
  downloads?: number
  likes?: number
  private: boolean
  gated: boolean | 'auto' | 'manual'
  lastModified: string
  cardData?: {
    language?: string[]
    license?: string
    datasets?: string[]
  }
}

export interface HFModelDetail extends HFModelSummary {
  siblings: HFFileSibling[]
  config?: HFModelConfig
  transformersInfo?: {
    auto_model: string
    pipeline_tag: string
    processor: string
  }
  safetensors?: {
    total: number
    parameters?: Record<string, number>
  }
}

export interface HFFileSibling {
  rfilename: string
  size?: number
  blobId?: string
}

export interface HFModelConfig {
  architectures?: string[]
  model_type?: string
  hidden_size?: number
  num_hidden_layers?: number
  num_attention_heads?: number
  vocab_size?: number
  max_position_embeddings?: number
  torch_dtype?: string
  quantization_config?: {
    quant_type?: string
    bits?: number
    load_in_4bit?: boolean
    load_in_8bit?: boolean
  }
  vision_config?: Record<string, unknown>
  is_encoder_decoder?: boolean
}

export interface HFSearchParams {
  query: string
  limit?: number
  filter?: string
  sort?: 'downloads' | 'likes' | 'lastModified'
  token?: string
}

// ─── Profile Types ─────────────────────────────────────────────────────────

export type SourceType = 'huggingface' | 'local'
export type TaskType =
  | 'text-generation'
  | 'text2text-generation'
  | 'conversational'
  | 'image-to-text'
  | 'text-to-image'
  | 'automatic-speech-recognition'
  | 'other'
export type Modality = 'text' | 'vision' | 'audio' | 'multimodal'

export interface TensorRTConfig {
  dockerImage: string
  quantMode: 'fp16' | 'fp8' | 'nvfp4' | 'int4_awq' | 'int8_sq' | 'auto'
  tensorrtArgs: string
  cacheMount: string
  engineNotes: string
  nvfp4Requested: boolean
  nvfp4Compatible: 'supported' | 'likely' | 'unknown' | 'unlikely' | 'unsupported'
  nvfp4Notes: string
}

export interface VLLMConfig {
  dtype: 'auto' | 'float16' | 'bfloat16' | 'float32'
  tensorParallelSize: number
  maxModelLen: number | null
  trustRemoteCode: boolean
  gpuMemoryUtilization: number
  quantization: 'awq' | 'gptq' | 'squeezellm' | 'none' | null
  extraArgs: string
}

export interface SGLangConfig {
  contextLength: number | null
  loadFormat: 'auto' | 'pt' | 'safetensors' | 'npcache' | 'dummy'
  trustRemoteCode: boolean
  chunkPrefillSize: number | null
  disableFlashInfer: boolean
  structuredOutputNotes: string
  extraArgs: string
}

export interface InferenceDefaults {
  temperature: number
  topP: number
  topK: number
  minP: number
  repetitionPenalty: number
  maxTokens: number
  stopSequences: string[]
  systemPrompt: string
}

export interface Profile {
  id: string
  name: string
  description: string
  tags: string[]
  createdAt: string
  updatedAt: string
  isFavorite: boolean
  isDefault: boolean
  // Model identity
  sourceType: SourceType
  hfModelId: string
  localModelPath: string
  taskType: TaskType
  modality: Modality
  // Target engine
  targetEngine: EngineId
  // Context / hardware
  contextWindow: number
  gpuIndices: number[]
  hwNotes: string
  vramNotes: string
  // Runtime
  port: number
  envVars: Record<string, string>
  autoStart: boolean
  // Engine-specific
  tensorrt: TensorRTConfig
  vllm: VLLMConfig
  sglang: SGLangConfig
  // Inference defaults
  inferenceDefaults: InferenceDefaults
  // Testing
  testPrompt: string
  // Recommendation cache
  lastRecommendation?: EngineRecommendation
}

// ─── Recommendation Types ─────────────────────────────────────────────────

export type Confidence = 'high' | 'medium' | 'low' | 'unknown'
export type CompatibilityLevel = 'supported' | 'likely' | 'unknown' | 'unlikely' | 'unsupported'

export interface EngineScore {
  engine: EngineId
  confidence: Confidence
  score: number
  reasons: string[]
  blockers: string[]
  unknowns: string[]
  alternatives: string[]
}

export interface EngineRecommendation {
  modelId: string
  generatedAt: string
  primary: EngineScore
  alternatives: EngineScore[]
  checkedFactors: string[]
  hardwareContext: string
  summary: string
}

// ─── Docker / Runtime Types ──────────────────────────────────────────────

export interface DockerStatus {
  available: boolean
  version?: string
  error?: string
  nvidiaRuntime: boolean
  nvidiaRuntimeError?: string
}

export interface EngineAvailability {
  engine: EngineId
  available: boolean
  method: 'docker' | 'direct' | 'none'
  version?: string
  imageAvailable?: boolean
  notes?: string
}

// ─── Log Types ────────────────────────────────────────────────────────────

export interface LogLine {
  ts: number
  level: 'info' | 'warn' | 'error' | 'debug' | 'stdout' | 'stderr'
  msg: string
}

export interface SessionLog {
  profileId: string
  profileName: string
  engineId: EngineId
  startedAt: string
  endedAt?: string
  command: string
  lines: LogLine[]
}

// ─── OpenCode Types ──────────────────────────────────────────────────────

export interface OpenCodeProviderConfig {
  name: string
  type: string
  url: string
  model: string
  apiKey?: string
}

// ─── App Settings ─────────────────────────────────────────────────────────

export interface AppSettings {
  hfToken: string
  openCodeConfigPath: string
  defaultPort: number
  dockerSocketPath: string
  modelCacheDir: string
  logsDir: string
  autoDetectEngines: boolean
  theme: 'dark'
  windowBounds?: { x: number; y: number; width: number; height: number }
}

// ─── Metrics ─────────────────────────────────────────────────────────────

export interface ServerMetrics {
  gpuMemoryUsedMB?: number
  gpuMemoryTotalMB?: number
  gpuUtilizationPct?: number
  requestsProcessed?: number
  activeConnections?: number
  p50LatencyMs?: number
  p95LatencyMs?: number
  tokensPerSecond?: number
  healthy: boolean
  modelsLoaded?: string[]
  rawMetrics?: string
}
