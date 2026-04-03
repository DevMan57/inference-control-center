import { spawn, type ChildProcess } from 'child_process'
import { BrowserWindow } from 'electron'
import { IPC } from '../../shared/ipc'
import type { RuntimeState, LogLine, EngineId } from '../../shared/types'

interface ManagedSession {
  profileId: string
  engineId: EngineId
  pid?: number
  containerId?: string
  port: number
  startedAt: string
  process?: ChildProcess
  logs: LogLine[]
  status: RuntimeState['status']
  lastStderr?: string
}

function dockerExitHint(code: number, stderr: string): string | null {
  const s = stderr.toLowerCase()
  if (code === 125) {
    if (s.includes('device') && s.includes('gpus')) return 'GPU argument error — check GPU indices in your profile (Runtime tab). Use "0" for single GPU.'
    if (s.includes('invalid argument')) return 'Docker rejected a flag. Check the command preview (CMD button) for malformed arguments.'
    return 'Docker failed to start the container (exit 125). Check the flags in the command preview.'
  }
  if (code === 126) return 'Docker permission error — is Docker Desktop running with correct privileges?'
  if (code === 127) return 'Docker command not found — is Docker Desktop installed and in PATH?'
  if (code === 1 && s.includes('cuda')) return 'CUDA error — check NVIDIA Container Toolkit is installed and the GPU is accessible.'
  if (code === 1 && s.includes('out of memory')) return 'GPU out of memory — reduce context window or GPU memory utilization in vLLM settings.'
  if (code === 1 && s.includes('model')) return 'Model loading failed — check the model ID is correct and you have access (HF token may be needed).'
  return null
}

export class ProcessManager {
  private static _instance: ProcessManager
  private sessions = new Map<string, ManagedSession>()
  private getWindow: (() => BrowserWindow | null) | null = null

  static getInstance(): ProcessManager {
    if (!ProcessManager._instance) {
      ProcessManager._instance = new ProcessManager()
    }
    return ProcessManager._instance
  }

  setWindowGetter(fn: () => BrowserWindow | null): void {
    this.getWindow = fn
  }

  private emit(channel: string, payload: unknown): void {
    const win = this.getWindow?.()
    win?.webContents.send(channel, payload)
  }

