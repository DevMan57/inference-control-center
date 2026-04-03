import type {
  Profile,
  AppSettings,
  DockerStatus,
  EngineAvailability,
  RuntimeState,
  HFSearchParams,
  HFModelSummary,
  HFModelDetail,
  EngineRecommendation,
  LogLine,
  ServerMetrics,
  OpenCodeProviderConfig,
  EngineId
} from './types'

// ─── Channel Definitions ─────────────────────────────────────────────────────

export const IPC = {
  // Profile management
  PROFILE_LIST: 'profile:list',
  PROFILE_GET: 'profile:get',
  PROFILE_CREATE: 'profile:create',
  PROFILE_UPDATE: 'profile:update',
  PROFILE_DELETE: 'profile:delete',
  PROFILE_DUPLICATE: 'profile:duplicate',

  // App settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',

  // Docker / runtime detection
  DOCKER_STATUS: 'docker:status',
  ENGINE_AVAILABILITY: 'engine:availability',

  // Engine lifecycle
  ENGINE_LAUNCH: 'engine:launch',
  ENGINE_STOP: 'engine:stop',
  ENGINE_RESTART: 'engine:restart',
  ENGINE_UNLOAD: 'engine:unload',
  ENGINE_STATUS: 'engine:status',
  ENGINE_COMMAND_PREVIEW: 'engine:command-preview',

  // Runtime state (push events)
  RUNTIME_STATE_CHANGED: 'runtime:state-changed',
  RUNTIME_LOG_LINE: 'runtime:log-line',

  // Logs
  LOGS_GET: 'logs:get',
  LOGS_CLEAR: 'logs:clear',
  LOGS_SAVE: 'logs:save',

  // Metrics
  METRICS_GET: 'metrics:get',
  METRICS_HEALTH: 'metrics:health',
  METRICS_MODELS: 'metrics:models',

  // Hugging Face
  HF_SEARCH: 'hf:search',
  HF_MODEL_DETAIL: 'hf:model-detail',
  HF_MODEL_CONFIG: 'hf:model-config',

  // Recommendation
  RECOMMEND_ENGINE: 'recommend:engine',

  // Test client
  TEST_CHAT: 'test:chat',
  TEST_COMPLETION: 'test:completion',
  TEST_RAW: 'test:raw',
  TEST_MODELS: 'test:models',
  TEST_HEALTH: 'test:health',

  // OpenCode
  OPENCODE_EXPORT: 'opencode:export',
  OPENCODE_WRITE_CONFIG: 'opencode:write-config',

  // Shell helpers
  SHELL_OPEN_LOGS: 'shell:open-logs',
  SHELL_OPEN_DATA: 'shell:open-data',
  SHELL_COPY: 'shell:copy'
} as const

// ─── Typed API surface (mirrored in preload contextBridge) ───────────────────

export interface IpcAPI {
  // Profiles
  listProfiles(): Promise<Profile[]>
  getProfile(id: string): Promise<Profile | null>
  createProfile(data: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>): Promise<Profile>
  updateProfile(id: string, data: Partial<Profile>): Promise<Profile>
  deleteProfile(id: string): Promise<void>
  duplicateProfile(id: string): Promise<Profile>

  // Settings
  getSettings(): Promise<AppSettings>
  setSettings(settings: Partial<AppSettings>): Promise<AppSettings>

  // Docker
  getDockerStatus(): Promise<DockerStatus>
  getEngineAvailability(): Promise<EngineAvailability[]>

  // Engine lifecycle
  launchEngine(profileId: string): Promise<{ ok: boolean; error?: string }>
  stopEngine(profileId: string): Promise<{ ok: boolean; error?: string }>
  restartEngine(profileId: string): Promise<{ ok: boolean; error?: string }>
  unloadEngine(profileId: string): Promise<{ ok: boolean; error?: string }>
  getEngineStatus(): Promise<RuntimeState>
  getCommandPreview(profileId: string): Promise<{ command: string; env: Record<string, string> }>

  // Logs
  getLogs(profileId?: string): Promise<LogLine[]>
  clearLogs(profileId?: string): Promise<void>
  saveLogs(profileId?: string): Promise<string>

  // Metrics
  getMetrics(): Promise<ServerMetrics>

  // HF
  searchHF(params: HFSearchParams): Promise<HFModelSummary[]>
  getHFModelDetail(modelId: string, token?: string): Promise<HFModelDetail>

  // Recommendation
  recommendEngine(modelId: string, userGoal?: string): Promise<EngineRecommendation>

  // Test client
  testChat(messages: Array<{ role: string; content: string }>, options?: Record<string, unknown>): Promise<string>
  testRaw(endpoint: string, body: Record<string, unknown>): Promise<unknown>
  testModels(): Promise<unknown>
  testHealth(): Promise<{ healthy: boolean; detail: unknown }>

  // OpenCode
  exportOpenCode(profileId: string): Promise<OpenCodeProviderConfig>
  writeOpenCodeConfig(profileId: string, configPath: string): Promise<{ ok: boolean; path: string; providerKey: string }>

  // Shell
  openLogsDir(): Promise<void>
  openDataDir(): Promise<void>
  copyToClipboard(text: string): Promise<void>

  // Event listeners
  onRuntimeStateChanged(cb: (state: RuntimeState) => void): () => void
  onLogLine(cb: (line: LogLine) => void): () => void
}

// ─── Default profile factory ──────────────────────────────────────────────

export function defaultProfile(overrides: Partial<Profile> = {}): Omit<Profile, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    name: 'New Profile',
    description: '',
    tags: [],
    isFavorite: false,
    isDefault: false,
    sourceType: 'huggingface',
    hfModelId: '',
    localModelPath: '',
    taskType: 'text-generation',
    modality: 'text',
    targetEngine: 'vllm',
    contextWindow: 4096,
    gpuIndices: [0],
    hwNotes: '',
    vramNotes: '',
    port: 8000,
    envVars: {},
    autoStart: false,
    tensorrt: {
      dockerImage: 'nvcr.io/nvidia/tritonserver:24.01-trtllm-python-py3',
      quantMode: 'fp16',
      tensorrtArgs: '',
      cacheMount: '',
      engineNotes: '',
      nvfp4Requested: false,
      nvfp4Compatible: 'unknown',
      nvfp4Notes: ''
    },
    vllm: {
      dtype: 'auto',
      tensorParallelSize: 1,
      maxModelLen: null,
      trustRemoteCode: false,
      gpuMemoryUtilization: 0.9,
      quantization: null,
      extraArgs: ''
    },
    sglang: {
      contextLength: null,
      loadFormat: 'auto',
      trustRemoteCode: false,
      chunkPrefillSize: null,
      disableFlashInfer: false,
      structuredOutputNotes: '',
      extraArgs: ''
    },
    inferenceDefaults: {
      temperature: 0.7,
      topP: 0.9,
      topK: 50,
      minP: 0.0,
      repetitionPenalty: 1.0,
      maxTokens: 512,
      stopSequences: [],
      systemPrompt: ''
    },
    testPrompt: 'Hello! Can you briefly introduce yourself?',
    ...overrides
  }
}
