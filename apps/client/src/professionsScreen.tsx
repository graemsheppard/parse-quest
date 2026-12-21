import { useState } from 'react'
import { MAX_PROFESSIONS, PROFESSIONS, professionInfo, type CharacterDto, type ProfessionId } from '@parse-quest/shared'
import { extrasApi } from './api'
import { iconUrl } from './abilityUi'

interface Props {
  character: CharacterDto
  onChange: (c: CharacterDto) => void
}

/** Pick up to two primary professions. Gear and gems that need a profession you drop are taken off. */
export function ProfessionsScreen({ character, onChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const chosen = character.professions

  const save = async (next: ProfessionId[]) => {
    setBusy(true)
    setError(null)
    try {
      const updated = await extrasApi.setProfessions(character.id, next)
      const lost = Object.keys(character.gear).length - Object.keys(updated.gear).length
      setNote(lost > 0 ? `${lost} item${lost > 1 ? 's' : ''} you were wearing needed a profession you no longer have and ${lost > 1 ? 'were' : 'was'} taken off.` : null)
      onChange(updated)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: ProfessionId) => {
    if (chosen.includes(id)) void save(chosen.filter((p) => p !== id))
    else if (chosen.length < MAX_PROFESSIONS) void save([...chosen, id])
  }

  return (
    <div className="professions">
      <div className="profChosen">
        {Array.from({ length: MAX_PROFESSIONS }, (_, i) => {
          const id = chosen[i]
          const info = id && professionInfo(id)
          return (
            <button key={i} className={`profSlot ${info ? 'filled' : ''}`} disabled={busy || !info} onClick={() => id && toggle(id)} title={info ? `Drop ${info.name}` : undefined}>
              {info ? <img src={iconUrl(info.icon, 'large')} alt="" draggable={false} /> : <span className="profPlus">+</span>}
              <span className="profSlotText">
                <small>{i === 0 ? 'First profession' : 'Second profession'}</small>
                <strong>{info ? info.name : 'Choose below'}</strong>
              </span>
              {info && (
                <svg className="profDrop" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              )}
            </button>
          )
        })}
      </div>
      {error && <p className="error">{error}</p>}
      {note && <p className="profNote">{note}</p>}
      <ul className="profGrid">
        {PROFESSIONS.map((p) => {
          const index = chosen.indexOf(p.id)
          const full = chosen.length >= MAX_PROFESSIONS && index < 0
          return (
            <li key={p.id}>
              <button className={`profCard ${index >= 0 ? 'selected' : ''} ${full ? 'full' : ''}`} disabled={busy || full} onClick={() => toggle(p.id)} aria-pressed={index >= 0}>
                <img src={iconUrl(p.icon, 'large')} alt="" draggable={false} />
                <span className="profText">
                  <strong>{p.name}</strong>
                  {p.perks.map((perk) => (
                    <span key={perk}>{perk}</span>
                  ))}
                </span>
                {index >= 0 && <i className="profBadge">{index + 1}</i>}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