  private pushState(profileId: string): void {
    const session = this.sessions.get(profileId)
    const state: RuntimeState = session
      ? {
          profileId: session.profileId,
          engineId: session.engineId,
          status: session.status,
          port: session.port,
          endpointUrl: `http://localhost:${session.port}`,
          modelId: null,
          pid: session.pid ?? null,
          containerId: session.containerId ?? null,
          startedAt: session.startedAt,
          lastError: null,
          uptime: session.startedAt
            ? Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000)
            : null
        }
      : {
          profileId: null,
          engineId: null,
          status: 'stopped',
          port: null,
          endpointUrl: null,
          modelId: null,
          pid: null,
          containerId: null,
          startedAt: null,
          lastError: null,
          uptime: null
        }
    this.emit(IPC.RUNTIME_STATE_CHANGED, state)
  }

  private appendLog(profileId: string, level: LogLine['level'], msg: string): void {
    const session = this.sessions.get(profileId)
    if (!session) return
    const line: LogLine = { ts: Date.now(), level, msg }
    session.logs.push(line)
    // Keep last 5000 lines
    if (session.logs.length > 5000) session.logs.shift()
    this.emit(IPC.RUNTIME_LOG_LINE, line)
  }

  getLogs(profileId?: string): LogLine[] {
    if (profileId) {
      return this.sessions.get(profileId)?.logs ?? []
    }
    // Return logs from most recent session
    const sessions = [...this.sessions.values()]
    if (sessions.length === 0) return []
    return sessions[sessions.length - 1].logs
  }

  clearLogs(profileId?: string): void {
    if (profileId) {
      const s = this.sessions.get(profileId)
      if (s) s.logs = []
    } else {
      for (const s of this.sessions.values()) s.logs = []
    }
  }

  getStatus(): RuntimeState {
    const sessions = [...this.sessions.values()]
    if (sessions.length === 0) {
      return {
        profileId: null,
        engineId: null,
        status: 'stopped',
        port: null,
        endpointUrl: null,
        modelId: null,
        pid: null,
        containerId: null,
        startedAt: null,
        lastError: null,
        uptime: null
      }
    }
    const s = sessions[sessions.length - 1]
    return {
      profileId: s.profileId,
      engineId: s.engineId,
      status: s.status,
      port: s.port,
      endpointUrl: `http://localhost:${s.port}`,
      modelId: null,
      pid: s.pid ?? null,
      containerId: s.containerId ?? null,
      startedAt: s.startedAt,
      lastError: null,
      uptime: Math.floor((Date.now() - new Date(s.startedAt).getTime()) / 1000)
    }
  }

  /** Launch an arbitrary command as a managed session */
  async launchProcess(
    profileId: string,
    engineId: EngineId,
    port: number,
    command: string,
    args: string[],
    env: Record<string, string>
  ): Promise<{ pid?: number }> {
    // Stop existing session for this profile if any
    await this.stop(profileId)

    const session: ManagedSession = {
      profileId,
      engineId,
      port,
      startedAt: new Date().toISOString(),
      logs: [],
      status: 'starting'
    }
    this.sessions.set(profileId, session)
    this.pushState(profileId)
    this.appendLog(profileId, 'info', `[ICC] Launching: ${command} ${args.join(' ')}`)

    const proc = spawn(command, args, {
      env: { ...process.env, ...env },
      shell: true,
      windowsHide: true
    })

    session.process = proc
    session.pid = proc.pid

    proc.stdout?.on('data', (d: Buffer) => {
      for (const line of d.toString().split('\n').filter(Boolean)) {
        this.appendLog(profileId, 'stdout', line)
      }
    })
    proc.stderr?.on('data', (d: Buffer) => {
      const text = d.toString()
      session.lastStderr = (session.lastStderr ?? '') + text
      for (const line of text.split('\n').filter(Boolean)) {
        this.appendLog(profileId, 'stderr', line)
      }
    })

    proc.on('error', (err) => {
      session.status = 'error'
      this.appendLog(profileId, 'error', `[ICC] Process error: ${err.message}`)
      this.pushState(profileId)
    })

    proc.on('close', (code) => {
      session.status = code === 0 ? 'stopped' : 'error'
      this.appendLog(profileId, 'info', `[ICC] Process exited with code ${code}`)
      if (code !== 0 && code !== null) {
        const hint = dockerExitHint(code, session.lastStderr ?? '')
        if (hint) this.appendLog(profileId, 'error', `[ICC] ${hint}`)
      }
      this.pushState(profileId)
    })

    // After short delay, assume started
    await new Promise((r) => setTimeout(r, 1500))
    if (session.status === 'starting') {
      session.status = 'running'
      this.pushState(profileId)
    }

    return { pid: proc.pid }
  }

  /** Track a Docker container as a managed session */
  trackContainer(
    profileId: string,
    engineId: EngineId,
    port: number,
    containerId: string
  ): void {
    const existing = this.sessions.get(profileId)
    if (existing) {
      existing.containerId = containerId
      existing.status = 'running'
      this.pushState(profileId)
    } else {
      const session: ManagedSession = {
        profileId,
        engineId,
        port,
        startedAt: new Date().toISOString(),
        containerId,
        logs: [],
        status: 'running'
      }
      this.sessions.set(profileId, session)
      this.pushState(profileId)
    }
  }

  async stop(profileId: string): Promise<void> {
    const session = this.sessions.get(profileId)
    if (!session) return

    session.status = 'stopping'
    this.pushState(profileId)
    this.appendLog(profileId, 'info', '[ICC] Stopping...')

    if (session.process && !session.process.killed) {
      session.process.kill('SIGTERM')
      await new Promise((r) => setTimeout(r, 2000))
      if (!session.process.killed) session.process.kill('SIGKILL')
    }

    session.status = 'stopped'
    this.pushState(profileId)
    this.appendLog(profileId, 'info', '[ICC] Stopped')
    this.sessions.delete(profileId)
  }

  async stopAll(): Promise<void> {
    const ids = [...this.sessions.keys()]
    await Promise.allSettled(ids.map((id) => this.stop(id)))
  }

  isRunning(profileId: string): boolean {
    return this.sessions.get(profileId)?.status === 'running'
  }
}
