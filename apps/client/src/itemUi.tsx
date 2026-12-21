import { useSyncExternalStore } from 'react'
import { SET_BONUSES, armorTypeOf, equipSlotsFor, metaRequirementText, professionName, type EquippedItemDto, type GearItem, type GearSlot, type GemInfo, type ProfessionId, type Stats } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'
import { Socket, gemBonusText } from './socketUi'
import { qualityColor, slotLabel, statFullName, statName } from './format'

interface IconProps {
  icon?: string
  quality?: number
  size?: number
  className?: string
}

/** Square item icon with a quality-coloured frame, as in the bags. */
export function ItemIcon({ icon, quality, size = 36, className = '' }: IconProps) {
  const src = iconUrl(icon, size > 40 ? 'large' : 'medium')
  return (
    <span className={`itemIcon ${className}`} style={{ width: size, height: size, borderColor: qualityColor(quality) }}>
      {src && <img src={src} alt="" draggable={false} />}
    </span>
  )
}

/** An item's name with its random enchantment after it, as in the game ("Planetary Band of the Wildfire"). */
export function itemTitle(item: Pick<GearItem, 'name' | 'suffixOptions'>, suffixId?: number): string {
  const suffix = suffixId !== undefined ? item.suffixOptions?.find((o) => o.id === suffixId)?.name : undefined
  return suffix ? `${item.name} ${suffix}` : item.name
}

// ---- holding Shift on an item tooltip swaps its stats for the difference from what you wear

let shiftHeld = false
const shiftListeners = new Set<() => void>()
function setShift(held: boolean) {
  if (held === shiftHeld) return
  shiftHeld = held
  shiftListeners.forEach((l) => l())
}
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => e.key === 'Shift' && setShift(true))
  window.addEventListener('keyup', (e) => e.key === 'Shift' && setShift(false))
  // pressed before the pointer arrived, or released while the window was elsewhere
  window.addEventListener('mousemove', (e) => setShift(e.shiftKey), { passive: true })
  window.addEventListener('blur', () => setShift(false))
}
const useShift = () =>
  useSyncExternalStore(
    (onChange) => {
      shiftListeners.add(onChange)
      return () => shiftListeners.delete(onChange)
    },
    () => shiftHeld,
  )

let wornGear: Partial<Record<GearSlot, EquippedItemDto>> | undefined
/** The gear the viewer's active character wears, which tooltips compare against while Shift is held. */
export const setWornGear = (gear: Partial<Record<GearSlot, EquippedItemDto>> | undefined) => {
  wornGear = gear
}

/** What an item would replace: the piece in its slot (of two rings or trinkets, the weaker one), or nothing when the slot is empty. */
function replacedBy(item: GearItem): { slotEmpty: boolean; worn?: EquippedItemDto } {
  const slots = equipSlotsFor(item.slot)
  const worn = slots.map((s) => wornGear?.[s]).filter((e): e is EquippedItemDto => !!e)
  if (worn.some((w) => w.item.id === item.id)) return { slotEmpty: false }
  if (worn.length < slots.length) return { slotEmpty: true }
  return { slotEmpty: false, worn: worn.reduce((a, b) => (b.item.itemLevel < a.item.itemLevel ? b : a)) }
}

/** The difference in stats, new minus worn, leaving armor out. */
function statDiff(next: Partial<Stats>, worn: Partial<Stats>): { key: keyof Stats; value: number }[] {
  const keys = new Set([...Object.keys(next), ...Object.keys(worn)]) as Set<keyof Stats>
  const rows: { key: keyof Stats; value: number }[] = []
  for (const key of keys) {
    if (key === 'armor') continue
    const value = Math.round(next[key] ?? 0) - Math.round(worn[key] ?? 0)
    if (value) rows.push({ key, value })
  }
  return rows
}

interface TooltipProps {
  item: GearItem
  /** When the item is equipped: total stats (suffix, gems, enchant, reforge) and the gems that are in it. */
  equipped?: EquippedItemDto
  gems?: Map<number, GemInfo>
  /** The viewer's professions, so a missing requirement shows in red. */
  professions?: ProfessionId[]
  /** How many pieces of this item's set the viewer wears, so active bonuses show green. */
  setCount?: number
  x: number
  y: number
}

