// Tunes Tier 11 by default; pass a raid id (firelands) to tune that raid's bosses instead. Dragon Soul is not implemented yet.
// Tunes each encounter's AI gear set so DPS rises in a straight line with the recommended item level, then saves the
// sets to src/data/generated/aiGearSets.json:  npx tsx scripts/aiGearTune.ts
//   first boss  = the best set at the first boss's item level (the pre-raid best-in-slot level)
//   last boss   = the best set at the last boss's recommended level
//   in between  = a straight line by recommended item level; sets are swapped item by item (keeping the average item
//                 level on target) until the simulated DPS lands within a percent of that line.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOSS_PROGRESSION, BOSS_TIERS, DEFAULT_CONSUMABLES, raidOfBoss, recommendedItemLevel, type GearSet, type GearSlot } from '@parse-quest/shared'
import { AplBrain } from '../src/apl/aplBrain'
import { parseApl } from '../src/apl/aplParser'
import { ITEMS_BY_ID, decodeTalentString } from '../src/data/catalog'
import { DEFAULT_ARMS_APL } from '../src/data/defaultApl'
import { Fight } from '../src/engine/fight'
import { computeSetup } from '../src/engine/setup'
import { RAID_GEAR_CAP, SLOTS, baseSetFor, buildSet, poolFor, type Candidate } from '../src/game/aiGear'
import { DEFAULT_GLYPHS, DEFAULT_TALENT_STRING } from '../src/game/characterStore'

const actions = parseApl(DEFAULT_ARMS_APL).actions
const talents = decodeTalentString(DEFAULT_TALENT_STRING)

function dps(gear: GearSet, seeds: number[], seconds: number): number {
  const duration = seconds * 1000
  const boss = { id: 'sim', name: 'Sim', level: 88, hp: 1e12, armor: 11977, enrageMs: duration, infiniteHealth: true }
  const setup = computeSetup('orc', gear, talents, DEFAULT_GLYPHS, DEFAULT_CONSUMABLES)
  let total = 0
  for (const seed of seeds) {
    const fight = new Fight(boss, [{ id: 'p', name: 'p', isBot: true, setup }], new Map([['p', new AplBrain(actions)]]), seed, { infiniteHealth: true })
    fight.advanceTo(duration + 1000)
    total += fight.players.get('p')!.damage / seconds
  }
  return total / seeds.length
}

let rngState = 12345
const rand = () => {
  rngState = (rngState + 0x6d2b79f5) | 0
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]

const SEARCH_SEEDS = Array.from({ length: 10 }, (_, i) => i + 1)
const SEARCH_SECONDS = 240
const CHECK_SEEDS = Array.from({ length: 24 }, (_, i) => 101 + i)
const avgIlvl = (picks: Map<GearSlot, Candidate>) => [...picks.values()].reduce((t, c) => t + c.item.itemLevel, 0) / SLOTS.length

/** A random swap of one or two slots that keeps the average item level within 0.6 of the recommendation. */
function randomMove(picks: Map<GearSlot, Candidate>, rec: number, cap: number): Map<GearSlot, Candidate> | null {
  const next = new Map(picks)
  const options = (slot: GearSlot) => {
    const taken = new Set([...next.entries()].filter(([s]) => s !== slot).map(([, c]) => c.item.name))
    return poolFor(slot).filter((c) => c.item.itemLevel <= cap && !taken.has(c.item.name) && c.item.id !== next.get(slot)!.item.id)
  }
  const a = pick(SLOTS)
  const ca = pick(options(a))
  if (!ca) return null
  next.set(a, ca)
  if (Math.abs(avgIlvl(next) - rec) > 0.6) {
    const need = (rec - avgIlvl(next)) * SLOTS.length
    const b = pick(SLOTS.filter((s) => s !== a))
    const cb = options(b).filter((c) => Math.abs(c.item.itemLevel - next.get(b)!.item.itemLevel - need) <= 3)
    if (!cb.length) return null
    next.set(b, pick(cb))
  }
  return Math.abs(avgIlvl(next) - rec) <= 0.6 ? next : null
}

/** Which bosses to tune: Tier 11 by default, or the raid named on the command line (npx tsx scripts/XXX.ts firelands). */
const raidArg = process.argv[2]
const TUNED = BOSS_PROGRESSION.filter((id) => (raidArg ? raidOfBoss(id)?.id === raidArg : BOSS_TIERS[id]))
const first = TUNED.reduce((a, b) => (recommendedItemLevel(b)! < recommendedItemLevel(a)! ? b : a))
const last = TUNED.reduce((a, b) => (recommendedItemLevel(b)! > recommendedItemLevel(a)! ? b : a))
const firstDps = dps(buildSet(baseSetFor(first)), SEARCH_SEEDS, SEARCH_SECONDS)
const lastDps = dps(buildSet(baseSetFor(last)), SEARCH_SEEDS, SEARCH_SECONDS)
console.log(`anchors: ${first} ${Math.round(firstDps)} DPS, best set at the last boss's level ${Math.round(lastDps)} DPS`)

const result: Record<string, GearSet> = {}
for (const id of TUNED) {
  const rec = recommendedItemLevel(id)!
  const cap = RAID_GEAR_CAP[raidOfBoss(id)!.id]
  const target = firstDps + ((lastDps - firstDps) * (rec - recommendedItemLevel(first)!)) / (recommendedItemLevel(last)! - recommendedItemLevel(first)!)
  let picks = baseSetFor(id)
  let gear = buildSet(picks)
  let current = dps(gear, SEARCH_SEEDS, SEARCH_SECONDS)
  let rounds = 0
  while (Math.abs(current - target) / target > 0.006 && rounds++ < 40) {
    let best: { picks: Map<GearSlot, Candidate>; gear: GearSet; value: number } | null = null
    for (let probe = 0; probe < 30; probe++) {
      const move = randomMove(picks, rec, cap)
      if (!move) continue
      const g = buildSet(move)
      const value = dps(g, SEARCH_SEEDS, SEARCH_SECONDS)
      if (!best || Math.abs(value - target) < Math.abs(best.value - target)) best = { picks: move, gear: g, value }
    }
    if (!best || Math.abs(best.value - target) >= Math.abs(current - target)) continue
    picks = best.picks
    gear = best.gear
    current = best.value
  }
  result[id] = gear
  const avg = Object.values(gear).reduce((t, s) => t + (ITEMS_BY_ID.get(s.itemId)?.itemLevel ?? 0), 0) / SLOTS.length
  console.log(`${id.padEnd(18)} ilvl ${rec} (avg ${avg.toFixed(1)})  target ${Math.round(target)}  got ${Math.round(current)}  rounds ${rounds}`)
}

const file = join(__dirname, '..', 'src', 'data', 'generated', 'aiGearSets.json')
// keep the sets tuned earlier for the other raids
const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
writeFileSync(file, JSON.stringify({ ...saved, ...result }))
console.log('saved')
// check on fresh seeds and the full fight length
const rows = TUNED.map((id) => ({ id, rec: recommendedItemLevel(id)!, dps: dps(result[id], CHECK_SEEDS, 300) }))
for (const r of rows) console.log(`check ${r.id.padEnd(18)} ilvl ${r.rec}  DPS ${Math.round(r.dps)}`)
