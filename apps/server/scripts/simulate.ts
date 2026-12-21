// Headless DPS simulation: npx tsx scripts/simulate.ts [gearPreset] [talentString] [race] [runs] [seconds]
// Uses the full raid environment and an infinite-health boss (execute phase = last 20% of the duration), like the wowsims reference sim.
import { decodeTalentString } from '../src/data/catalog'
import { gearPreset, type GearPresetId } from '../src/data/gearPresets'
import { DEFAULT_ARMS_APL } from '../src/data/defaultApl'
import { parseApl } from '../src/apl/aplParser'
import { AplBrain } from '../src/apl/aplBrain'
import { computeSetup } from '../src/engine/setup'
import { Fight } from '../src/engine/fight'
import type { Race, GlyphId } from '@parse-quest/shared'

const gearId = (process.argv[2] ?? 'p4_arms_bis') as GearPresetId
const talents = process.argv[3] ?? '32120303120212312201-0322-3'
const race = (process.argv[4] ?? 'orc') as Race
const runs = Number(process.argv[5] ?? 30)
const duration = Number(process.argv[6] ?? 300) * 1000
const glyphs: GlyphId[] = ['mortal_strike', 'overpower', 'slam']
const setup = computeSetup(race, gearPreset(gearId), decodeTalentString(talents), glyphs)
const parsed = parseApl(DEFAULT_ARMS_APL)
if (parsed.warnings.length) console.log('APL warnings', parsed.warnings)
console.log('stats', Object.fromEntries(Object.entries(setup.stats).map(([k, v]) => [k, Math.round(v)])), 'derived', {
  hit: setup.derived.hitPercent.toFixed(2), exp: setup.derived.expertise.toFixed(1), crit: setup.derived.critPercent.toFixed(2),
  haste: setup.derived.hastePercent.toFixed(2), mastery: setup.derived.masteryPoints.toFixed(2), soo: setup.derived.strikesOfOpportunityChance.toFixed(1),
}, 'weapon', setup.weapon)

const boss = { id: 'sim', name: 'Sim', level: 88, hp: 1e12, armor: 11977, enrageMs: duration, infiniteHealth: true }
const dps: number[] = []
const bySource = new Map<string, number>()
const casts = new Map<string, number>()
let rageCapped = 0, rageGained = 0
for (let seed = 1; seed <= runs; seed++) {
  const fight = new Fight(boss, [{ id: 'p', name: 'p', isBot: true, setup }], new Map([['p', new AplBrain(parsed.actions)]]), seed, { infiniteHealth: true })
  while (!fight.finished) {
    const events = fight.step()
    for (const e of events) if (e.type === 'cast' && e.abilityId) casts.set(e.abilityId, (casts.get(e.abilityId) ?? 0) + 1)
  }
  const p = fight.players.get('p')!
  dps.push(p.damage / (duration / 1000))
  rageCapped += p.stats.rageCapped; rageGained += p.stats.rageGained
  for (const [k, v] of fight.breakdown) bySource.set(k.split(':')[1], (bySource.get(k.split(':')[1]) ?? 0) + v.damage)
}
const mean = dps.reduce((a, b) => a + b) / dps.length
const sd = Math.sqrt(dps.reduce((a, b) => a + (b - mean) ** 2, 0) / dps.length)
console.log(`DPS mean ${mean.toFixed(0)} sd ${sd.toFixed(0)} (n=${runs})  rage gained/run ${(rageGained / runs).toFixed(0)} wasted ${(rageCapped / runs).toFixed(0)}`)
const total = [...bySource.values()].reduce((a, b) => a + b)
console.log([...bySource].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / total * 100).toFixed(1)}%`).join(' | '))
console.log('casts/run', [...casts].map(([k, v]) => `${k}:${(v / runs).toFixed(1)}`).join(' '))
