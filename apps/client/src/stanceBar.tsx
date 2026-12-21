import type { SpellInfo } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'
import { BAR_HANDLE_CQW, STANCE_IDS, barHeightCqw, barWidthCqw, gapCqw, slotCqw, stanceShape, type StanceBarLayout } from './uiLayout'

interface Props {
  stance: StanceBarLayout
  spells: Map<string, SpellInfo>
  selected?: boolean
  duplicates?: Set<string>
  capturingIndex?: number | null
  onSlotClick?: (index: number) => void
  onPointerDown?: (e: React.PointerEvent) => void
  onHandlePointerDown?: (e: React.PointerEvent) => void
  onHover?: (spell: SpellInfo | null, key: string, el: HTMLElement) => void
}

/** The class bar: one button per stance. Its buttons are fixed by the class; only position, size and keybinds are customisable. */
export function StanceBar({ stance, spells, selected, duplicates, capturingIndex, onSlotClick, onPointerDown, onHandlePointerDown, onHover }: Props) {
  const shape = stanceShape(stance)
  return (
    <div
      className={`bar ${selected ? 'selected' : ''}`}
      style={{
        left: `${stance.x}%`,
        top: `${stance.y}%`,
        width: `${barWidthCqw(shape)}cqw`,
        height: `${barHeightCqw(shape)}cqw`,
        gridTemplateColumns: `repeat(${STANCE_IDS.length}, 1fr)`,
        gap: `${gapCqw(shape)}cqw`,
        ...({ '--slot': `${slotCqw(shape)}cqw` } as React.CSSProperties),
      }}
      onPointerDown={onPointerDown}
    >
      <div
        className={`barHandle ${onHandlePointerDown ? '' : 'fixed'}`}
        style={{ top: `-${BAR_HANDLE_CQW}cqw`, height: `${BAR_HANDLE_CQW - 0.2}cqw` }}
        onPointerDown={onHandlePointerDown}
      >
        Stances
      </div>
      {STANCE_IDS.map((id, i) => {
        const spell = spells.get(id)
        const key = stance.keybinds[i] ?? ''
        return (
          <div
            key={id}
            className={`barSlot ${onSlotClick ? 'clickable' : ''} ${key && duplicates?.has(key) ? 'conflict' : ''} ${capturingIndex === i ? 'capturing' : ''}`}
            onClick={() => onSlotClick?.(i)}
            style={{ height: `${slotCqw(shape)}cqw` }}
            onMouseEnter={(e) => onHover?.(spell ?? null, key, e.currentTarget)}
            onMouseLeave={(e) => onHover?.(null, key, e.currentTarget)}
          >
            {spell && <img className="slotIcon" src={iconUrl(spell.icon, 'medium')} alt={spell.name} draggable={false} />}
            <span className="slotKey">{capturingIndex === i ? '…' : key.replace('Shift+', '⇧')}</span>
          </div>
        )
      })}
    </div>
  )
}
