import { useState } from 'react'
import type { SpellInfo } from '@parse-quest/shared'
import { SpellTooltip, iconUrl } from './abilityUi'
import { MacroBook } from './macroPanel'

const TABS: { title: string; sections: SpellInfo['section'][] }[] = [
  { title: 'Arms', sections: ['arms'] },
  { title: 'Fire', sections: ['fire'] },
  { title: 'General', sections: ['general'] },
  { title: 'Racial & items', sections: ['racial', 'items'] },
]

export const DRAG_SPELL = 'application/x-rotation-spell'

interface Props {
  spells: SpellInfo[]
  /** When given, the book gets a Macros tab. */
  macros?: React.ComponentProps<typeof MacroBook>
}

/** WoW-style spellbook: tabs per section, two columns of draggable spell icons. */
export function Spellbook({ spells, macros }: Props) {
  const [tab, setTab] = useState(0)
  const [hover, setHover] = useState<{ spell: SpellInfo; x: number; y: number } | null>(null)
  const tabs = TABS.filter((t) => spells.some((s) => t.sections.includes(s.section)))
  const macroTab = tabs.length
  const showingMacros = !!macros && tab === macroTab
  const entries = spells.filter((s) => tabs[tab]?.sections.includes(s.section))

  return (
    <div className="spellbook">
      <div className="sbTitle">Spellbook</div>
      <div className="sbBody">
        {showingMacros && <MacroBook {...macros} />}
        {!showingMacros && <ul className="sbList">
          {entries.map((s) => (
            <li
              key={s.id}
              className="sbEntry"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_SPELL, s.id)
                e.dataTransfer.effectAllowed = 'copy'
                setHover(null)
              }}
              onMouseEnter={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setHover({ spell: s, x: r.left - 320, y: r.top })
              }}
              onMouseLeave={() => setHover(null)}
            >
              <img src={iconUrl(s.icon, 'medium')} alt="" draggable={false} />
              <div>
                <div className="sbName">{s.name}</div>
                <div className="sbSub">{s.cost ?? s.cooldown ?? s.cast}</div>
              </div>
            </li>
          ))}
        </ul>}
      </div>
      <div className="sbTabs">
        {tabs.map((t, i) => (
          <button key={t.title} className={i === tab ? 'selected' : ''} onClick={() => setTab(i)}>
            {t.title}
          </button>
        ))}
        {macros && (
          <button className={tab === macroTab ? 'selected' : ''} onClick={() => setTab(macroTab)}>
            Macros
          </button>
        )}
      </div>
      {hover && <SpellTooltip spell={hover.spell} x={hover.x} y={hover.y} />}
    </div>
  )
}
