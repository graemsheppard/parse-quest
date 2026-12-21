import { GEAR_SLOTS, RATING_PER, type GearSet, type GearSlot, type Stats } from '@parse-quest/shared'
import lootJson from '../data/generated/bossLoot.json'
import { ENCHANTS, GEMS_BY_ID, ITEMS, ITEMS_BY_ID, REFORGES, REFORGE_MULTIPLIER } from '../data/catalog'
import { gemMatchesSocket, itemBaseStats } from '../data/gearStats'
import { computeMageSetup } from '../engine/mage/mageSetup'
import { itemFitsSlot } from './itemRules'
import { extraSocketsAllowed } from './professionRules'

/** Every item a raid boss drops, normal or heroic. A new mage never starts with these. */
const RAID_DROPS = (() => {
  const ids = new Set<number>()
  const loot = lootJson as unknown as { bosses: Record<string, number[]>; shared: Record<string, number[]>; normal: { bosses: Record<string, number[]>; shared: Record<string, number[]> } }
  for (const table of [loot, loot.normal]) for (const list of [...Object.values(table.bosses), ...Object.values(table.shared)]) for (const id of list) ids.add(id)
  return ids
})()

/** Stat weights from the wowsims fire mage preset (Default EP): intellect 1.33, spell power 1.0, hit 1.09, haste 0.82, crit 0.62, mastery 0.46. */
const EP: Partial<Record<keyof Stats, number>> = { intellect: 1.33, spellPower: 1, hitRating: 1.09, hasteRating: 0.82, critRating: 0.62, masteryRating: 0.46 }
const ep = (stats: Partial<Stats>, hitWeight = EP.hitRating ?? 0) => (Object.keys(EP) as (keyof Stats)[]).reduce((t, k) => t + (stats[k] ?? 0) * (k === 'hitRating' ? hitWeight : (EP[k] ?? 0)), 0)
/** Gems and enchants are picked with hit worth less: reforging brings the set to the cap anyway, so hit there is mostly wasted. */
const SOFT_HIT = 0.5
const epSoft = (stats: Partial<Stats>) => ep(stats, SOFT_HIT)

/** Spell hit cap against a raid boss: 17% = 1742 rating. */
const HIT_CAP_RATING = Math.ceil(17 * RATING_PER.spellHitPercent)
/** Spell haste breakpoints from the wowsims fire mage sim (tick counts of Combustion, Living Bomb and Pyroblast). */
const HASTE_BREAKPOINTS = [12.50704, 15.00864, 25.07819, 35.04391, 45.03265]

const GEM_CANDIDATES = [...GEMS_BY_ID.values()].filter((g) => g.quality === 3 && !g.requiredProfession && g.color !== 'meta' && epSoft(g.stats) > 0 && !g.stats.strength && !g.stats.agility && !g.stats.expertiseRating)
const META_GEM = 68780 // Burning Shadowspirit Diamond

function bestGems(item: (typeof ITEMS)[number], extra: number): (number | null)[] {
  const sockets = [...item.sockets, ...Array<(typeof item.sockets)[number]>(extra).fill('prismatic')]
  const real = sockets.filter((s) => s !== 'meta')
  let best: { score: number; picks: number[] } = { score: -1, picks: [] }
  const walk = (index: number, picks: number[], score: number, allMatch: boolean) => {
    if (index === real.length) {
      const total = score + (allMatch && item.sockets.length === real.length ? epSoft(item.socketBonus) : 0)
      if (total > best.score) best = { score: total, picks: [...picks] }
      return
    }
    for (const gem of GEM_CANDIDATES) walk(index + 1, [...picks, gem.id], score + epSoft(gem.stats), allMatch && (index >= item.sockets.length || gemMatchesSocket(gem, real[index])))
  }
  if (real.length > 0) walk(0, [], 0, true)
  let cursor = 0
  return sockets.map((s) => (s === 'meta' ? META_GEM : (best.picks[cursor++] ?? null)))
}

function bestEnchant(slot: GearSlot, itemSlot: string): number | undefined {
  if (slot === 'mainHand') return 4097 // Power Torrent
  if (slot === 'offHand') return 4091 // Superior Intellect
  const options = ENCHANTS.filter((e) => e.id >= 4000 && !e.requiredProfession && itemSlot !== 'ranged' && e.slots.includes(itemSlot as never) && epSoft(e.stats) > 0)
  return options.sort((a, b) => epSoft(b.stats) - epSoft(a.stats))[0]?.id
}

const reforgeId = (from: keyof Stats, to: keyof Stats) => REFORGES.find((r) => r.from === from && r.to === to)?.id

let cached: GearSet | null = null

