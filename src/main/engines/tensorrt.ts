import type { Profile } from '../../shared/types'
import { BaseEngine, type CommandPreview, type LaunchResult } from './base'
import { ProcessManager } from '../services/process-manager'
import { DockerService } from '../services/docker'
import { DatabaseService } from '../services/database'

// TensorRT-LLM requires a separate engine build step before serving.
// This engine wrapper handles the server launch assuming engine files
// are already built and available at the configured path.
// NVFP4 requires Blackwell (RTX 5090 / Ada Lovelace+) and specific TRT builds.

const DEFAULT_IMAGE = 'nvcr.io/nvidia/tritonserver:24.01-trtllm-python-py3'

const NVFP4_COMPATIBLE_FAMILIES = ['llama', 'llama3', 'llama2', 'qwen2']
const SUPPORTED_FAMILIES = [
  'llama', 'llama2', 'llama3', 'mistral', 'falcon', 'gpt2', 'gptj',
  'gpt-neox', 'bloom', 'chatglm', 'baichuan', 'qwen', 'qwen2',
  'phi', 'gemma', 'gemma2', 'mpt', 'opt', 'codellama', 'starcoder',
  'whisper', 'bert', 'roberta', 'encoder-decoder'
]

export function assessNVFP4Compatibility(modelId: string, arch?: string): {
  compatible: Profile['tensorrt']['nvfp4Compatible']
  notes: string
} {
  const lower = (modelId + ' ' + (arch ?? '')).toLowerCase()
  const isKnownFamily = NVFP4_COMPATIBLE_FAMILIES.some((f) => lower.includes(f))

  if (isKnownFamily) {
    return {
      compatible: 'likely',
      notes: `NVFP4 is supported for ${NVFP4_COMPATIBLE_FAMILIES.filter((f) => lower.includes(f)).join(', ')} on Blackwell/Ada architecture GPUs (RTX 5090). Requires TensorRT-LLM ≥ 0.8 with FP4 support compiled in. RTX 5090 with 32GB should support this.`
    }
  }

  return {
    compatible: 'unknown',
    notes: `NVFP4 support for this model family is not confirmed. NVFP4 requires Blackwell/Ada GPU (you have RTX 5090 — compatible hardware), but TensorRT-LLM must include FP4 kernel support for this architecture. Recommend testing with FP8 first as a confirmed fallback.`
  }
}

export function assessTensorRTCompatibility(modelId: string, arch?: string): {
  supported: boolean
  confidence: 'high' | 'medium' | 'low' | 'unknown'
  notes: string
} {
  const lower = (modelId + ' ' + (arch ?? '')).toLowerCase()
  const match = SUPPORTED_FAMILIES.find((f) => lower.includes(f))

  if (match) {
    return {
      supported: true,
      confidence: 'medium',
      notes: `Model family "${match}" has known TensorRT-LLM support. Actual compatibility depends on exact model variant, quantization mode, and TRT-LLM version. Engine build step required before serving.`
    }
  }

  return {
    supported: false,
    confidence: 'unknown',
    notes: `Model family not recognized in TensorRT-LLM known-supported list. TRT-LLM may still work if the architecture is transformer-based, but you would need to verify manually. Consider vLLM for guaranteed broad compatibility.`
  }
}

export class TensorRTEngine extends BaseEngine {
  readonly id = 'tensorrt'
  readonly name = 'TensorRT-LLM'
  readonly requiresDocker = true
  readonly defaultDockerImage = DEFAULT_IMAGE

  buildCommand(profile: Profile): CommandPreview {
    const { tensorrt } = profile
    const image = tensorrt.dockerImage || DEFAULT_IMAGE
    const port = profile.port

    // TRT-LLM server — assumes engine already built
    // The serving path varies by TRT-LLM version; this uses the tritonserver path
    const enginePath = profile.localModelPath || `/engines/${profile.hfModelId.replace('/', '_')}`

    const dockerArgs = [
      'run', '--rm',
      '--name', `icc-trt-${profile.id.slice(0, 8)}`,
      '--runtime=nvidia',
      ...this.gpuArgs(profile),
      '-p', `${port}:8000`,
      '-p', `${port + 1}:8001`,
      '-p', `${port + 2}:8002`,
      '-v', `${this.normalizePath(enginePath)}:/engines`,
    ]

    if (tensorrt.cacheMount) {
      dockerArgs.push('-v', `${this.normalizePath(tensorrt.cacheMount)}:/cache`)
    }

    const settings = DatabaseService.getInstance().getSettings()
    if (settings.hfToken) {
      dockerArgs.push('-e', `HUGGING_FACE_HUB_TOKEN=${settings.hfToken}`)
    }

    for (const [k, v] of Object.entries(profile.envVars)) {
      dockerArgs.push('-e', `${k}=${v}`)
    }

    dockerArgs.push(image)

    // Triton server command
    const tritonArgs = [
      'tritonserver',
      '--model-repository=/engines',
      '--http-port=8000',
      '--grpc-port=8001',
      '--metrics-port=8002',
      '--log-verbose=1',
    ]

    if (tensorrt.tensorrtArgs) {
      tritonArgs.push(...tensorrt.tensorrtArgs.split(/\s+/).filter(Boolean))
    }

    const allArgs = [...dockerArgs, ...tritonArgs]
    const display = `docker ${allArgs.join(' ')}`

    return { command: 'docker', args: allArgs, env: {}, display }
  }

  async launch(profile: Profile): Promise<LaunchResult> {
    const pm = ProcessManager.getInstance()
    const { command, args, env } = this.buildCommand(profile)
    try {
      const result = await pm.launchProcess(profile.id, 'tensorrt', profile.port, command, args, env)
      return { ok: true, pid: result.pid }
    } catch (err) {
      return { ok: false, error: String(err instanceof Error ? err.message : err) }
    }
  }

  async stop(profile: Profile): Promise<{ ok: boolean; error?: string }> {
    try {
      await ProcessManager.getInstance().stop(profile.id)
      const docker = DockerService.getInstance()
      const name = `icc-trt-${profile.id.slice(0, 8)}`
      const cid = await docker.containerExists(name)
      if (cid) await docker.stopContainer(cid)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err instanceof Error ? err.message : err) }
    }
  }

  async restart(profile: Profile): Promise<{ ok: boolean; error?: string }> {
    await this.stop(profile)
    await new Promise((r) => setTimeout(r, 2000))
    return this.launch(profile)
  }

  async healthCheck(port: number): Promise<boolean> {
    try {
      const res = await fetch(`http://localhost:${port}/v2/health/ready`, { signal: AbortSignal.timeout(5000) })
      return res.ok
    } catch {
      return false
    }
  }

  async listModels(port: number): Promise<unknown[]> {
    try {
      const res = await fetch(`http://localhost:${port}/v2/models`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return []
      return await res.json() as unknown[]
    } catch {
      return []
    }
  }
}
