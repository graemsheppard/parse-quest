import { useEffect, useMemo, useState } from 'react'
import { ALL_CLASSES, classesThatCanUse, ITEM_SLOTS, type AnyClassId, type GearItem, type StashDto, type StashItemDto } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'
import { stashApi } from './api'
import { slotLabel } from './format'
import { ItemIcon, ItemTooltip } from './itemUi'

type Hover = { item: GearItem; x: number; y: number }

export function StashScreen() {
  const [stash, setStash] = useState<StashDto | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [slot, setSlot] = useState('')
  const [wearer, setWearer] = useState<AnyClassId | null>(null)
  const [text, setText] = useState('')
  const [hover, setHover] = useState<Hover | null>(null)

  useEffect(() => {
    stashApi.list().then(setStash).catch((e: Error) => setError(e.message))
  }, [])

  const shown = useMemo(() => {
    const needle = text.trim().toLowerCase()
    return (stash?.items ?? [])
      .filter((s) => (!slot || s.item.slot === slot) && (!wearer || classesThatCanUse(s.item).includes(wearer)) && (!needle || s.item.name.toLowerCase().includes(needle)))
      .sort((a, b) => b.item.itemLevel - a.item.itemLevel || a.item.name.localeCompare(b.item.name))
  }, [stash, slot, wearer, text])

  const hoverProps = (s: StashItemDto) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect()
      setHover({ item: s.item, x: r.right + 8, y: r.top })
    },
    onMouseLeave: () => setHover(null),
  })

  return (
    <section className="stash">
      <div className="stashBar">
        <input className="search" placeholder="Search items…" value={text} onChange={(e) => setText(e.target.value)} />
        <select value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Slot">
          <option value="">All slots</option>
          {ITEM_SLOTS.map((s) => (
            <option key={s} value={s}>
              {slotLabel(s)}
            </option>
          ))}
        </select>
        <div className="classFilter" role="group" aria-label="Wearable by">
          {ALL_CLASSES.map((c) => (
            <button key={c.id} className={`classChip ${wearer === c.id ? 'active' : ''}`} title={`Wearable by ${c.name}`} aria-pressed={wearer === c.id} onClick={() => setWearer(wearer === c.id ? null : c.id)}>
              <img src={iconUrl(`classicon_${c.id}`, 'medium')} alt={c.name} draggable={false} />
            </button>
          ))}
        </div>
        <span className="muted stashCount">
          {stash ? `${shown.length} of ${stash.items.length} items` : ''}
        </span>
      </div>
      {error && <p className="error">{error}</p>}
      {!stash && !error && <p className="muted">Loading…</p>}
      {stash && shown.length === 0 && <p className="muted">Nothing matches.</p>}
      <ul className="stashGrid">
        {shown.map((s) => (
          <li key={s.id} className="stashCell" {...hoverProps(s)}>
            <ItemIcon icon={s.item.icon} quality={s.item.quality} size={52} />
            <span className="stashIlvl">{s.item.itemLevel}</span>
          </li>
        ))}
      </ul>
      {hover && <ItemTooltip item={hover.item} x={hover.x} y={hover.y} />}
    </section>
  )
}
