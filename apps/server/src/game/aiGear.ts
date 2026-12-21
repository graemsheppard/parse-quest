import {
  EXPERTISE_CAP,
  HIT_CAP_PERCENT,
  PROFESSION_IDS,
  RATING_PER,
  STAT_KEYS,
  raidOfBoss,
  BOSS_TIERS,
  recommendedItemLevel,
  type EquippedItemSpec,
  type GearItem,
  type GearSet,
  type GearSlot,
  type ProfessionId,
  type Race,
  type SocketColor,
  type Stats,
} from '@parse-quest/shared'
import { DEFAULT_TALENT_STRING, DEFAULT_GLYPHS } from './characterStore'
import { mageGearForLevel } from './mageStarter'
import { GEMS_BY_ID, ITEMS, ITEMS_BY_ID, REFORGES, decodeTalentString } from '../data/catalog'
import { DEFAULT_CONSUMABLES } from '@parse-quest/shared'
import { equippedItemStats, gemMatchesSocket, itemBaseStats } from '../data/gearStats'
import { computeSetup } from '../engine/setup'
import { itemFitsSlot } from './itemRules'
import { extraSocketsAllowed } from './professionRules'
import tunedSets from '../data/generated/aiGearSets.json'
import tunedMageSets from '../data/generated/aiMageSets.json'

/**
 * Gear sets for the AI raiders, one per encounter. Each set averages the boss's recommended item level and only uses
 * items that could be had by the raid's last boss (cross-raid gear is fine). The catalog carries no drop sources, so
 * "attainable" is approximated by an item level ceiling per raid. Sets are gemmed, enchanted and reforged for an Arms
 * warrior: hit and expertise to their caps first, then Strength, Mastery, Crit and Haste.
 */

/** Highest item level in reach by each raid's last boss (cross-raid gear included). */
export const RAID_GEAR_CAP: Record<string, number> = {
  'blackwing-descent': 372,
  'throne-of-the-four-winds': 378,
  'bastion-of-twilight': 384,
  firelands: 398,
  'dragon-soul': 416,
}

/**
 * Stat weights (EP) from the wowsims Cataclysm Arms Warrior preset (ui/warrior/arms/presets.ts, P3_EP_PRESET), with
 * attack power as 1. Hit and expertise only count up to their caps (see the reforge step) and nothing beyond; items
 * and gems are picked with reduced flat hit/expertise weights because reforging supplies the caps.
 */
const WEIGHT: Partial<Record<keyof Stats, number>> = { strength: 2.21, agility: 1.12, attackPower: 1, expertiseRating: 1.75, hitRating: 2.77, critRating: 1.45, hasteRating: 0.68, masteryRating: 0.89 }
/** Weapon DPS is worth 9.22 EP per point in the same preset. */
const WEAPON_DPS_WEIGHT = 9.22
const PICK_WEIGHT: Partial<Record<keyof Stats, number>> = { ...WEIGHT, hitRating: 1.3, expertiseRating: 0.9 }
const GEM_WEIGHT: Partial<Record<keyof Stats, number>> = { ...WEIGHT, hitRating: 0.7, expertiseRating: 0.5 }
const weighted = (w: Partial<Record<keyof Stats, number>>) => (stats: Partial<Stats>) => STAT_KEYS.reduce((t, k) => t + (w[k] ?? 0) * (stats[k] ?? 0), 0)
const score = weighted(PICK_WEIGHT)
const gemScore = weighted(GEM_WEIGHT)

/** The standard Cataclysm enchant for each slot (all from the wowsims Arms presets). */
const ENCHANT: Partial<Record<GearSlot, number>> = { head: 4208, shoulder: 4202, back: 4100, chest: 4102, wrist: 4256, hands: 4106, legs: 4126, feet: 4094, mainHand: 4099 }
/** Belt buckle and blacksmithing add one socket to these. */
const EXTRA_SOCKET: GearSlot[] = ['waist', 'wrist', 'hands']
const COGWHEELS = [...GEMS_BY_ID.values()].filter((g) => g.color === 'cogwheel').map((g) => g.id)

const GEM = {
  meta: 68779,
  strength: 52206,
  precise: 52230,
  rigid: 52235,
  fractured: 52219,
  inscribed: 52222,
  skillful: 52240,
  etched: 52213,
  accurate: 52203,
  piercing: 52228,
} as const
const GEM_POOL = Object.values(GEM).filter((id) => id !== GEM.meta)

export const SLOTS: GearSlot[] = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet', 'ring1', 'ring2', 'trinket1', 'trinket2', 'mainHand', 'ranged']
const EXCLUDED = /Gladiator's|^Relic of/

export interface Candidate {
  item: GearItem
  suffix?: number
  value: number
}

