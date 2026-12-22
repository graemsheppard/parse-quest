import {
  ARMOR_TYPE_SLOTS,
  armorTypeOf,
  EXPERTISE_CAP,
  HIT_CAP_PERCENT,
  RATING_PER,
  emptyStats,
  type DerivedStats,
  type GearSet,
  type ConsumableSelection,
  type ConsumableStats as ConsumableInfoStats,
  DEFAULT_CONSUMABLES,
  type GlyphId,
  type ItemEffectInfo,
  type Race,
  type Stats,
  type TalentAllocation,
  type WeaponType,
} from '@parse-quest/shared'
import { hasEnchantId } from '@parse-quest/shared'
import { ITEMS_BY_ID } from '../data/catalog'
import { resolveConsumables, type ResolvedConsumables } from '../data/consumables'
import { equippedItems, hasCritMeta, setPieceCounts, sumGearStats } from '../data/gearStats'
import { RACE_TRAITS } from '../data/races'
import {
  AP_PER_STRENGTH,
  BASE_ATTACK_POWER,
  BASE_CRIT_MULTIPLIER,
  BASE_STATS,
  CRIT_PER_AGILITY,
  MASTERY_BASE_PROC_PERCENT,
  MASTERY_PROC_PER_POINT,
  META_GEM_CRIT_MULTIPLIER,
  RAID_MELEE_HASTE,
} from './constants'

/** Raid-wide buffs and consumables assumed active (mirrors the wowsims "full buffs" test configuration). */
export interface RaidEnvironment {
  strengthAgilityBuff: number
  staminaBuff: number
  statMultiplier: number
  attackPowerMultiplier: number
  critPercentBuff: number
  meleeHasteMultiplier: number
  bloodlust: boolean
}

export const FULL_RAID: RaidEnvironment = {
  strengthAgilityBuff: 549, // Strength of Earth / Battle Shout
  staminaBuff: 585, // Power Word: Fortitude / Commanding Shout
  statMultiplier: 1.05, // Blessing of Kings
  attackPowerMultiplier: 1.2, // as modelled by the wowsims raid buffs
  critPercentBuff: 5, // Elemental Oath
  meleeHasteMultiplier: RAID_MELEE_HASTE, // Icy Talons / Windfury
  bloodlust: false,
}

export interface WeaponProfile {
  type: WeaponType | null
  minDamage: number
  maxDamage: number
  speed: number
}

export interface TrinketEffect {
  itemId: number
  slot: 'trinket1' | 'trinket2' | 'mainHand'
  effect: ItemEffectInfo
}

export interface CombatSetup {
  race: Race
  gear: GearSet
  talents: TalentAllocation
  glyphs: GlyphId[]
  consumables: ResolvedConsumables
  env: RaidEnvironment
  /** Final stats with raid buffs and consumables (no temporary procs). */
  stats: Stats
  derived: DerivedStats
  weapon: WeaponProfile
  critMultiplier: number
  hasMeta: boolean
  sets: Map<string, number>
  trinkets: TrinketEffect[]
  landslide: boolean
  hurricane: boolean
  /** Swordguard Embroidery on the cloak. */
  swordguard: boolean
  /** Gloves with the Synapse Springs tinker: an on-use Strength boost. */
  synapseSprings: boolean
  hyperspeed: boolean
  /** Pieces needed to recompute stats when temporary stat buffs change. */
  base: { strengthPre: number; agilityPre: number; staminaPre: number; flatAttackPower: number; critPercent: number }
  statMultiplier: number
  plateSpecialization: number
}

const DEFAULT_WEAPON: WeaponProfile = { type: null, minDamage: 1, maxDamage: 2, speed: 2 }

