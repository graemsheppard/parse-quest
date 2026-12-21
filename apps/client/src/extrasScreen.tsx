import { useEffect, useState } from 'react'
import { type CharacterDto, type ConsumableInfo, type ConsumableKind, type ConsumableSelection, type GlyphId, type Stats } from '@parse-quest/shared'
import { extrasApi } from './api'
import { iconUrl } from './abilityUi'
import { statText } from './format'
import { GlyphBoard } from './glyphBoard'
import { ItemIcon } from './itemUi'


interface Props {
  character: CharacterDto
  onChange: (c: CharacterDto) => void
  section: 'glyphs' | 'consumables'
}

export function ExtrasScreen({ character, onChange, section }: Props) {
  const [lists, setLists] = useState<Partial<Record<ConsumableKind, ConsumableInfo[]>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sel = character.consumables

  useEffect(() => {
    const kinds: ConsumableKind[] = ['flask', 'elixir', 'food', 'potion']
    Promise.all(kinds.map((k) => extrasApi.consumables(k)))
      .then((results) => setLists(Object.fromEntries(kinds.map((k, i) => [k, [...results[i]].sort((a, b) => a.name.localeCompare(b.name))]))))
      .catch((e: Error) => setError(e.message))
  }, [])

  const run = async (action: () => Promise<CharacterDto>) => {
    setBusy(true)
    setError(null)
    try {
      onChange(await action())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const setSelection = (patch: Partial<ConsumableSelection>) => run(() => extrasApi.setConsumables(character.id, { ...sel, ...patch }))

  const picker = (label: string, kind: ConsumableKind, value: number | undefined, apply: (id: number | undefined) => void, disabled = false) => {
    const chosen = lists[kind]?.find((c) => c.id === value)
    return (
      <label className="extraField">
        {label}
        <span className="selectRow">
          {chosen && <ItemIcon icon={chosen.icon} quality={2} size={28} />}
          <select value={value ?? ''} disabled={busy || disabled} onChange={(e) => apply(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">None</option>
            {lists[kind]?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {statText(c.stats as Partial<Stats>) ? ` (${statText(c.stats as Partial<Stats>)})` : ''}
              </option>
            ))}
          </select>
        </span>
      </label>
    )
  }

  const elixirs = sel.elixirs ?? []
  const setElixir = (index: number, id: number | undefined) => {
    const next = [...elixirs]
    if (id === undefined) next.splice(index, 1)
    else next[index] = id
    setSelection({ elixirs: [...new Set(next)] })
  }

  return (
    <section className="extras">
      {section === 'glyphs' && (
        <>
          <GlyphBoard wowClass={character.class} slots={character.glyphSlots} busy={busy} onChange={(glyphs) => run(() => extrasApi.setGlyphs(character.id, glyphs))} />
          {error && <p className="error">{error}</p>}
        </>
      )}

      {section === 'consumables' && (
      <div className="frame">
        <h3>Consumables</h3>
        <div className="extraGrid">
          {picker('Flask', 'flask', sel.flask, (id) => setSelection({ flask: id }))}
          {picker('Battle elixir', 'elixir', elixirs[0], (id) => setElixir(0, id), !!sel.flask)}
          {picker('Guardian elixir', 'elixir', elixirs[1], (id) => setElixir(1, id), !!sel.flask || elixirs.length < 1)}
          {picker('Food', 'food', sel.food, (id) => setSelection({ food: id }))}
          {picker('Combat potion', 'potion', sel.potion, (id) => setSelection({ potion: id }))}
          {picker('Pre-pull potion', 'potion', sel.prepot, (id) => setSelection({ prepot: id }))}
        </div>
        <p className="muted">A flask replaces elixirs. The pre-pull potion is drunk 1 second before the pull; the combat potion is used during the fight.</p>
        {error && <p className="error">{error}</p>}
      </div>
      )}
    </section>
  )
}