/** Stat value of an item as it stands (best random suffix chosen), with trinket effects at a rough uptime. */
function candidateFor(item: (typeof ITEMS)[number]): Candidate {
  let suffix: number | undefined
  let best = -Infinity
  const options = item.randomSuffixIds.length ? item.randomSuffixIds : [undefined]
  for (const id of options) {
    const v = score(itemBaseStats(item, id))
    if (v > best) {
      best = v
      suffix = id
    }
  }
  let value = best
  if (item.weapon) value += ((item.weapon.minDamage + item.weapon.maxDamage) / 2 / item.weapon.speed) * WEAPON_DPS_WEIGHT
  if (item.effect) value += score(item.effect.stats) * (item.effect.onUse ? Math.min(1, (item.effect.durationMs ?? 0) / item.effect.onUse.cooldownMs) : 0.25)
  return { item, suffix, value }
}

const pools = new Map<GearSlot, Candidate[]>()
export function poolFor(slot: GearSlot): Candidate[] {
  let pool = pools.get(slot)
  if (!pool) {
    pool = ITEMS.filter((i) => i.classes.includes('warrior') && (i.quality === 3 || i.quality === 4) && i.itemLevel >= 300 && !EXCLUDED.test(i.name) && itemFitsSlot(i, slot)).map(candidateFor)
    pools.set(slot, pool)
  }
  return pool
}

/** Pick one item per slot so the set's average item level lands on the target, losing as little stat value as possible. */
export function chooseItems(target: number, cap: number): Map<GearSlot, Candidate> {
  const chosen = new Map<GearSlot, Candidate>()
  const usable = (slot: GearSlot, max: number) => {
    const taken = new Set([...chosen.entries()].filter(([s]) => s !== slot).map(([, c]) => c.item.name))
    return poolFor(slot).filter((c) => c.item.itemLevel <= max && !taken.has(c.item.name))
  }
  const best = (slot: GearSlot, max: number) => usable(slot, max).sort((a, b) => b.value - a.value)[0]
  const average = () => [...chosen.values()].reduce((t, c) => t + c.item.itemLevel, 0) / SLOTS.length

  // start from the best items at or below the target level, then trade slots up or down until the average fits
  for (const slot of SLOTS) chosen.set(slot, best(slot, Math.min(target, cap)))
  for (let guard = 0; guard < 200; guard++) {
    const avg = average()
    if (Math.abs(avg - target) <= 0.4) break
    const direction = avg < target ? 1 : -1
    let move: { slot: GearSlot; to: Candidate; rate: number } | null = null
    for (const slot of SLOTS) {
      const current = chosen.get(slot)!
      for (const c of usable(slot, cap)) {
        const delta = c.item.itemLevel - current.item.itemLevel
        if (delta * direction <= 0) continue
        const overshoot = Math.abs(avg + delta / SLOTS.length - target)
        if (overshoot > Math.abs(avg - target)) continue
        const rate = (current.value - c.value) / Math.abs(delta)
        if (!move || rate < move.rate) move = { slot, to: c, rate }
      }
    }
    if (!move) break
    chosen.set(move.slot, move.to)
  }
  return chosen
}

const SOCKET_GEMS: Record<SocketColor, number[]> = {
  meta: [GEM.meta],
  red: [GEM.strength, GEM.precise],
  blue: [GEM.rigid],
  yellow: [GEM.fractured],
  prismatic: GEM_POOL,
  cogwheel: COGWHEELS,
  other: [],
}
const MATCHING = (color: SocketColor) => GEM_POOL.filter((id) => gemMatchesSocket(GEMS_BY_ID.get(id)!, color))

/** Gem each socket, using socket-bonus matches only when they are worth more than the best loose gem. */
function gemsFor(item: GearItem, slot: GearSlot, suffix?: number, professions: readonly ProfessionId[] = PROFESSION_IDS): (number | null)[] {
  const gemValue = (id: number) => gemScore(GEMS_BY_ID.get(id)!.stats)
  const loose = [...GEM_POOL].sort((a, b) => gemValue(b) - gemValue(a))[0]
  const bestCogwheel = [...COGWHEELS].sort((a, b) => gemValue(b) - gemValue(a))[0]
  const matched = item.sockets.map((color) => (color === 'meta' ? GEM.meta : color === 'cogwheel' ? bestCogwheel : [...MATCHING(color)].sort((a, b) => gemValue(b) - gemValue(a))[0]))
  const matchedValue = matched.reduce((t, id) => t + gemValue(id), 0) + gemScore(item.socketBonus)
  const looseValue = item.sockets.reduce((t, color) => t + (color === 'meta' ? gemValue(GEM.meta) : gemValue(loose)), 0)
  const useMatched = item.sockets.length > 0 && (matchedValue >= looseValue || item.sockets.includes('meta'))
  void suffix
  const gems = item.sockets.map((color, i) => (color === 'meta' ? GEM.meta : color === 'cogwheel' ? (professions.includes('engineering') ? bestCogwheel : null) : useMatched ? matched[i] : loose))
  if (EXTRA_SOCKET.includes(slot) && extraSocketsAllowed(slot, professions) > 0) gems.push(GEM.strength)
  void SOCKET_GEMS
  return gems
}

