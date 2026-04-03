import { app, BrowserWindow, shell, ipcMain, nativeTheme } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerAllIPC } from './ipc/index'
import { DatabaseService } from './services/database'
import { ProcessManager } from './services/process-manager'

// Keep a global reference to prevent GC
let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  // Read stored window bounds
  const db = DatabaseService.getInstance()
  const settings = db.getSettings()
  const bounds = settings.windowBounds ?? { x: undefined, y: undefined, width: 1400, height: 900 }

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0D0D0D',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  nativeTheme.themeSource = 'dark'

  mainWindow.on('ready-to-show', () => {
    mainWindow!.show()
  })

  // Persist window bounds on move/resize
  const saveBounds = () => {
    if (!mainWindow) return
    const b = mainWindow.getBounds()
    db.setSettings({ windowBounds: b })
  }
  mainWindow.on('moved', saveBounds)
  mainWindow.on('resized', saveBounds)

  // Open external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Provide window control IPC
  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow?.maximize()
    }
  })
  ipcMain.on('window:close', () => mainWindow?.close())
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('dev.henri.inference-control-center')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  DatabaseService.getInstance().initialize()

  registerAllIPC(() => mainWindow)

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', async () => {
  // Gracefully stop any running engines before quit
  try {
    await ProcessManager.getInstance().stopAll()
  } catch {
    // best effort
  }
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', async (e) => {
  e.preventDefault()
  try {
    await ProcessManager.getInstance().stopAll()
  } catch {
    // best effort
  }
  app.exit(0)
})
