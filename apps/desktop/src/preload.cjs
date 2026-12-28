// Runs in the game window before the page does: puts the saved progress (kept in a file on this computer) into the page's
// storage, and hands the page a way to save it back. The file, not the browser storage, is the real copy.
const { contextBridge, ipcRenderer } = require('electron')

const PREFIX = 'parseQuest.'

try {
  const raw = ipcRenderer.sendSync('save:load')
  if (raw) {
    const keys = JSON.parse(raw).keys
    if (keys && typeof keys === 'object') {
      const stale = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith(PREFIX)) stale.push(key)
      }
      for (const key of stale) localStorage.removeItem(key)
      for (const [key, value] of Object.entries(keys)) if (key.startsWith(PREFIX) && typeof value === 'string') localStorage.setItem(key, value)
    }
  }
} catch (error) {
  console.error('Could not load the saved progress', error)
}

contextBridge.exposeInMainWorld('parseQuestDesktop', {
  standalone: true,
  /** Write the whole save (a JSON string) to the file; returns once it is on disk. */
  saveData: (text) => ipcRenderer.sendSync('save:write', String(text)),
  /** Where the save file is. */
  dataPath: ipcRenderer.sendSync('save:path'),
  showDataFolder: () => ipcRenderer.send('save:show'),
})