const statLines = (stats: Partial<Stats>) =>
  (Object.entries(stats) as [keyof Stats, number][]).filter(([, v]) => v).map(([k, v]) => ({ key: k, text: `+${Math.round(v)} ${statFullName(k)}` }))

/** The stats the item itself carries: an equipped item's total minus what its gems, socket bonus and enchant add. */
function ownStats(item: GearItem, equipped: EquippedItemDto | undefined, gems: Map<number, GemInfo> | undefined): Partial<Stats> {
  if (!equipped) return item.stats
  const stats = { ...equipped.stats }
  const take = (extra: Partial<Stats>) => {
    for (const [k, v] of Object.entries(extra) as [keyof Stats, number][]) stats[k] = (stats[k] ?? 0) - v
  }
  for (const id of equipped.spec.gemIds ?? []) {
    const gem = id ? gems?.get(id) : undefined
    // an inactive meta gem was already left out of the total
    if (gem && !(gem.color === 'meta' && equipped.metaActive === false)) take(gem.stats)
  }
  if (equipped.socketBonusActive) take(item.socketBonus)
  if (equipped.enchant) take(equipped.enchant.stats)
  return stats
}

/** One tooltip for every item, wherever it is shown: the stash, loot, the gear picker and the paper doll. */
export function ItemTooltip({ item, equipped, gems, professions, setCount = 0, x, y }: TooltipProps) {
  const stats = statLines(ownStats(item, equipped, gems))
  const shift = useShift()
  const compare = shift ? replacedBy(item) : undefined
  const hasCompare = !!compare && (compare.slotEmpty || !!compare.worn)
  // a random enchantment item that is not equipped yet is compared once per version
  const versions = !equipped && item.suffixOptions && item.suffixOptions.length > 0 ? item.suffixOptions.map((o) => ({ label: o.name, stats: { ...item.stats, ...o.stats } as Partial<Stats> })) : [{ label: '', stats: ownStats(item, equipped, gems) }]
  const weapon = item.weapon
  const hasDamage = !!weapon && weapon.speed > 0
  const dps = weapon && hasDamage ? ((weapon.minDamage + weapon.maxDamage) / 2 / weapon.speed).toFixed(1) : null
  const left = Math.min(x, window.innerWidth - 320)
  const top = Math.max(8, Math.min(y, window.innerHeight - 420))
  const gemIds = equipped?.spec.gemIds ?? []
  const extraGems = gemIds.slice(item.sockets.length).filter((id): id is number => !!id)
  const bonus = statLines(item.socketBonus).map((s) => s.text).join(', ')
  return (
    <div className="tooltip itemTooltip" style={{ left, top }}>
      <div className="ttName" style={{ color: qualityColor(item.quality) }}>
        {itemTitle(item, equipped?.spec.randomSuffixId)}
      </div>
      {item.heroic && <div className="ttGreen">Heroic</div>}
      {equipped?.reforge && (
        <div className="ttGreen">
          Reforged ({statName(equipped.reforge.from)} → {statName(equipped.reforge.to)})
        </div>
      )}
      <div className="ttItemLevel">Item Level {item.itemLevel}</div>
      {item.requiredProfession && (
        <div className={professions && !professions.includes(item.requiredProfession) ? 'ttReq' : 'ttWhite'}>Requires {professionName(item.requiredProfession)}</div>
      )}
      <div className="ttLine">
        <span>{slotLabel(item.slot)}</span>
        <span>{weapon ? weapon.type.replace(/^./, (c) => c.toUpperCase()) : (armorTypeOf(item) ?? '').replace(/^./, (c) => c.toUpperCase())}</span>
      </div>
      {weapon && hasDamage && (
        <>
          <div className="ttLine">
            <span>
              {weapon.minDamage} - {weapon.maxDamage} Damage
            </span>
            <span>Speed {weapon.speed.toFixed(2)}</span>
          </div>
          <div className="ttWhite">({dps} damage per second)</div>
        </>
      )}
      {hasCompare && (
        <div className="ttDiff">
          <div className="ttMuted">{compare!.worn ? `Compared with ${itemTitle(compare!.worn.item, compare!.worn.spec.randomSuffixId)}` : 'Compared with an empty slot'}</div>
          {versions.map((v) => {
            const rows = statDiff(v.stats, compare!.worn?.baseStats ?? {})
            return (
              <div key={v.label}>
                {v.label && <div className="ttMuted">{v.label}</div>}
                {rows.length === 0 && <div className="ttMuted">No change in stats</div>}
                {rows.map((r) => (
                  <div key={r.key} className={r.value > 0 ? 'ttGreen' : 'ttRed'}>
                    {r.value > 0 ? '+' : '-'}{Math.abs(r.value)} {statFullName(r.key)}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      )}
      {!hasCompare && stats.map((s) => (
        <div key={s.key} className={equipped?.reforge?.to === s.key ? 'ttGreen' : 'ttWhite'}>
          {s.text}
          {equipped?.reforge?.to === s.key && ` (reforged from ${statName(equipped.reforge.from)})`}
        </div>
      ))}
      {(item.sockets.length > 0 || extraGems.length > 0) && (
        <div className="ttSockets">
          {item.sockets.map((color, i) => {
            const gem = gemIds[i] ? gems?.get(gemIds[i] as number) : undefined
            return (
              <div key={i} className="ttSocket">
                <Socket color={color} gem={gem} size={16} />
                {gem ? <span className="ttGreen">{gemBonusText(gem)}</span> : <span className="ttMuted">Empty {color} socket</span>}
              </div>
            )
          })}
          {extraGems.map((id, i) => {
            const gem = gems?.get(id)
            return (
              <div key={`x${i}`} className="ttSocket">
                <Socket color="prismatic" gem={gem} size={16} />
                <span className="ttGreen">{gem ? gemBonusText(gem) : ''}</span>
              </div>
            )
          })}
          {item.sockets.map((_, i) => {
            const gem = gemIds[i] ? gems?.get(gemIds[i] as number) : undefined
            return gem?.metaRequires?.map((r) => (
              <div key={`${i}${r.color}`} className={equipped?.metaActive === false ? 'ttReq' : 'ttMuted'}>
                {metaRequirementText(r)}
              </div>
            ))
          })}
          {item.sockets.length > 0 && <div className={equipped?.socketBonusActive ? 'ttGreen' : 'ttMuted'}>Socket Bonus: {bonus || 'none'}</div>}
        </div>
      )}
      {item.randomSuffixIds.length > 0 && <div className="ttRandom">{equipped?.spec.randomSuffixId !== undefined ? 'Random enchantment, change it in the gear editor' : 'Random enchantment'}</div>}
      {!hasCompare && !equipped && item.suffixOptions && item.suffixOptions.length > 0 && (
        <div className="ttSuffixes">
          <div className="ttMuted">You choose which version when you equip it</div>
          {item.suffixOptions.map((o) => (
            <div key={o.id} className="ttGreen">
              {o.name}: {statLines(o.stats).map((s) => s.text.replace(/^\+(\d+) (.*)$/, '+$1 $2')).join(', ')}
            </div>
          ))}
        </div>
      )}
      {item.effect && <div className="ttGreen">{item.effect.onUse ? 'Use' : 'Equip'}: {item.effect.description ?? item.effect.name}</div>}
      {item.setName && (
        <div className="ttSet">
          {item.setName}{SET_BONUSES[item.setName] ? ` (${setCount}/5)` : ''}
          {SET_BONUSES[item.setName]?.map((b) => (
            <div key={b.pieces} className={setCount >= b.pieces ? 'ttGreen' : 'ttMuted'}>
              ({b.pieces}) Set: {b.text}
            </div>
          ))}
        </div>
      )}
      {equipped?.enchant && <div className="ttGreen ttEnchant">Enchanted: {equipped.enchant.name}</div>}
    </div>
  )
}
