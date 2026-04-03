import type { Profile } from '../../shared/types'
import { BaseEngine, type CommandPreview, type LaunchResult } from './base'
import { ProcessManager } from '../services/process-manager'
import { DockerService } from '../services/docker'
import { DatabaseService } from '../services/database'

const DEFAULT_IMAGE = 'lmsysorg/sglang:latest'

export class SGLangEngine extends BaseEngine {
  readonly id = 'sglang'
  readonly name = 'SGLang'
  readonly requiresDocker = true
  readonly defaultDockerImage = DEFAULT_IMAGE

  buildCommand(profile: Profile): CommandPreview {
    const image = DEFAULT_IMAGE
    const { sglang } = profile
    const port = profile.port

    const modelRef = profile.sourceType === 'huggingface'
      ? profile.hfModelId
      : this.normalizePath(profile.localModelPath)

    const dockerArgs = [
      'run', '--rm',
      '--name', `icc-sglang-${profile.id.slice(0, 8)}`,
      '--runtime=nvidia',
      ...this.gpuArgs(profile),
      '-p', `${port}:30000`,
      '--ipc=host',
      '--shm-size', '16g',
    ]

    const settings = DatabaseService.getInstance().getSettings()
    if (settings.hfToken) {
      dockerArgs.push('-e', `HUGGING_FACE_HUB_TOKEN=${settings.hfToken}`)
    }

    for (const [k, v] of Object.entries(profile.envVars)) {
      dockerArgs.push('-e', `${k}=${v}`)
    }

    dockerArgs.push(image)

    const sglangCmdArgs = [
      'python3', '-m', 'sglang.launch_server',
      '--model-path', modelRef,
      '--port', '30000',
      '--host', '0.0.0.0',
      '--load-format', sglang.loadFormat,
    ]

    if (sglang.contextLength) {
      sglangCmdArgs.push('--context-length', String(sglang.contextLength))
    }
    if (sglang.trustRemoteCode) sglangCmdArgs.push('--trust-remote-code')
    if (sglang.chunkPrefillSize) {
      sglangCmdArgs.push('--chunked-prefill-size', String(sglang.chunkPrefillSize))
    }
    if (sglang.disableFlashInfer) sglangCmdArgs.push('--disable-flashinfer')
    if (sglang.extraArgs) {
      sglangCmdArgs.push(...sglang.extraArgs.split(/\s+/).filter(Boolean))
    }

    const allArgs = [...dockerArgs, ...sglangCmdArgs]
    const display = `docker ${allArgs.join(' ')}`

    return { command: 'docker', args: allArgs, env: {}, display }
  }

  async launch(profile: Profile): Promise<LaunchResult> {
    const pm = ProcessManager.getInstance()
    const { command, args, env } = this.buildCommand(profile)
    try {
      const result = await pm.launchProcess(profile.id, 'sglang', profile.port, command, args, env)
      return { ok: true, pid: result.pid }
    } catch (err) {
      return { ok: false, error: String(err instanceof Error ? err.message : err) }
    }
  }

  async stop(profile: Profile): Promise<{ ok: boolean; error?: string }> {
    try {
      await ProcessManager.getInstance().stop(profile.id)
      const docker = DockerService.getInstance()
      const name = `icc-sglang-${profile.id.slice(0, 8)}`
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
