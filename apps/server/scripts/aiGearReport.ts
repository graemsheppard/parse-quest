// Prints each encounter's AI gear set: npx tsx scripts/aiGearReport.ts [bossId]  (no argument = a summary of every boss)
import { BOSS_PROGRESSION, DEFAULT_CONSUMABLES, recommendedItemLevel } from '@parse-quest/shared'
import { ITEMS_BY_ID, decodeTalentString } from '../src/data/catalog'
import { computeSetup } from '../src/engine/setup'
import { aiGearForBoss } from '../src/game/aiGear'
import { DEFAULT_GLYPHS, DEFAULT_TALENT_STRING } from '../src/game/characterStore'

const only = process.argv[2]
for (const id of only ? [only] : BOSS_PROGRESSION) {
  const gear = aiGearForBoss(id)
  const specs = Object.values(gear)
  const avg = specs.reduce((t, s) => t + (ITEMS_BY_ID.get(s.itemId)?.itemLevel ?? 0), 0) / specs.length
  const d = computeSetup('orc', gear, decodeTalentString(DEFAULT_TALENT_STRING), DEFAULT_GLYPHS, DEFAULT_CONSUMABLES).derived
  console.log(`${id.padEnd(18)} recommended ${recommendedItemLevel(id)}  average ${avg.toFixed(1)}  hit ${d.hitPercent.toFixed(2)}%  expertise ${d.expertise.toFixed(1)}  crit ${d.critPercent.toFixed(1)}%  mastery ${Math.round(d.masteryPoints)}  AP ${Math.round(d.attackPower)}`)
  if (only) for (const [slot, s] of Object.entries(gear)) console.log(`  ${slot.padEnd(9)} ${ITEMS_BY_ID.get(s.itemId)?.name} (${ITEMS_BY_ID.get(s.itemId)?.itemLevel})`)
}
