import { useState } from 'react'
import type { CharacterDto, ClassInfo } from '@parse-quest/shared'
import { api, type TalentData } from './api'
import { ClassSelect, type ClassChoice } from './classSelect'
import { GearScreen } from './gearScreen'
import { TalentPicker } from './talentPicker'

interface Props {
  classes: ClassInfo[]
  talents: Record<string, TalentData>
  onFinish: () => void
}

const STEPS = ['class', 'talents', 'gear'] as const
const STEP_LABELS = { class: 'Class', talents: 'Talents', gear: 'Gear' }

/** New character: class -> talents -> gear. The character is created on the server when talents are confirmed. */
export function CreateFlow({ classes, talents, onFinish }: Props) {
  const [step, setStep] = useState<'class' | 'talents' | 'gear'>('class')
  const [choice, setChoice] = useState<ClassChoice | null>(null)
  const [character, setCharacter] = useState<CharacterDto | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirmTalents = async (allocation: Record<string, number>) => {
    if (!choice) return
    setBusy(true)
    setError(null)
    try {
      const base = character ?? (await api.createCharacter(choice.name, choice.race, choice.classInfo.id))
      setCharacter(await api.setTalents(base.id, allocation))
      setStep('gear')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /** Abandoning a half-made character removes it again. */
  const cancel = async () => {
    if (character) await api.deleteCharacter(character.id).catch(() => undefined)
    onFinish()
  }

  const stepper = (
    <ol className="stepper">
      {STEPS.map((s, i) => (
        <li key={s} className={s === step ? 'current' : STEPS.indexOf(step) > i ? 'done' : ''}>
          <span>{i + 1}</span> {STEP_LABELS[s]}
        </li>
      ))}
    </ol>
  )

  if (step === 'class') {
    return (
      <>
      {stepper}
      <ClassSelect
          classes={classes}
          onContinue={(c) => {
            setChoice(c)
            setStep('talents')
          }}
        onCancel={onFinish}
        />
      </>
    )
  }
  if (step === 'talents') {
    return (
      <>
      {stepper}
      <TalentPicker
        data={talents[choice?.classInfo.id ?? 'warrior'] ?? talents.warrior}
        initial={character?.talents ?? {}}
        busy={busy}
        error={error}
        backLabel={character ? 'Cancel' : 'Back'}
        onBack={() => (character ? void cancel() : setStep('class'))}
        onConfirm={confirmTalents}
      />
      </>
    )
  }
  return (
    character && (
      <>
      {stepper}
      <GearScreen
        character={character}
        onChange={setCharacter}
        actions={[
          { label: 'Create character', primary: true, onClick: onFinish },
          { label: 'Back to talents', onClick: () => setStep('talents') },
          { label: 'Cancel', onClick: () => void cancel() },
        ]}
      />
      </>
    )
  )
}
