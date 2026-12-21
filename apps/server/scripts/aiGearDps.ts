// DPS of each encounter's AI gear set in the headless sim: npx tsx scripts/aiGearDps.ts [runs] [seconds]
import { BOSS_PROGRESSION, DEFAULT_CONSUMABLES, recommendedItemLevel } from '@parse-quest/shared'
import { AplBrain } from '../src/apl/aplBrain'
import { parseApl } from '../src/apl/aplParser'
import { ITEMS_BY_ID, decodeTalentString } from '../src/data/catalog'
import { DEFAULT_ARMS_APL } from '../src/data/defaultApl'
import { Fight } from '../src/engine/fight'
import { computeSetup } from '../src/engine/setup'
import { aiGearForBoss } from '../src/game/aiGear'
import { DEFAULT_GLYPHS, DEFAULT_TALENT_STRING } from '../src/game/characterStore'

const runs = Number(process.argv[2] ?? 12)
const duration = Number(process.argv[3] ?? 300) * 1000
const actions = parseApl(DEFAULT_ARMS_APL).actions
const boss = { id: 'sim', name: 'Sim', level: 88, hp: 1e12, armor: 11977, enrageMs: duration, infiniteHealth: true }

const rows: { id: string; ilvl: number; dps: number }[] = []
for (const id of BOSS_PROGRESSION) {
  const gear = aiGearForBoss(id)
  const setup = computeSetup('orc', gear, decodeTalentString(DEFAULT_TALENT_STRING), DEFAULT_GLYPHS, DEFAULT_CONSUMABLES)
  let total = 0
  for (let seed = 1; seed <= runs; seed++) {
    const fight = new Fight(boss, [{ id: 'p', name: 'p', isBot: true, setup }], new Map([['p', new AplBrain(actions)]]), seed, { infiniteHealth: true })
    fight.advanceTo(duration + 1000)
    total += fight.players.get('p')!.damage / (duration / 1000)
  }
  const avg = Object.values(gear).reduce((t, s) => t + (ITEMS_BY_ID.get(s.itemId)?.itemLevel ?? 0), 0) / 16
  rows.push({ id, ilvl: recommendedItemLevel(id)!, dps: total / runs })
  console.log(`${id.padEnd(18)} ilvl ${recommendedItemLevel(id)} (avg ${avg.toFixed(1)})  DPS ${Math.round(total / runs)}`)
}
// how straight the DPS-vs-ilvl line is
const n = rows.length
const mx = rows.reduce((t, r) => t + r.ilvl, 0) / n
const my = rows.reduce((t, r) => t + r.dps, 0) / n
const slope = rows.reduce((t, r) => t + (r.ilvl - mx) * (r.dps - my), 0) / rows.reduce((t, r) => t + (r.ilvl - mx) ** 2, 0)
const worst = rows.map((r) => ({ id: r.id, off: r.dps - (my + slope * (r.ilvl - mx)) })).sort((a, b) => Math.abs(b.off) - Math.abs(a.off))[0]
console.log(`slope ${slope.toFixed(1)} DPS per ilvl, first ${Math.round(rows[0].dps)} last ${Math.round(rows[n - 1].dps)} (+${(((rows[n - 1].dps / rows[0].dps) - 1) * 100).toFixed(1)}%), worst deviation from the line ${Math.round(worst.off)} at ${worst.id}`)
const dips = rows.filter((r, i) => i > 0 && r.dps < rows[i - 1].dps).map((r) => r.id)
console.log(dips.length ? `DPS drops at: ${dips.join(', ')}` : 'DPS never drops from one boss to the next')
