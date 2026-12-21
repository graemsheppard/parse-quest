// One-time move of progress saved under the old product name (rotationMaxxing.*) to parseQuest.*.
// Imported first in main.tsx so it runs before anything reads localStorage.
const OLD_PREFIX = 'rotationMaxxing.'
const NEW_PREFIX = 'parseQuest.'

try {
  const store = window.localStorage
  const oldKeys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key?.startsWith(OLD_PREFIX)) oldKeys.push(key)
  }
  for (const key of oldKeys) {
    const next = NEW_PREFIX + key.slice(OLD_PREFIX.length)
    if (store.getItem(next) === null) store.setItem(next, store.getItem(key) ?? '')
    store.removeItem(key)
  }
} catch {
  // storage unavailable (private mode etc.); nothing to migrate
}
