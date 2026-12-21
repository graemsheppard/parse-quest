import type { AbilityInfo, SpellInfo } from '@parse-quest/shared'

export const iconUrl = (icon: string | undefined, size: 'small' | 'medium' | 'large' = 'medium') =>
  icon ? `https://wow.zamimg.com/images/wow/icons/${size}/${icon}.jpg` : undefined

const seconds = (ms: number) => `${ms % 1000 === 0 ? ms / 1000 : (ms / 1000).toFixed(1)} sec`

/** "20 Rage", "Instant", "6 sec cooldown" lines like the in-game tooltip. */
export function abilityMeta(a: AbilityInfo): { cost?: string; cast: string; cooldown?: string } {
  return {
    cost: a.rageCost > 0 ? `${a.rageCost} Rage` : undefined,
    cast: a.castTimeMs > 0 ? `${seconds(a.castTimeMs)} cast` : 'Instant',
    cooldown: a.cooldownMs > 0 ? `${a.cooldownMs >= 60000 ? `${a.cooldownMs / 60000} min` : seconds(a.cooldownMs)} cooldown` : undefined,
  }
}

export function AbilityTooltip({ ability, x, y, keybind }: { ability: AbilityInfo; x: number; y: number; keybind?: string }) {
  const meta = abilityMeta(ability)
  return (
    <div className="tooltip abilityTooltip" style={{ left: Math.min(x, window.innerWidth - 330), top: Math.max(8, Math.min(y, window.innerHeight - 220)) }}>
      <div className="ttHead">
        <span className="ttName">{ability.name}</span>
        {keybind && <span className="ttKey">({keybind})</span>}
      </div>
      <div className="ttLine">
        <span>{meta.cost ?? ''}</span>
        <span>{meta.cast}</span>
      </div>
      {meta.cooldown && <div className="ttLine"><span /> <span>{meta.cooldown}</span></div>}
      <p>{ability.description}</p>
    </div>
  )
}

export function MacroTooltip({ name, body, x, y, keybind }: { name: string; body: string; x: number; y: number; keybind?: string }) {
  return (
    <div className="tooltip abilityTooltip" style={{ left: Math.min(x, window.innerWidth - 330), top: Math.max(8, Math.min(y, window.innerHeight - 220)) }}>
      <div className="ttHead">
        <span className="ttName">{name}</span>
        {keybind && <span className="ttKey">({keybind})</span>}
      </div>
      <p className="ttMacro">{body}</p>
    </div>
  )
}

export function SpellTooltip({ spell, x, y, keybind }: { spell: SpellInfo; x: number; y: number; keybind?: string }) {
  return (
    <div className="tooltip abilityTooltip" style={{ left: Math.min(x, window.innerWidth - 330), top: Math.max(8, Math.min(y, window.innerHeight - 260)) }}>
      <div className="ttHead">
        <span className="ttName">{spell.name}</span>
        {keybind && <span className="ttKey">({keybind})</span>}
      </div>
      {(spell.cost || spell.range) && (
        <div className="ttLine">
          <span>{spell.cost ?? ''}</span>
          <span>{spell.range ?? ''}</span>
        </div>
      )}
      <div className="ttLine">
        <span>{spell.cast === 'Instant' ? 'Instant' : `${spell.cast} cast`}</span>
        <span>{spell.cooldown ? `${spell.cooldown} cooldown` : ''}</span>
      </div>
      {spell.requires && <div className="ttReq">{spell.requires}</div>}
      <p>{spell.description}</p>
    </div>
  )
}
