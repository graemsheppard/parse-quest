import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { exportData, importData, readSave } from './saveData'
import { getVolume, playAbilitySound, setVolume } from './sound'
import { desktop } from './standalone'

/** The settings dialog: the master volume of the ability sounds, and moving your progress in and out as a file. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [volume, setVolumeState] = useState(() => Math.round(getVolume() * 100))
  const fileInput = useRef<HTMLInputElement>(null)
  // a save picked for import waits here until you confirm it replaces what is saved now
  const [pending, setPending] = useState<{ name: string; keys: Record<string, string>; characters: number } | null>(null)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)
  const pick = async (file: File | undefined) => {
    if (!file) return
    const result = readSave(await file.text())
    if (!result.ok) return setMessage({ text: result.error, bad: true })
    setMessage(null)
    setPending({ name: file.name, keys: result.keys, characters: result.characters })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // rendered on the page body: the side rail is its own stacking context, which would keep the dialog behind the page
  return createPortal(
    <div className="pickBackdrop" onClick={onClose}>
      <div className="pickDialog" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <label className="settingsRow">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-label="Volume"
            onChange={(e) => {
              const v = Number(e.target.value)
              setVolumeState(v)
              setVolume(v / 100)
            }}
            // a sample once you let go, so you can hear where it sits
            onPointerUp={() => playAbilitySound('mortal_strike')}
            onKeyUp={() => playAbilitySound('mortal_strike')}
          />
          <b>{volume}%</b>
        </label>
        <h3 className="settingsHead">Your data</h3>
        {desktop && <p className="muted settingsPath">{desktop.dataPath}</p>}
        {pending ? (
          <div className="settingsConfirm">
            <p>
              Import {pending.name}? It has {pending.characters} {pending.characters === 1 ? 'character' : 'characters'} and <b>replaces everything saved here now</b>. Export first if you want to keep what you have.
            </p>
            <div className="pickActions">
              <button onClick={() => setPending(null)}>Cancel</button>
              <button className="primary" onClick={() => importData(pending.keys)}>Replace my data</button>
            </div>
          </div>
        ) : (
          <div className="settingsButtons">
            <button onClick={exportData}>Export data</button>
            <button onClick={() => fileInput.current?.click()}>Import data</button>
            {desktop && <button onClick={() => desktop?.showDataFolder()}>Show save file</button>}
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                void pick(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
        )}
        {message && <p className={message.bad ? 'error' : 'muted'}>{message.text}</p>}
        <div className="pickActions">
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
