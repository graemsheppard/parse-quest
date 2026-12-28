/** What the desktop app's preload script hands the page (see apps/desktop/src/preload.cjs). */
interface DesktopBridge {
  standalone?: boolean
  saveData: (text: string) => boolean
  dataPath: string
  showDataFolder: () => void
}

const bridge = (window as unknown as { parseQuestDesktop?: DesktopBridge }).parseQuestDesktop

/** True inside the desktop app, where there is no server to share a room on. */
export const STANDALONE = Boolean(bridge?.standalone)

export const desktop = bridge
