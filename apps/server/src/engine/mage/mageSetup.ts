import { enchantProcsFor, type EnchantProc } from './mageEnchants'
import {
  RATING_PER,
  emptyStats,
  type ConsumableSelection,
  type GearSet,
  type GlyphId,
  type ItemEffectInfo,
  type Race,
  type Stats,
  type TalentAllocation,
} from '@parse-quest/shared'
import { hasEnchantId } from '@parse-quest/shared'
import { ITEMS_BY_ID } from '../../data/catalog'
import { resolveConsumables, type ResolvedConsumables } from '../../data/consumables'
import { equippedItems, hasCritMeta, setPieceCounts, sumGearStats } from '../../data/gearStats'
import {
  COMBAT_MP5_OF_BASE_MANA,
  MAGE_BASE,
  MAGE_CRIT_MULTIPLIER,
  MAGE_RACE_OFFSETS,
  MANA_PER_INTELLECT,
  META_CRIT_BONUS,
  SPELL_CRIT_PER_INTELLECT,
} from './mageConstants'

/** Raid buffs and debuffs a mage fights with (the wowsims "full buffs" configuration, minus Bloodlust, which this game leaves out). */
export interface MageRaidEnvironment {
  /** Blessing of Kings. */
  statMultiplier: number
  /** Demonic Pact (the strongest of the spell power buffs). */
  spellPowerMultiplier: number
  /** Elemental Oath. */
  critPercentBuff: number
  /** Moonkin Form / Shadowform. */
  spellHasteMultiplier: number
  /** Arcane Brilliance. */
  manaBuff: number
  /** Power Word: Fortitude. */
  staminaBuff: number
  /** Mana Spring Totem. */
  mp5Buff: number
  /** Critical Mass and friends on the target. */
  critPercentDebuff: number
  /** Curse of the Elements / Earth and Moon: spell damage taken. */
  spellDamageTaken: number
  /** Communion: all damage dealt. */
  damageDealtMultiplier: number
  bloodlust: boolean
}

export const MAGE_FULL_RAID: MageRaidEnvironment = {
  statMultiplier: 1.05,
  spellPowerMultiplier: 1.1,
  critPercentBuff: 5,
  spellHasteMultiplier: 1.05,
  manaBuff: 2126,
  staminaBuff: 585,
  mp5Buff: 326,
  critPercentDebuff: 5,
  spellDamageTaken: 1.08,
  damageDealtMultiplier: 1.03,
  bloodlust: false,
}

export interface MageTrinket {
  itemId: number
  slot: 'trinket1' | 'trinket2' | 'mainHand'
  effect: ItemEffectInfo
}

export interface MageSetup {
  race: Race
  gear: GearSet
  talents: TalentAllocation
  glyphs: string[]
  consumables: ResolvedConsumables
  env: MageRaidEnvironment
  /** Final stats with raid buffs and consumables (no temporary procs). */
  stats: Stats
  spellCritPercent: number
  spellHitPercent: number
  hasteRating: number
  masteryRating: number
  maxMana: number
  mp5: number
  critMultiplier: number
  hasMeta: boolean
  sets: Map<string, number>
  trinkets: MageTrinket[]
  /** Glove tinkers (Engineering): an on-use boost. */
  synapseSprings: boolean
  hyperspeed: boolean
  /** Weapon and cloak enchants that proc on spell hits. */
  enchantProcs: EnchantProc[]
  /** Pieces needed to recompute stats when temporary stat buffs change. */
  base: { intellectPre: number; intellectMultiplier: number; flatSpellPower: number; flatCritPercent: number }
}

export function computeMageSetup(
  race: Race,
  gear: GearSet,
  talents: TalentAllocation,
  glyphs: string[] = [],
  consumableSelection: ConsumableSelection = {},
  env: MageRaidEnvironment = MAGE_FULL_RAID,
): MageSetup {
  const consumables = resolveConsumables(consumableSelection)
  const constant = [...consumables.elixirs, ...(consumables.food ? [consumables.food] : [])]
  const sum = (key: 'intellect' | 'spirit' | 'spellPower' | 'hitRating' | 'critRating' | 'hasteRating' | 'masteryRating' | 'mainStat' | 'stamina') =>
    constant.reduce((t, c) => t + (c.stats[key] ?? 0), 0)
  const gearStats = sumGearStats(gear)
  const offsets = MAGE_RACE_OFFSETS[race] ?? MAGE_RACE_OFFSETS.human!
  const hasMeta = hasCritMeta(gear)

  // Mage Armor Specialization: +5% Intellect while every armor piece is cloth
  const armorSlots = ['head', 'shoulder', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet'] as const
  const equipped = equippedItems(gear)
  const allCloth = armorSlots.every((slot) => equipped.some((e) => e.slot === slot))
  const intellectMultiplier = env.statMultiplier * (allCloth ? 1.05 : 1)

  const intellectPre = MAGE_BASE.intellect + offsets.intellect + gearStats.intellect + sum('intellect') + sum('mainStat')
  const spiritPre = MAGE_BASE.spirit + offsets.spirit + gearStats.spirit + sum('spirit')
  const staminaPre = MAGE_BASE.stamina + offsets.stamina + gearStats.stamina + env.staminaBuff + sum('stamina')

  const stats = emptyStats()
  stats.intellect = intellectPre * intellectMultiplier
  stats.spirit = spiritPre
  stats.stamina = staminaPre * env.statMultiplier
  stats.hitRating = gearStats.hitRating + sum('hitRating')
  stats.critRating = gearStats.critRating + sum('critRating')
  stats.hasteRating = gearStats.hasteRating + sum('hasteRating')
  stats.masteryRating = gearStats.masteryRating + sum('masteryRating')
  const flatSpellPower = gearStats.spellPower + sum('spellPower') - 10
  stats.spellPower = (flatSpellPower + stats.intellect) * env.spellPowerMultiplier
  stats.armor = gearStats.armor

  const flatCritPercent = MAGE_BASE.spellCritPercent + env.critPercentBuff
  const spellCritPercent = flatCritPercent + stats.critRating / RATING_PER.critPercent + stats.intellect * SPELL_CRIT_PER_INTELLECT
  const spellHitPercent = stats.hitRating / RATING_PER.spellHitPercent
  const maxMana = MAGE_BASE.mana + 20 - 15 * 20 + stats.intellect * MANA_PER_INTELLECT + env.manaBuff

  const trinkets: MageTrinket[] = []
  for (const slot of ['trinket1', 'trinket2', 'mainHand'] as const) {
    const spec = gear[slot]
    const effect = spec ? ITEMS_BY_ID.get(spec.itemId)?.effect : undefined
    if (spec && effect) trinkets.push({ itemId: spec.itemId, slot, effect })
  }

  return {
    race,
    gear,
    talents,
    glyphs,
    consumables,
    env,
    stats,
    spellCritPercent,
    spellHitPercent,
    hasteRating: stats.hasteRating,
    masteryRating: stats.masteryRating,
    maxMana,
    mp5: MAGE_BASE.mana * COMBAT_MP5_OF_BASE_MANA + env.mp5Buff,
    critMultiplier: MAGE_CRIT_MULTIPLIER * (hasMeta ? META_CRIT_BONUS : 1),
    hasMeta,
    sets: setPieceCounts(gear),
    trinkets,
    synapseSprings: hasEnchantId(gear.hands, 4179),
    hyperspeed: hasEnchantId(gear.hands, 3604),
    enchantProcs: enchantProcsFor(gear),
    base: { intellectPre, intellectMultiplier, flatSpellPower, flatCritPercent },
  }
}
