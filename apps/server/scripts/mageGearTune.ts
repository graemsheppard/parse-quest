// Tunes the mage raiders' sets so DPS rises in a straight line with the recommended item level, then saves them to
// src/data/generated/aiMageSets.json:  npx tsx scripts/mageGearTune.ts
// Tunes Tier 11 by default; pass a raid id (firelands, dragon-soul) for that raid. Same method as aiGearTune.ts: the line runs from the first boss's best set to the last boss's best set, and sets are
// swapped item by item (keeping the average item level on target) until the simulated DPS lands within a percent of it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOSS_PROGRESSION, BOSS_TIERS, raidOfBoss, recommendedItemLevel, type GearSet, type GearSlot } from '@parse-quest/shared'
import { BOSSES_BY_ID } from '../src/data/bosses'
import { ITEMS } from '../src/data/catalog'
import { Fight } from '../src/engine/fight'
import { CharacterStore } from '../src/game/characterStore'
import { StashStore } from '../src/game/stashStore'
import { eligible, finishOutfit, mageCap, mageBaseItems, mageSlots, mageWorth, type MageItem } from '../src/game/mageStarter'

const SEEDS = Array.from({ length: 8 }, (_, i) => i + 1)
const CHECK_SEEDS = Array.from({ length: 20 }, (_, i) => 101 + i)
const SECONDS = 240
const boss = { id: 'sim', name: 'Sim', level: 88, hp: 1e12, armor: 11977, enrageMs: SECONDS * 1000, infiniteHealth: true }
void BOSSES_BY_ID

function dps(gear: GearSet, seeds: number[]): number {
  let total = 0
  for (const seed of seeds) {
    const store = new CharacterStore(new StashStore())
    const m = store.create({ name: 'M', race: 'human', wowClass: 'mage' })
    ;(m as { gear: GearSet }).gear = gear
    const fight = new Fight(boss as never, [store.combatant(m, true)], new Map(), seed, { infiniteHealth: true } as never)
    fight.advanceTo(SECONDS * 1000 + 1000)
    total += fight.snapshot([]).players[0].damage / SECONDS
  }
  return total / seeds.length
}

let rngState = 4242
const rand = () => {
  rngState = (rngState + 0x6d2b79f5) | 0
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
const avg = (items: Map<GearSlot, MageItem>) => [...items.values()].reduce((t, i) => t + i.itemLevel, 0) / 16
const pools = new Map<GearSlot, MageItem[]>()
const poolFor = (slot: GearSlot) => {
  let p = pools.get(slot)
  if (!p) {
    const best = Math.max(...mageSlotItems(slot).map(mageWorth))
    p = mageSlotItems(slot).filter((i) => i.itemLevel >= 330 && mageWorth(i) >= best * 0.7)
    pools.set(slot, p)
  }
  return p
}

function mageSlotItems(slot: GearSlot): MageItem[] {
  return ITEMS.filter((i) => eligible(i, slot))
}

function randomMove(items: Map<GearSlot, MageItem>, rec: number): Map<GearSlot, MageItem> | null {
  const next = new Map(items)
  const options = (slot: GearSlot) => {
    const taken = new Set([...next].filter(([s]) => s !== slot).map(([, i]) => i.id))
    return poolFor(slot).filter((i) => !taken.has(i.id) && i.id !== next.get(slot)!.id && i.itemLevel <= mageCap(rec))
  }
  const a = pick(mageSlots.filter((s) => next.has(s)))
  const oa = options(a)
  if (!oa.length) return null
  next.set(a, pick(oa))
  if (Math.abs(avg(next) - rec) > 0.6) {
    const need = (rec - avg(next)) * 16
    const b = pick(mageSlots.filter((s) => s !== a && next.has(s)))
    const cb = options(b).filter((i) => Math.abs(i.itemLevel - next.get(b)!.itemLevel - need) <= 3)
    if (!cb.length) return null
    next.set(b, pick(cb))
  }
  return Math.abs(avg(next) - rec) <= 0.6 ? next : null
}

/** Which bosses to tune: Tier 11 by default, or the raid named on the command line (npx tsx scripts/XXX.ts firelands). */
const raidArg = process.argv[2]
const TUNED = BOSS_PROGRESSION.filter((id) => (raidArg ? raidOfBoss(id)?.id === raidArg : BOSS_TIERS[id]))
const levels = [...new Set(TUNED.map((id) => recommendedItemLevel(id)!))].sort((a, b) => a - b)
const lo = levels[0]
const hi = levels[levels.length - 1]
const firstDps = dps(finishOutfit(mageBaseItems(lo)), SEEDS)
const lastDps = dps(finishOutfit(mageBaseItems(hi)), SEEDS)
console.log(`anchors: ${lo} -> ${Math.round(firstDps)} DPS, ${hi} -> ${Math.round(lastDps)} DPS`)

const byLevel: Record<number, GearSet> = {}
for (const level of levels) {
  const target = firstDps + ((lastDps - firstDps) * (level - lo)) / (hi - lo)
  let items = mageBaseItems(level)
  let gear = finishOutfit(items)
  let current = dps(gear, SEEDS)
  let rounds = 0
  while (Math.abs(current - target) / target > 0.006 && rounds++ < 30) {
    let best: { items: Map<GearSlot, MageItem>; gear: GearSet; value: number } | null = null
    for (let probe = 0; probe < 24; probe++) {
      const move = randomMove(items, level)
      if (!move) continue
      const g = finishOutfit(move)
      const value = dps(g, SEEDS)
      if (!best || Math.abs(value - target) < Math.abs(best.value - target)) best = { items: move, gear: g, value }
    }
    if (!best || Math.abs(best.value - target) >= Math.abs(current - target)) continue
    items = best.items
    gear = best.gear
    current = best.value
  }
  byLevel[level] = gear
  console.log(`level ${level}  avg ${avg(items).toFixed(1)}  target ${Math.round(target)}  got ${Math.round(current)}  rounds ${rounds}`)
}

const result: Record<string, GearSet> = {}
for (const id of TUNED) result[id] = byLevel[recommendedItemLevel(id)!]
const file = join(__dirname, '..', 'src', 'data', 'generated', 'aiMageSets.json')
// keep the sets tuned earlier for the other raids
const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
writeFileSync(file, JSON.stringify({ ...saved, ...result }))
console.log('saved')
for (const level of levels) console.log(`check level ${level}  DPS ${Math.round(dps(byLevel[level], CHECK_SEEDS))}`)
