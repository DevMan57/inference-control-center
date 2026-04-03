import type { IpcAPI } from '../../../shared/ipc'

declare global {
  interface Window {
    api: IpcAPI
    electronWindow: {
      minimize(): void
      maximize(): void
      close(): void
      isMaximized(): Promise<boolean>
    }
  }
}

// Electron/Chromium CSS property extension
declare module 'react' {
  interface CSSProperties {
    WebkitAppRegion?: 'drag' | 'no-drag'
  }
}

export {}
