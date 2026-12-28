// The desktop app: starts the game server on this computer only, then shows the page in a window.
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

// The page keeps its progress in localStorage, which belongs to the address it was loaded from. So the address has to be the
// same every launch: a fixed port, and only if that is taken a nearby one (which would show a fresh, empty profile).
const FIRST_PORT = 47615
const PORT_TRIES = 20
const HOST = '127.0.0.1'

// progress is kept in this folder, so give it a plain name of its own (not the package name)
app.setPath('userData', path.join(app.getPath('appData'), 'Parse Quest'))

// The player's progress (characters, stash, layouts, settings) is saved to this file, outside the install, so installing a new
// version, or moving to another port, never loses it. The previous save is kept beside it as a backup.
const saveFile = path.join(app.getPath('userData'), 'saveData.json')

ipcMain.on('save:load', (event) => {
  try {
    event.returnValue = fs.existsSync(saveFile) ? fs.readFileSync(saveFile, 'utf8') : null
  } catch (error) {
    console.error('Could not read the save file', error)
    event.returnValue = null
  }
})
ipcMain.on('save:write', (event, text) => {
  try {
    fs.mkdirSync(path.dirname(saveFile), { recursive: true })
    // write beside it first, so a crash half way never leaves a broken save
    fs.writeFileSync(saveFile + '.tmp', text)
    if (fs.existsSync(saveFile)) fs.copyFileSync(saveFile, saveFile.replace(/\.json$/, '.backup.json'))
    fs.renameSync(saveFile + '.tmp', saveFile)
    event.returnValue = true
  } catch (error) {
    console.error('Could not write the save file', error)
    event.returnValue = false
  }
})
ipcMain.on('save:path', (event) => (event.returnValue = saveFile))
ipcMain.on('save:show', () => shell.showItemInFolder(saveFile))

// the game plays sounds without waiting for a click
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const packaged = app.isPackaged
const serverFile = path.join(__dirname, '..', 'build', 'server.cjs')
const clientDist = packaged ? path.join(process.resourcesPath, 'client') : path.join(__dirname, '..', '..', 'client', 'dist')

let mainWindow = null
let server = null

async function startGameServer() {
  const { startServer } = require(serverFile)
  for (let i = 0; i < PORT_TRIES; i++) {
    try {
      const started = await startServer({ port: FIRST_PORT + i, host: HOST, clientDist, soloOnly: true })
      server = started.server
      return started.port
    } catch (error) {
      if (error && error.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error(`No free port between ${FIRST_PORT} and ${FIRST_PORT + PORT_TRIES - 1}`)
}

function openWindow(port) {
  const origin = `http://${HOST}:${port}`
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0b0b0d',
    title: 'Parse Quest',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  mainWindow.once('ready-to-show', () => mainWindow.show())
  // links to other sites open in the browser, never inside the game window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(origin)) {
      event.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })
  mainWindow.on('closed', () => (mainWindow = null))
  mainWindow.loadURL(origin)
}

// a second launch brings the first window forward instead of starting another server
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    try {
      openWindow(await startGameServer())
    } catch (error) {
      dialog.showErrorBox('Parse Quest could not start', String(error && error.message ? error.message : error))
      app.quit()
    }
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => server && server.close())
}
