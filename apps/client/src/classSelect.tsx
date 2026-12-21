import { useState } from 'react'
import { iconUrl } from './abilityUi'
import { RACES, type ClassInfo, type Race } from '@parse-quest/shared'

export interface ClassChoice {
  classInfo: ClassInfo
  name: string
  race: Race
}

const label = (text: string) => text.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

interface Props {
  classes: ClassInfo[]
  onContinue: (choice: ClassChoice) => void
  onCancel?: () => void
}

export function ClassSelect({ classes, onContinue, onCancel }: Props) {
  const [selected, setSelected] = useState<ClassInfo | null>(classes.length === 1 ? classes[0] : null)
  const pick = (c: ClassInfo) => {
    setSelected(c)
    if (!c.races.includes(race)) setRace(c.races[0])
  }
  const [name, setName] = useState('')
  const [race, setRace] = useState<Race>('orc')
  const races = selected ? selected.races : RACES
  const ready = selected !== null && name.trim().length > 0

  return (
    <section className="panel classSelect">
      <h2>Choose your class</h2>
      <p className="muted classHint">Your specialization is decided by the first talent tree you spend a point in.</p>
      <div className="classGrid">
        {classes.map((c) => (
          <button key={c.id} className={`classCard ${selected?.id === c.id ? 'selected' : ''}`} onClick={() => pick(c)}>
            <img className="classIcon" src={iconUrl(`classicon_${c.id}`, 'large')} alt="" />
            <strong className={`class${c.name}`}>{c.name}</strong>
          </button>
        ))}
      </div>

      <div className="fields classFields">
        <label>
          Name
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Character name" />
        </label>
        <label>
          Race
          <select value={race} onChange={(e) => setRace(e.target.value as Race)}>
            {races.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="actions classActions">
        {onCancel && <button onClick={onCancel}>Cancel</button>}
        <button className="primary" disabled={!ready} onClick={() => selected && onContinue({ classInfo: selected, name: name.trim(), race })}>
          Continue to talents
        </button>
      </div>
    </section>
  )
}
