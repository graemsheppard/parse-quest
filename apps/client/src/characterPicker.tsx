import { useEffect, useState } from 'react'
import { classColorClass, classLabel, specIcon } from './format'
import type { CharacterDto } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'
import { averageItemLevel, raceLabel } from './format'

const subtitle = (c: CharacterDto) => `${raceLabel(c.race)} ${classLabel(c.class)} · ilvl ${averageItemLevel(c)}`

function CharacterRow({ character, selected, onPick }: { character: CharacterDto; selected?: boolean; onPick: () => void }) {
  return (
    <button className={`pickRow ${selected ? 'selected' : ''}`} onClick={onPick}>
      <img src={iconUrl(specIcon(character.class), 'medium')} alt="" />
      <span>
        <strong className={classColorClass(character.class)}>{character.name}</strong>
        <small>{subtitle(character)}</small>
      </span>
    </button>
  )
}

/** The side-menu character selector: shows the active character and drops down the rest. */
export function RailCharacter({ characters, activeId, onSelect }: { characters: CharacterDto[]; activeId: string | null; onSelect: (id: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const active = characters.find((c) => c.id === activeId)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [open])
  return (
    <div className="railSelect" onClick={(e) => e.stopPropagation()}>
      <button className="railChar" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Choose your character">
        <img src={iconUrl(specIcon(active?.class ?? 'warrior'), 'medium')} alt="" />
        <div>
          <strong className={active ? classColorClass(active.class) : undefined}>{active?.name ?? 'Select character'}</strong>
          <small>{active ? subtitle(active) : characters.length ? 'None selected' : 'Create one on Home'}</small>
        </div>
        <svg className="railCaret" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
      {open && characters.length > 0 && (
        <div className="railMenu">
          {active && (
            <button className="pickRow" onClick={() => { setOpen(false); onSelect(null) }}>
              <span>
                <strong>No character</strong>
                <small>Clear the selection</small>
              </span>
            </button>
          )}
          {characters.map((c) => (
            <CharacterRow
              key={c.id}
              character={c}
              selected={c.id === activeId}
              onPick={() => {
                setOpen(false)
                onSelect(c.id)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Shown when you head for singleplayer or multiplayer without a character picked. */
export function CharacterDialog({ characters, onPick, onCancel, onCreate }: { characters: CharacterDto[]; onPick: (id: string) => void; onCancel: () => void; onCreate: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
  return (
    <div className="pickBackdrop" onClick={onCancel}>
      <div className="pickDialog" role="dialog" aria-label="Choose a character" onClick={(e) => e.stopPropagation()}>
        <h2>Choose a character</h2>
        <p className="muted">Pick who you are playing as.</p>
        <div className="pickList">
          {characters.map((c) => (
            <CharacterRow key={c.id} character={c} onPick={() => onPick(c.id)} />
          ))}
          {characters.length === 0 && <p className="muted">You have no characters yet.</p>}
        </div>
        <div className="pickActions">
          <button className="primary" onClick={onCreate}>
            New character
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