export function computeSetup(
  race: Race,
  gear: GearSet,
  talents: TalentAllocation,
  glyphs: GlyphId[] = [],
  consumableSelection: ConsumableSelection = DEFAULT_CONSUMABLES,
  env: RaidEnvironment = FULL_RAID,
): CombatSetup {
  const consumables = resolveConsumables(consumableSelection)
  const constant = [...consumables.elixirs, ...(consumables.food ? [consumables.food] : [])]
  const sum = (key: keyof ConsumableInfoStats) => constant.reduce((t, c) => t + (c.stats[key] ?? 0), 0)
  const gearStats = sumGearStats(gear)
  const equipped = equippedItems(gear)
  const traits = RACE_TRAITS[race]
  const weaponItem = equipped.find((e) => e.slot === 'mainHand')?.item
  const weapon: WeaponProfile = weaponItem?.weapon
    ? {
        type: weaponItem.weapon.type,
        minDamage: weaponItem.weapon.minDamage,
        maxDamage: weaponItem.weapon.maxDamage,
        speed: weaponItem.weapon.speed,
      }
    : DEFAULT_WEAPON

  // Plate Specialization: +5% Strength and Stamina, but only while every armor slot holds a plate piece
  const plateSpecialization = ARMOR_TYPE_SLOTS.every((slot) => equipped.some((e) => e.slot === slot && armorTypeOf(e.item) === 'plate')) ? 1.05 : 1
  const strengthPre =
    BASE_STATS.strength + traits.strength + gearStats.strength + env.strengthAgilityBuff + sum('strength') + sum('mainStat')
  const agilityPre = BASE_STATS.agility + traits.agility + gearStats.agility + env.strengthAgilityBuff + sum('agility')
  const staminaPre = BASE_STATS.stamina + traits.stamina + gearStats.stamina + env.staminaBuff + sum('stamina')

  const stats = emptyStats()
  stats.strength = strengthPre * env.statMultiplier * plateSpecialization
  stats.agility = agilityPre * env.statMultiplier
  stats.stamina = staminaPre * env.statMultiplier
  stats.attackPower = (stats.strength * AP_PER_STRENGTH + BASE_ATTACK_POWER + gearStats.attackPower) * env.attackPowerMultiplier
  stats.hitRating = gearStats.hitRating + sum('hitRating') + traits.hitPercent * RATING_PER.hitPercent
  const racialExpertise = weapon.type && traits.expertiseWeapons.includes(weapon.type) ? 3 * RATING_PER.expertisePoint : 0
  stats.expertiseRating = gearStats.expertiseRating + sum('expertiseRating') + racialExpertise
  stats.critRating = gearStats.critRating + sum('critRating')
  stats.hasteRating = gearStats.hasteRating + sum('hasteRating')
  stats.masteryRating = gearStats.masteryRating + sum('masteryRating')
  stats.armor = gearStats.armor

  const critPercent =
    stats.critRating / RATING_PER.critPercent + stats.agility * CRIT_PER_AGILITY + env.critPercentBuff + traits.critPercent
  const hitPercent = stats.hitRating / RATING_PER.hitPercent
  const expertise = stats.expertiseRating / RATING_PER.expertisePoint
  const masteryPoints = stats.masteryRating / RATING_PER.masteryPoint
  const hasteMultiplier =
    (1 + stats.hasteRating / RATING_PER.hastePercent / 100) * env.meleeHasteMultiplier * traits.hasteMultiplier

  const derived: DerivedStats = {
    attackPower: stats.attackPower,
    hitPercent,
    expertise,
    critPercent,
    hastePercent: (hasteMultiplier - 1) * 100,
    masteryPoints,
    strikesOfOpportunityChance: MASTERY_BASE_PROC_PERCENT + MASTERY_PROC_PER_POINT * masteryPoints,
    armor: stats.armor,
    caps: {
      hit: {
        current: hitPercent,
        cap: HIT_CAP_PERCENT,
        ratingNeeded: Math.max(0, Math.ceil((HIT_CAP_PERCENT - hitPercent) * RATING_PER.hitPercent)),
      },
      expertise: {
        current: expertise,
        cap: EXPERTISE_CAP,
        ratingNeeded: Math.max(0, Math.ceil((EXPERTISE_CAP - expertise) * RATING_PER.expertisePoint)),
      },
    },
  }

  const hasMeta = hasCritMeta(gear)
  const trinkets: TrinketEffect[] = []
  // weapons with a proc (Kiril) are handled alongside the trinkets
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
    derived,
    weapon,
    critMultiplier: BASE_CRIT_MULTIPLIER * (hasMeta ? META_GEM_CRIT_MULTIPLIER : 1),
    hasMeta,
    sets: setPieceCounts(gear),
    trinkets,
    landslide: hasEnchantId(gear.mainHand, 4099),
    hurricane: hasEnchantId(gear.mainHand, 4083),
    swordguard: hasEnchantId(gear.back, 4118),
    synapseSprings: hasEnchantId(gear.hands, 4179),
    hyperspeed: hasEnchantId(gear.hands, 3604),
    base: {
      strengthPre,
      agilityPre,
      staminaPre,
      flatAttackPower: BASE_ATTACK_POWER + gearStats.attackPower,
      critPercent,
    },
    statMultiplier: env.statMultiplier,
    plateSpecialization,
  }
}
