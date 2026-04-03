import { exec } from 'child_process'
import { promisify } from 'util'
import type { DockerStatus, EngineAvailability } from '../../shared/types'

const execAsync = promisify(exec)

const ENGINE_IMAGES: Record<string, string> = {
  tensorrt: 'nvcr.io/nvidia/tritonserver',
  vllm: 'vllm/vllm-openai',
  sglang: 'lmsysorg/sglang'
}

export class DockerService {
  private static _instance: DockerService
  static getInstance(): DockerService {
    if (!DockerService._instance) {
      DockerService._instance = new DockerService()
    }
    return DockerService._instance
  }

  async getStatus(): Promise<DockerStatus> {
    try {
      const { stdout } = await execAsync('docker version --format "{{.Server.Version}}"', { timeout: 8000 })
      const version = stdout.trim()

      // Check NVIDIA runtime
      let nvidiaRuntime = false
      let nvidiaRuntimeError: string | undefined
      try {
        const { stdout: rtOut } = await execAsync(
          'docker run --rm --runtime=nvidia --gpus all nvidia/cuda:12.0.0-base-ubuntu22.04 nvidia-smi',
          { timeout: 20000 }
        )
        nvidiaRuntime = rtOut.includes('NVIDIA-SMI') || rtOut.includes('Driver Version')
      } catch (err) {
        nvidiaRuntimeError = String(err instanceof Error ? err.message : err).slice(0, 200)
        // Try alternate check
        try {
          await execAsync('docker info | findstr nvidia', { timeout: 5000 })
          nvidiaRuntime = true
          nvidiaRuntimeError = undefined
        } catch {
          // not available
        }
      }

      return { available: true, version, nvidiaRuntime, nvidiaRuntimeError }
    } catch (err) {
      return {
        available: false,
        error: String(err instanceof Error ? err.message : err).slice(0, 300),
        nvidiaRuntime: false
      }
    }
  }

  async getEngineAvailability(): Promise<EngineAvailability[]> {
    const dockerStatus = await this.getStatus()

    const results: EngineAvailability[] = []

    for (const [engineId, imageBase] of Object.entries(ENGINE_IMAGES)) {
      if (!dockerStatus.available) {
        results.push({
          engine: engineId as EngineAvailability['engine'],
          available: false,
          method: 'none',
          notes: 'Docker not available'
        })
        continue
      }

      // Check if any local image matches the base
      let imageAvailable = false
      let version: string | undefined
      try {
        const { stdout } = await execAsync(`docker images --format "{{.Repository}}:{{.Tag}}" ${imageBase}`, {
          timeout: 5000
        })
        const lines = stdout.trim().split('\n').filter(Boolean)
        imageAvailable = lines.length > 0
        if (lines.length > 0) {
          version = lines[0].split(':')[1] ?? 'latest'
        }
      } catch {
        // image check failed
      }

      results.push({
        engine: engineId as EngineAvailability['engine'],
        available: dockerStatus.available,
        method: 'docker',
        imageAvailable,
        version,
        notes: imageAvailable
          ? `Image ${imageBase}:${version} available locally`
          : `Image ${imageBase} not pulled yet — will pull on first launch`
      })
    }

    return results
  }

  async stopContainer(containerId: string): Promise<void> {
    await execAsync(`docker stop ${containerId}`, { timeout: 30000 })
  }

  async removeContainer(containerId: string): Promise<void> {
    await execAsync(`docker rm -f ${containerId}`, { timeout: 10000 })
  }

  async containerExists(name: string): Promise<string | null> {
    try {
      const { stdout } = await execAsync(
        `docker ps -a --filter "name=${name}" --format "{{.ID}}"`,
        { timeout: 5000 }
      )
      const id = stdout.trim()
      return id || null
    } catch {
      return null
    }
  }

  async pullImage(image: string, onProgress?: (line: string) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = exec(`docker pull ${image}`)
      child.stdout?.on('data', (d: string) => onProgress?.(d.toString()))
      child.stderr?.on('data', (d: string) => onProgress?.(d.toString()))
      child.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`docker pull exited with code ${code}`))
      })
    })
  }
}
