import { useState } from 'react'
import { classColorClass, specIcon } from './format'
import type { CharacterDto, Race } from '@parse-quest/shared'
import { api } from './api'
import { iconUrl } from './abilityUi'
import { raceLabel, averageItemLevel } from './format'

interface Props {
  characters: CharacterDto[]
  error: string | null
  onCreate: () => void
  races: readonly Race[]
  onUpdate: (c: CharacterDto) => void
  onFight: (id: string) => void
  onDelete: (character: CharacterDto) => void
}


/** One roster entry; the pencil turns its name and race into fields you can change in place. */
function CharacterCard({ c, races, onUpdate, onFight, onDelete }: { c: CharacterDto; races: readonly Race[]; onUpdate: (c: CharacterDto) => void; onFight: (id: string) => void; onDelete: (c: CharacterDto) => void }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(c.name)
  const [race, setRace] = useState<Race>(c.race)
  const [error, setError] = useState<string | null>(null)

  const begin = () => {
    setName(c.name)
    setRace(c.race)
    setError(null)
    setEditing(true)
  }
  const save = async () => {
    const next = name.trim()
    const changes: { name?: string; race?: Race } = {}
    if (next && next !== c.name) changes.name = next
    if (race !== c.race) changes.race = race
    if (Object.keys(changes).length > 0) {
      try {
        onUpdate(await api.updateCharacter(c.id, changes))
      } catch (e) {
        setError((e as Error).message)
        return
      }
    }
    setEditing(false)
  }
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') void save()
    if (e.key === 'Escape') setEditing(false)
  }

  return (
          <li
            className={`characterCard ${c.locked ? 'locked' : 'playable'} ${editing ? 'editing' : ''}`}
            role={editing ? undefined : 'button'}
            tabIndex={c.locked || editing ? -1 : 0}
            title={editing ? undefined : c.locked ? 'Already in a fight' : `Fight with ${c.name}`}
            onClick={() => !c.locked && !editing && onFight(c.id)}
            onKeyDown={(e) => {
              if (!editing && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                if (!c.locked) onFight(c.id)
              }
            }}
          >
            <img className="classIcon" src={iconUrl(specIcon(c.class), 'large')} alt="" />
            {editing ? (
              <div className="cardEdit" onClick={(e) => e.stopPropagation()}>
                <input className="cardName" value={name} maxLength={24} spellCheck={false} autoFocus aria-label="Character name" onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} onKeyDown={keys} />
                <select value={race} aria-label="Race" onChange={(e) => setRace(e.target.value as Race)} onKeyDown={keys}>
                  {races.map((r) => (
                    <option key={r} value={r}>
                      {raceLabel(r)}
                    </option>
                  ))}
                </select>
                {error && <span className="error">{error}</span>}
              </div>
            ) : (
            <div>
              <strong className={classColorClass(c.class)}>{c.name}</strong>
              <div className="muted">
                Level {c.level} {raceLabel(c.race)} {c.spec} {c.class}
              </div>
            </div>
            )}
            <div className="muted">
              ilvl {averageItemLevel(c)} · {c.class === 'mage' ? `${Math.round(c.derived.spellPower ?? 0)} SP` : `${Math.round(c.derived.attackPower)} AP`} · {c.derived.hitPercent.toFixed(1)}% hit · {c.talentPointsSpent} talent points
            </div>
            <div className="actions" onClick={(e) => e.stopPropagation()}>
              <button className="iconButton" aria-label={editing ? 'Save changes' : `Edit ${c.name}`} title={c.locked ? 'In a running fight' : editing ? 'Save' : 'Edit'} onClick={() => (editing ? void save() : begin())} disabled={c.locked}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {editing ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></>}
                </svg>
              </button>
              <button className="iconButton danger" aria-label={`Delete ${c.name}`} title={c.locked ? 'In a running fight' : 'Delete'} onClick={() => onDelete(c)} disabled={c.locked}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h16" />
                  <path d="M10 4h4" />
                  <path d="M6 7l1 13h10l1-13" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          </li>
  )
}

export function CharacterList({ characters, error, onCreate, races, onUpdate, onFight, onDelete }: Props) {
  return (
    <section className="panel wide">
      <div className="prepHead">
        <h2>Characters</h2>
        <span className="muted">{characters.length}</span>
      </div>
      {error && <p className="error">{error}</p>}
      <ul className="characterList">
        {characters.map((c) => (
          <CharacterCard key={c.id} c={c} races={races} onUpdate={onUpdate} onFight={onFight} onDelete={onDelete} />
        ))}
        <li>
          <button className="createSlot" onClick={onCreate}>
            <span>+</span> Create Character
          </button>
        </li>
      </ul>
    </section>
  )
}
