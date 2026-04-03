import type { Profile } from '../../shared/types'
import { BaseEngine, type CommandPreview, type LaunchResult } from './base'
import { ProcessManager } from '../services/process-manager'
import { DockerService } from '../services/docker'
import { DatabaseService } from '../services/database'

const DEFAULT_IMAGE = 'vllm/vllm-openai:latest'

export class VLLMEngine extends BaseEngine {
  readonly id = 'vllm'
  readonly name = 'vLLM'
  readonly requiresDocker = true
  readonly defaultDockerImage = DEFAULT_IMAGE

  buildCommand(profile: Profile): CommandPreview {
    const image = DEFAULT_IMAGE
    const { vllm } = profile
    const port = profile.port

    const modelRef = profile.sourceType === 'huggingface'
      ? profile.hfModelId
      : this.normalizePath(profile.localModelPath)

    const dockerArgs = [
      'run', '--rm',
      '--name', `icc-vllm-${profile.id.slice(0, 8)}`,
      '--runtime=nvidia',
      ...this.gpuArgs(profile),
      '-p', `${port}:8000`,
      '-v', 'vllm-cache:/root/.cache/huggingface',
      '--ipc=host',
    ]

    // Pass HF token if set
    const settings = DatabaseService.getInstance().getSettings()
    if (settings.hfToken) {
      dockerArgs.push('-e', `HUGGING_FACE_HUB_TOKEN=${settings.hfToken}`)
    }

    // Extra env vars
    for (const [k, v] of Object.entries(profile.envVars)) {
      dockerArgs.push('-e', `${k}=${v}`)
    }

    dockerArgs.push(image)

    const vllmArgs = [
      '--model', modelRef,
      '--port', '8000',
      '--dtype', vllm.dtype,
      '--gpu-memory-utilization', String(vllm.gpuMemoryUtilization),
      '--tensor-parallel-size', String(vllm.tensorParallelSize),
    ]

    if (vllm.maxModelLen) vllmArgs.push('--max-model-len', String(vllm.maxModelLen))
    if (vllm.trustRemoteCode) vllmArgs.push('--trust-remote-code')
    if (vllm.quantization && vllm.quantization !== 'none') {
      vllmArgs.push('--quantization', vllm.quantization)
    }
    if (vllm.extraArgs) {
      vllmArgs.push(...vllm.extraArgs.split(/\s+/).filter(Boolean))
    }

    const allArgs = [...dockerArgs, ...vllmArgs]
    const display = `docker ${allArgs.join(' ')}`

    return { command: 'docker', args: allArgs, env: {}, display }
  }

  async launch(profile: Profile): Promise<LaunchResult> {
    const pm = ProcessManager.getInstance()
    const { command, args, env, display } = this.buildCommand(profile)
    try {
      const result = await pm.launchProcess(
        profile.id,
        'vllm',
        profile.port,
        command,
        args,
        env
      )
      return { ok: true, pid: result.pid }
    } catch (err) {
      return { ok: false, error: String(err instanceof Error ? err.message : err) }
    }
  }

  async stop(profile: Profile): Promise<{ ok: boolean; error?: string }> {
    try {
      await ProcessManager.getInstance().stop(profile.id)
      // Also stop container by name if it's still running
      const docker = DockerService.getInstance()
      const name = `icc-vllm-${profile.id.slice(0, 8)}`
      const cid = await docker.containerExists(name)
      if (cid) await docker.stopContainer(cid)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err instanceof Error ? err.message : err) }
    }
  }

  async restart(profile: Profile): Promise<{ ok: boolean; error?: string }> {
    await this.stop(profile)
    await new Promise((r) => setTimeout(r, 1000))
    return this.launch(profile)
  }

  async healthCheck(port: number): Promise<boolean> {
    try {
      const res = await fetch(`http://localhost:${port}/health`, { signal: AbortSignal.timeout(5000) })
      return res.ok
    } catch {
      return false
    }
  }

  async listModels(port: number): Promise<unknown[]> {
    try {
      const res = await fetch(`http://localhost:${port}/v1/models`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return []
      const data = await res.json() as { data?: unknown[] }
      return data.data ?? []
    } catch {
      return []
    }
  }
}