const reforgeId = (from: keyof Stats, to: keyof Stats) => REFORGES.find((r) => r.from === from && r.to === to)?.id
const REFORGE_STATS = ['hitRating', 'expertiseRating', 'masteryRating', 'critRating', 'hasteRating'] as const

/** Reforge for the caps first, then toward the heaviest stats, one reforge per item. */
function reforgeAll(gear: GearSet, race: Race = 'orc'): void {
  const owned = SLOTS.filter((s) => gear[s])
  const base = computeSetup(race, gear, decodeTalentString(DEFAULT_TALENT_STRING), DEFAULT_GLYPHS, DEFAULT_CONSUMABLES)
  const gearTotals = (keys: readonly (keyof Stats)[]) => keys.map((k) => owned.reduce((t, s) => t + (equippedItemStats(gear[s]!)?.stats[k] ?? 0), 0))
  const [gearHit, gearExp] = gearTotals(['hitRating', 'expertiseRating'])
  // what the cap needs once racial and other flat bonuses are accounted for
  const hitCap = (HIT_CAP_PERCENT - (base.derived.hitPercent - gearHit / RATING_PER.hitPercent)) * RATING_PER.hitPercent
  const expCap = (EXPERTISE_CAP - (base.derived.expertise - gearExp / RATING_PER.expertisePoint)) * RATING_PER.expertisePoint

  const totals = (): Record<(typeof REFORGE_STATS)[number], number> => {
    const t = { hitRating: 0, expertiseRating: 0, masteryRating: 0, critRating: 0, hasteRating: 0 }
    for (const s of owned) {
      const stats = equippedItemStats(gear[s]!)!.stats
      for (const k of REFORGE_STATS) t[k] += stats[k]
    }
    return t
  }
  const value = (t: ReturnType<typeof totals>) =>
    Math.min(t.hitRating, hitCap) * (WEIGHT.hitRating ?? 0) + Math.min(t.expertiseRating, expCap) * (WEIGHT.expertiseRating ?? 0) + t.masteryRating * (WEIGHT.masteryRating ?? 0) + t.critRating * (WEIGHT.critRating ?? 0) + t.hasteRating * (WEIGHT.hasteRating ?? 0)

  for (let step = 0; step < 40; step++) {
    const current = totals()
    const currentValue = value(current)
    let best: { slot: GearSlot; id: number; gain: number } | null = null
    for (const slot of owned) {
      const spec = gear[slot]!
      if (spec.reforgeId !== undefined) continue
      const own = itemBaseStats(ITEMS_BY_ID.get(spec.itemId)!, spec.randomSuffixId)
      for (const from of REFORGE_STATS) {
        if (own[from] <= 0) continue
        const moved = Math.floor(own[from] * 0.4)
        const lost = Math.ceil(own[from] * 0.4)
        for (const to of REFORGE_STATS) {
          if (to === from || own[to] > 0) continue
          const id = reforgeId(from, to)
          if (id === undefined) continue
          const next = { ...current, [from]: current[from] - lost, [to]: current[to] + moved }
          const gain = value(next) - currentValue
          if (gain > 0.01 && (!best || gain > best.gain)) best = { slot, id, gain }
        }
      }
    }
    if (!best) break
    gear[best.slot] = { ...gear[best.slot]!, reforgeId: best.id }
  }
}

/** Gems, enchants and reforges for a set of chosen items. */
export function buildSet(picks: Map<GearSlot, Candidate>, race: Race = 'orc', professions: readonly ProfessionId[] = PROFESSION_IDS): GearSet {
  const gear: GearSet = {}
  for (const slot of SLOTS) {
    const pick = picks.get(slot)
    if (!pick) continue
    const { item, suffix } = pick
    const spec: EquippedItemSpec = { itemId: item.id, randomSuffixId: suffix, gemIds: gemsFor(item, slot, suffix, professions), enchantId: ENCHANT[slot] }
    if (spec.randomSuffixId === undefined) delete spec.randomSuffixId
    if (spec.enchantId === undefined) delete spec.enchantId
    gear[slot] = spec
  }
  reforgeAll(gear, race)
  return gear
}