/** The best pre-raid outfit a mage can wear: below the raid gear, fully gemmed and enchanted, reforged to the hit cap and the next haste breakpoint. */
export function mageStarterGear(): GearSet {
  if (cached) return structuredClone(cached)
  cached = mageOutfit((i) => i.itemLevel <= 359 && !/Firelord|Firehawk|Time Lord/.test(i.setName ?? '') && !RAID_DROPS.has(i.id))
  return structuredClone(cached)
}

/** The best set a fire mage can wear from the items that pass the filter, gemmed, enchanted and reforged. */
function mageOutfit(allow: (item: (typeof ITEMS)[number]) => boolean, finish = true): GearSet {
  const gear: GearSet = {}
  const used = new Set<number>()
  for (const slot of GEAR_SLOTS as readonly GearSlot[]) {
    const best = ITEMS.filter(
      (i) => i.classes.includes('mage') && allow(i) && !i.requiredProfession && !used.has(i.id) && itemFitsSlot(i, slot) && (i.quality ?? 0) >= 3 && ((i.stats.intellect ?? 0) > 0 || (i.stats.spellPower ?? 0) > 0) && !i.stats.strength && !i.stats.agility && !/Gladiator's|^Relic of/.test(i.name),
    ).sort((a, b) => ep(itemBaseStats(b, b.randomSuffixIds[0])) + b.sockets.length * 50 - (ep(itemBaseStats(a, a.randomSuffixIds[0])) + a.sockets.length * 50))[0]
    if (!best) continue
    if (slot === 'offHand' && gear.mainHand && ITEMS_BY_ID.get(gear.mainHand.itemId)?.slot === 'twoHand') continue
    used.add(best.id)
    const extra = extraSocketsAllowed(slot, [])
    gear[slot] = finish
      ? { itemId: best.id, randomSuffixId: best.randomSuffixIds[0], gemIds: bestGems(best, extra), enchantId: bestEnchant(slot, best.slot) }
      : { itemId: best.id, randomSuffixId: best.randomSuffixIds[0], gemIds: [] }
  }
  if (finish) reforgeToCaps(gear)
  return gear
}

const byLevel = new Map<number, GearSet>()

/** No single piece may sit far above the set's level: a heroic staff does not belong in a pre-raid set. */
export const mageCap = (target: number) => Math.round(target) + 13
export type MageItem = (typeof ITEMS)[number]
export const mageSlots = (GEAR_SLOTS as readonly GearSlot[]).filter((slot) => slot !== 'offHand')
export const mageWorth = (i: MageItem) => ep(itemBaseStats(i, i.randomSuffixIds[0]), 0.8) + i.sockets.length * 50
export const eligible = (i: (typeof ITEMS)[number], slot: GearSlot) =>
  i.classes.includes('mage') && !i.requiredProfession && itemFitsSlot(i, slot) && (i.quality ?? 0) >= 3 && ((i.stats.intellect ?? 0) > 0 || (i.stats.spellPower ?? 0) > 0) && !i.stats.strength && !i.stats.agility && !/Gladiator's|^Relic of/.test(i.name)
const worth = mageWorth

/** Gems, enchants and reforges for a plain list of items, the way a raider would finish them. */
export function finishOutfit(items: Map<GearSlot, (typeof ITEMS)[number]>): GearSet {
  const gear: GearSet = {}
  for (const [slot, item] of items) {
    gear[slot] = { itemId: item.id, randomSuffixId: item.randomSuffixIds[0], gemIds: bestGems(item, extraSocketsAllowed(slot, [])), enchantId: bestEnchant(slot, item.slot) }
  }
  reforgeToCaps(gear)
  fillHit(gear)
  return gear
}

/** If reforging could not reach the hit cap, trade gems for hit gems until it does. */
function fillHit(gear: GearSet): void {
  const hitGem = [...GEM_CANDIDATES].sort((a, b) => (b.stats.hitRating ?? 0) - (a.stats.hitRating ?? 0))[0]
  if (!hitGem) return
  for (let guard = 0; guard < 20 && measure(gear).hit < HIT_CAP_RATING; guard++) {
    let swapped = false
    for (const slot of Object.keys(gear) as GearSlot[]) {
      const spec = gear[slot]!
      const item = ITEMS_BY_ID.get(spec.itemId)!
      const index = (spec.gemIds ?? []).findIndex((id, i) => id && item.sockets[i] !== 'meta' && !(GEMS_BY_ID.get(id)?.stats.hitRating))
      if (index < 0) continue
      const gems = [...spec.gemIds!]
      gems[index] = hitGem.id
      gear[slot] = { ...spec, gemIds: gems }
      swapped = true
      break
    }
    if (!swapped) return
  }
}

/**
 * A raider's set for an encounter: the best items for each slot, then traded up or down (giving up the least stat value
 * per item level) until the set averages the target item level, as the warrior raiders' sets are built.
 */
