import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getVolume, playAbilitySound, setVolume } from './sound'

/** The settings dialog: for now, the master volume of the ability sounds. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [volume, setVolumeState] = useState(() => Math.round(getVolume() * 100))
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
        <div className="pickActions">
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
