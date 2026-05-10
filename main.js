const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const { autoUpdater } = require('electron-updater')
const path = require('path')
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0a0a0f',
    icon: path.join(__dirname, '../public/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  return win
}

app.whenReady().then(() => {
  const win = createWindow()

  // Auto updater — only in production
  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify()

    autoUpdater.on('update-available', (info) => {
      win.webContents.send('update-available', info)
    })

    autoUpdater.on('update-downloaded', (info) => {
      win.webContents.send('update-downloaded', info)
    })

    autoUpdater.on('error', (err) => {
      console.error('Auto updater error:', err)
    })

    // Check for updates every 30 minutes
    setInterval(() => {
      autoUpdater.checkForUpdatesAndNotify()
    }, 30 * 60 * 1000)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// When user clicks "Restart & Install" from the app UI
ipcMain.on('restart-and-install', () => {
  autoUpdater.quitAndInstall()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
