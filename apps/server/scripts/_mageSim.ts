import { gearPreset } from '../src/data/gearPresets'
import { computeMageSetup } from '../src/engine/mage/mageSetup'
import { runFireFight, mageRng } from '../src/engine/mage/mageSim'

const talents: Record<string, number> = {
  arcaneConcentration: 2, netherwindPresence: 3,
  masterOfElements: 2, burningSoul: 3, ignite: 3, firePower: 3, impact: 2,
  cauterize: 2, blastWave: 1, hotStreak: 1, improvedScorch: 2,
  combustion: 1, improvedHotStreak: 2, firestarter: 1, improvedFlamestrike: 2, dragonsBreath: 1, moltenFury: 3, criticalMass: 3, livingBomb: 1,
}
const gear = gearPreset('p4_fire')
const setup = computeMageSetup('troll', gear, talents, ['fireball', 'pyroblast', 'molten_armor'], { flask: 46376, food: 34767 } as never)
console.log('sets', [...setup.sets.entries()], 'sp', setup.stats.spellPower, 'crit', setup.spellCritPercent, 'haste', setup.hasteRating, 'mast', setup.masteryRating, 'hit', setup.spellHitPercent)
const dur = Number(process.argv[2] ?? 300), n = Number(process.argv[3] ?? 50), yards = Number(process.argv[4] ?? 25)
let tot = 0; const dmg: Record<string, number> = {}; const casts: Record<string, number> = {}
for (let i = 0; i < n; i++) {
  const r = runFireFight(setup, { duration: dur, yards, rand: mageRng(i + 1), executeFromTime: dur * 0.65, usePotion: true, potion: { durationMs: 25000, stats: { intellect: 1200 } }, lustUntil: Number(process.env.LUST ?? 0) })
  tot += r.dps
  for (const k in r.damage) dmg[k] = (dmg[k] ?? 0) + r.damage[k] / n / dur
  for (const k in r.casts) casts[k] = (casts[k] ?? 0) + r.casts[k] / n
}
console.log('dps', Math.round(tot / n))
console.log(Object.entries(dmg).map(([k, v]) => `${k}:${Math.round(v)}`).join(' '))
console.log(Object.entries(casts).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' '))