export function mageGearForLevel(target: number): GearSet {
  const key = Math.round(target)
  const hit = byLevel.get(key)
  if (hit) return structuredClone(hit)
  const gear = finishOutfit(mageBaseItems(target))
  byLevel.set(key, gear)
  return structuredClone(gear)
}

/** The untuned item choice for a level: best items per slot, traded until the average lands on the target. */
export function mageBaseItems(target: number): Map<GearSlot, MageItem> {
  const slots = mageSlots
  const pool = (slot: GearSlot) => ITEMS.filter((i) => eligible(i, slot))
  const chosen = new Map<GearSlot, (typeof ITEMS)[number]>()
  const usable = (slot: GearSlot, max: number) => {
    const taken = new Set([...chosen].filter(([sl]) => sl !== slot).map(([, i]) => i.id))
    return pool(slot).filter((i) => i.itemLevel <= max && !taken.has(i.id))
  }
  for (const slot of slots) {
    const best = usable(slot, Math.min(target, mageCap(target))).sort((a, b) => worth(b) - worth(a))[0]
    if (best) chosen.set(slot, best)
  }
  const average = () => [...chosen.values()].reduce((t, i) => t + i.itemLevel, 0) / 16
  for (let guard = 0; guard < 200; guard++) {
    const avg = average()
    if (Math.abs(avg - target) <= 0.4) break
    const direction = avg < target ? 1 : -1
    let move: { slot: GearSlot; to: (typeof ITEMS)[number]; rate: number } | null = null
    for (const slot of chosen.keys()) {
      const current = chosen.get(slot)!
      for (const c of usable(slot, mageCap(target))) {
        const delta = c.itemLevel - current.itemLevel
        if (delta * direction <= 0) continue
        if (Math.abs(avg + delta / 16 - target) > Math.abs(avg - target)) continue
        const rate = (worth(current) - worth(c)) / Math.abs(delta)
        if (!move || rate < move.rate) move = { slot, to: c, rate }
      }
    }
    if (!move) break
    chosen.set(move.slot, move.to)
  }
  return chosen
}

function measure(gear: GearSet) {
  const setup = computeMageSetup('human', gear, { netherwindPresence: 3 }, [], { flask: 58086, food: 62290 })
  const haste = ((1 + setup.hasteRating / RATING_PER.hastePercent / 100) * setup.env.spellHasteMultiplier * 1.03 - 1) * 100
  return { hit: setup.stats.hitRating, haste }
}

/** Reforge by the wowsims stat priority: spirit and the weakest stats into hit until the cap, then into haste up to the next breakpoint. */
function reforgeToCaps(gear: GearSet): void {
  const slots = Object.keys(gear) as GearSlot[]
  const done = new Set<GearSlot>()
  // what each stat is worth giving up, least first
  const sources: (keyof Stats)[] = ['spirit', 'masteryRating', 'critRating']
  const moves = (target: keyof Stats, from: keyof Stats) =>
    slots
      .filter((s) => !done.has(s))
      .map((s) => ({ slot: s, amount: Math.floor(itemBaseStats(ITEMS_BY_ID.get(gear[s]!.itemId)!, gear[s]!.randomSuffixId)[from] * REFORGE_MULTIPLIER) }))
      .filter((m) => m.amount > 0 && reforgeId(from, target))
  const apply = (slot: GearSlot, from: keyof Stats, to: keyof Stats) => {
    gear[slot] = { ...gear[slot]!, reforgeId: reforgeId(from, to) }
    done.add(slot)
  }
  // hit first: take the biggest piece that still fits under the cap, else the smallest that tips over it
  for (const from of sources) {
    for (;;) {
      const need = HIT_CAP_RATING - measure(gear).hit
      if (need <= 0) break
      const options = moves('hitRating', from)
      if (options.length === 0) break
      const fits = options.filter((m) => m.amount <= need).sort((a, b) => b.amount - a.amount)[0]
      const pick = fits ?? options.sort((a, b) => a.amount - b.amount)[0]
      apply(pick.slot, from, 'hitRating')
    }
  }
  // spirit does nothing for a mage: whatever is left goes to haste, and the weakest stats follow while a breakpoint is within reach
  for (const m of moves('hasteRating', 'spirit')) apply(m.slot, 'spirit', 'hasteRating')
  for (const from of ['masteryRating', 'critRating'] as (keyof Stats)[]) {
    for (;;) {
      const now = measure(gear).haste
      const next = HASTE_BREAKPOINTS.find((b) => b > now)
      if (next === undefined || next - now > 2.5) break
      const options = moves('hasteRating', from)
      if (options.length === 0) break
      const pick = options.sort((a, b) => a.amount - b.amount)[0]
      apply(pick.slot, from, 'hasteRating')
    }
  }
}
