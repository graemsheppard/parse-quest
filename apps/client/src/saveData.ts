import { desktop } from './standalone'

/**
 * Everything the game keeps is in localStorage under parseQuest.*: the profile (characters and stash), the active
 * character, layouts, action bars, volume and so on. The desktop app also keeps a copy in a file on the computer; export and
 * import use the same JSON, so progress moves between the browser and the desktop app either way.
 */
const PREFIX = 'parseQuest.'
const FORMAT = 'parse-quest-save'
const PROFILE_KEY = 'parseQuest.profile'

interface SaveFile {
  format: typeof FORMAT
  savedAt: string
  keys: Record<string, string>
}

export function snapshot(): SaveFile {
  const keys: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(PREFIX)) keys[key] = localStorage.getItem(key) ?? ''
  }
  return { format: FORMAT, savedAt: new Date().toISOString(), keys }
}

/** Download the save as a file. */
export function exportData(): void {
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `parse-quest-save-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Checks that a file is a Parse Quest save; returns what is in it or the reason it is not. */
export function readSave(text: string): { ok: true; keys: Record<string, string>; characters: number } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'That file is not a Parse Quest save.' }
  }
  const file = parsed as Partial<SaveFile> | null
  if (!file || file.format !== FORMAT || !file.keys || typeof file.keys !== 'object') return { ok: false, error: 'That file is not a Parse Quest save.' }
  const keys: Record<string, string> = {}
  for (const [key, value] of Object.entries(file.keys)) {
    if (key.startsWith(PREFIX) && typeof value === 'string') keys[key] = value
  }
  let characters = 0
  try {
    const profile = JSON.parse(keys[PROFILE_KEY] ?? 'null') as { characters?: unknown[] } | null
    if (profile && !Array.isArray(profile.characters)) return { ok: false, error: 'The characters in that save look damaged.' }
    characters = profile?.characters?.length ?? 0
  } catch {
    return { ok: false, error: 'The characters in that save look damaged.' }
  }
  return { ok: true, keys, characters }
}

/** Replace everything saved here with the contents of a save, then reload the page so it starts from it. */
export function importData(keys: Record<string, string>): void {
  const stale: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(PREFIX)) stale.push(key)
  }
  for (const key of stale) localStorage.removeItem(key)
  for (const [key, value] of Object.entries(keys)) localStorage.setItem(key, value)
  flushToFile()
  window.location.reload()
}

// ---------------------------------------------------------------- the desktop app's file

let timer: number | undefined

/** Write the current save to the file at once (desktop app only). */
export function flushToFile(): void {
  if (!desktop) return
  window.clearTimeout(timer)
  timer = undefined
  desktop.saveData(JSON.stringify(snapshot()))
}

/**
 * In the desktop app, keep the file in step with the page: every change to a parseQuest.* value is written soon after, and
 * once more when the window closes. Run once, before anything reads or writes progress.
 */
export function keepFileInSync(): void {
  if (!desktop) return
  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(flushToFile, 300)
  }
  const proto = Storage.prototype
  const { setItem, removeItem, clear } = proto
  proto.setItem = function (key: string, value: string) {
    setItem.call(this, key, value)
    if (this === localStorage && key.startsWith(PREFIX)) schedule()
  }
  proto.removeItem = function (key: string) {
    removeItem.call(this, key)
    if (this === localStorage && key.startsWith(PREFIX)) schedule()
  }
  proto.clear = function () {
    clear.call(this)
    if (this === localStorage) schedule()
  }
  window.addEventListener('pagehide', flushToFile)
  window.addEventListener('beforeunload', flushToFile)
  // a first launch has no file yet: make it from whatever the page already holds
  schedule()
}
