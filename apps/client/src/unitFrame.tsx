import { iconUrl } from './abilityUi'
import type { UnitFrameLayout } from './uiLayout'

export interface Aura {
  id: string
  icon: string
  stacks?: number
  /** Time left, already formatted. */
  text?: string
  debuff?: boolean
  /** Shown when the aura is hovered. */
  tip?: { name: string; text: string }
}

interface Props {
  kind: 'player' | 'target'
  frame: UnitFrameLayout
  name: string
  level: string
  /** Class icon name, or 'boss' for the encounter portrait. */
  portrait: string
  /** Health bar fill (0-1) and optional text on it: [left, right]. */
  health: { fraction: number; text?: [string, string?] }
  /** Resource bar under the health bar; leave out for units without one. */
  power?: { fraction: number; text?: string; mana?: boolean }
  /** Player frame only: the spell being cast, shown under the plate. */
  cast?: { icon: string; name: string; progress: number; timeLeft: string }
  auras: Aura[]
  selected?: boolean
  onPointerDown?: (e: React.PointerEvent) => void
  onAuraHover?: (aura: Aura | null, el: HTMLElement) => void
}

/** Retail style unit frame: ringed portrait with a level badge, a name strip, a green health bar and a power bar, with the unit's auras underneath. Sizes are in em (1em = 1cqw x scale). */
// gradient is sized to the full bar so the fill reveals it left to right: the far end (max) is lightest
function barStyle(fraction: number): React.CSSProperties {
  const f = Math.max(0, Math.min(1, fraction))
  return { width: `${f * 100}%`, backgroundSize: `${f > 0 ? 100 / f : 100}% 100%` }
}

export function UnitFrame({ kind, frame, name, level, portrait, health, power, cast, auras, selected, onPointerDown, onAuraHover }: Props) {
  return (
    <div
      className={`unitFrame ${kind} ${selected ? 'selected' : ''} ${onPointerDown ? 'editable' : ''}`}
      style={{ left: `${frame.x}%`, top: `${frame.y}%`, fontSize: `${frame.scale}cqw` }}
      onPointerDown={onPointerDown}
    >
      <div className="ufMain">
        <div className="ufPlate">
          <div className="ufName">{name}</div>
          <div className="ufHealth">
            <span style={barStyle(health.fraction)} />
            {health.text && <em>{health.text[0]}</em>}
            {health.text?.[1] && <em className="right">{health.text[1]}</em>}
          </div>
          <div className={`ufPower ${power ? (power.mana ? 'mana' : 'rage') : ''}`}>
            {power && <span style={barStyle(power.fraction)} />}
            {power?.text && <em>{power.text}</em>}
          </div>
        </div>
        <div className="ufPortrait">
          <div className="ufFace">{portrait === 'boss' ? <span className="ufBossFace" /> : <img src={iconUrl(portrait, 'large')} alt="" draggable={false} />}</div>
          <b className="ufLevel">{level}</b>
        </div>
      </div>
      {kind === 'player' && (
        <div className={`ufCast ${cast ? 'on' : ''}`}>
          {cast && (
            <>
              <img src={iconUrl(cast.icon, 'medium')} alt="" draggable={false} />
              <div className="ufCastBar">
                <span style={{ width: `${Math.max(0, Math.min(1, cast.progress)) * 100}%` }} />
                <i style={{ left: `${Math.max(0, Math.min(1, cast.progress)) * 100}%` }} />
                <em>{cast.name}</em>
                <u>{cast.timeLeft}</u>
              </div>
            </>
          )}
        </div>
      )}
      <div className="ufAuras">
        {auras.map((a) => (
          <div key={a.id} className={`ufAura ${a.debuff ? 'debuff' : ''} ${a.id === 'heating_up' || a.id === 'hot_streak' ? a.id : ''}`} onMouseEnter={onAuraHover ? (e) => onAuraHover(a, e.currentTarget) : undefined} onMouseLeave={onAuraHover ? (e) => onAuraHover(null, e.currentTarget) : undefined}>
            <img src={iconUrl(a.icon, 'medium')} alt={a.id} draggable={false} />
            {(a.stacks ?? 1) > 1 && <b>{a.stacks}</b>}
            {a.text && <i>{a.text}</i>}
          </div>
        ))}
      </div>
    </div>
  )
}
