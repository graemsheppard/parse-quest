import { useEffect, useState } from 'react'
import type { CharacterDto, ClassInfo } from '@parse-quest/shared'
import { api, type TalentData } from './api'
import { ExtrasScreen } from './extrasScreen'
import { GearScreen } from './gearScreen'
import { ProfessionsScreen } from './professionsScreen'
import { TalentPicker } from './talentPicker'

export type EditTab = 'talents' | 'gear' | 'glyphs' | 'consumables' | 'professions'

interface Props {
  characterId: string
  tab: EditTab
  classes: ClassInfo[]
  talents: Record<string, TalentData>
  onUpdate: (c: CharacterDto) => void
}

/** Edit everything about a character except its class. */
export function EditFlow({ characterId, tab, classes, talents, onUpdate }: Props) {
  const [character, setCharacter] = useState<CharacterDto | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .character(characterId)
      .then((c) => {
        setCharacter(c)
        onUpdate(c)
      })
      .catch((e: Error) => setError(e.message))
  }, [characterId])

  if (!character) return <p className={error ? 'error' : 'muted'}>{error ?? 'Loading…'}</p>
  const update = (c: CharacterDto) => {
    setCharacter(c)
    onUpdate(c)
  }

  const run = async (action: () => Promise<CharacterDto>) => {
    setBusy(true)
    setError(null)
    try {
      {
      const next = await action()
      setCharacter(next)
      onUpdate(next)
    }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {tab === 'talents' && (
        <TalentPicker
          key={JSON.stringify(character.talents)}
          data={talents[character.class] ?? talents.warrior}
          initial={character.talents}
          busy={busy}
          error={error}
          confirmLabel="Save talents"
          onConfirm={(a) => run(() => api.setTalents(character.id, a))}
        />
      )}

      {(tab === 'glyphs' || tab === 'consumables') && <ExtrasScreen character={character} onChange={update} section={tab} />}

      {tab === 'professions' && <ProfessionsScreen character={character} onChange={update} />}

      {tab === 'gear' && <GearScreen character={character} onChange={update} />}
    </>
  )
}