/** Gem, enchant and reforge a plain set of items (a new player's starting outfit) the way a raider would. */
export function finishGear(items: GearSet, race: Race, professions: readonly ProfessionId[] = PROFESSION_IDS): GearSet {
  const picks = new Map<GearSlot, Candidate>()
  for (const slot of SLOTS) {
    const spec = items[slot]
    const item = spec && ITEMS_BY_ID.get(spec.itemId)
    if (item) picks.set(slot, { item, suffix: spec.randomSuffixId, value: 0 })
  }
  const gear = buildSet(picks, race, professions)
  fillCaps(gear, race, professions)
  return gear
}

/**
 * A starting outfit has little hit and expertise on it, and reforging can only move what is there. If the caps are
 * still short after reforging, swap gems out of the lowest-value sockets for hit and expertise gems until both are met.
 */
function fillCaps(gear: GearSet, race: Race, professions: readonly ProfessionId[]): void {
  const filler = new Set<number>([GEM.strength, GEM.inscribed, GEM.skillful, GEM.fractured, GEM.etched])
  const deficit = () => {
    const d = computeSetup(race, gear, decodeTalentString(DEFAULT_TALENT_STRING), DEFAULT_GLYPHS, DEFAULT_CONSUMABLES).derived
    return { hit: (HIT_CAP_PERCENT - d.hitPercent) * RATING_PER.hitPercent, exp: (EXPERTISE_CAP - d.expertise) * RATING_PER.expertisePoint }
  }
  for (let guard = 0; guard < 40; guard++) {
    const need = deficit()
    if (need.hit <= 0 && need.exp <= 0) return
    const gem = need.hit >= need.exp ? GEM.rigid : GEM.precise
    let target: { slot: GearSlot; index: number } | null = null
    for (const slot of SLOTS) {
      const item = gear[slot] && ITEMS_BY_ID.get(gear[slot]!.itemId)
      const gems = gear[slot]?.gemIds
      if (!item || !gems) continue
      for (let i = 0; i < gems.length; i++) {
        const socket = item.sockets[i]
        if (socket === 'meta' || !gems[i] || !filler.has(gems[i]!)) continue
        target = { slot, index: i }
        if (gems[i] === GEM.strength || gems[i] === GEM.fractured) break
      }
      if (target) break
    }
    if (!target) return
    const gems = [...gear[target.slot]!.gemIds!]
    gems[target.index] = gem
    gear[target.slot] = { ...gear[target.slot]!, gemIds: gems }
  }
}

/** The untuned set for a boss: best stats at the recommended item level (what the DPS tuning starts from). */
export function baseSetFor(bossId: string): Map<GearSlot, Candidate> {
  const known = raidOfBoss(bossId)
  const raid = known ?? raidOfBoss('magmaw')!
  // the first three raids can be done in any order, so any of their gear is fair game for every boss in them
  const cap = BOSS_TIERS[known ? bossId : 'magmaw'] ? Math.max(RAID_GEAR_CAP['bastion-of-twilight'], RAID_GEAR_CAP[raid.id]) : RAID_GEAR_CAP[raid.id]
  return chooseItems(recommendedItemLevel(known ? bossId : 'magmaw')!, cap)
}

const cache = new Map<string, GearSet>()

function averageItemLevel(gear: GearSet): number {
  return Object.values(gear).reduce((t, s) => t + (ITEMS_BY_ID.get(s.itemId)?.itemLevel ?? 0), 0) / 16
}
const TUNED = tunedSets as Record<string, GearSet>

/**
 * The AI gear set for an encounter (training dummies and unknown bosses get the first raid boss's set). Sets tuned by
 * `yarn ai-gear-tune` are used as saved; otherwise the untuned set is built on the spot.
 */
export function aiGearForBoss(bossId: string): GearSet {
  const key = raidOfBoss(bossId) ? bossId : 'magmaw'
  const tuned = TUNED[key]
  // a tuned set only counts while its item level still matches what the boss recommends
  const tunedFits = tuned && Math.abs(averageItemLevel(tuned) - recommendedItemLevel(key)!) <= 1
  const hit = cache.get(key) ?? (tunedFits ? tuned : undefined)
  if (hit) return structuredClone(hit)
  const gear = buildSet(baseSetFor(key))
  cache.set(key, gear)
  return structuredClone(gear)
}

/** The mage bots' gear for an encounter: the best fire set at the level the boss recommends. */
export function aiMageGearForBoss(bossId: string): GearSet {
  const key = raidOfBoss(bossId) ? bossId : 'magmaw'
  const level = recommendedItemLevel(key)!
  const tuned = (tunedMageSets as Record<string, GearSet>)[key]
  // a tuned set only counts while its item level still matches what the boss recommends
  if (tuned && Math.abs(averageItemLevel(tuned) - level) <= 1) return structuredClone(tuned)
  return mageGearForLevel(level)
}
