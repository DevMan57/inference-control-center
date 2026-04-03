import type { Profile, RuntimeState } from '../../shared/types'

export interface CommandPreview {
  command: string
  args: string[]
  env: Record<string, string>
  display: string  // full single string for UI display/copy
}

export interface LaunchResult {
  ok: boolean
  error?: string
  pid?: number
  containerId?: string
}

export abstract class BaseEngine {
  abstract readonly id: string
  abstract readonly name: string
  abstract readonly requiresDocker: boolean
  abstract readonly defaultDockerImage: string

  abstract buildCommand(profile: Profile): CommandPreview
  abstract launch(profile: Profile): Promise<LaunchResult>
  abstract stop(profile: Profile): Promise<{ ok: boolean; error?: string }>
  abstract restart(profile: Profile): Promise<{ ok: boolean; error?: string }>
  abstract healthCheck(port: number): Promise<boolean>
  abstract listModels(port: number): Promise<unknown[]>

  protected normalizePath(p: string): string {
    // On Windows, Docker needs paths in /mnt/... or C:\ format depending on context
    // For WSL-mounted paths we convert; for native Docker on Windows we keep as-is
    return p.replace(/\\/g, '/')
  }

  protected gpuArgs(profile: Profile): string[] {
    if (profile.gpuIndices.length === 0) return ['--gpus', 'all']
    return ['--gpus', `device=${profile.gpuIndices.join(',')}`]
  }

  async getStatus(): Promise<RuntimeState['status']> {
    return 'unknown'
  }
}
