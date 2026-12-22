import { DRAGON_SOUL_ILVL, RAIDS, recommendedItemLevel } from '@parse-quest/shared'

export interface BossDef {
  id: string
  name: string
  level: number
  hp: number
  armor: number
  enrageMs: number
  /**
   * Training dummies never die and use a time based execute phase (the final 20% of the duration), the way the
   * wowsims reference sim models its encounters.
   */
  infiniteHealth?: boolean
  /** Average gear item level this boss is tuned for (raid bosses only). */
  recommendedItemLevel?: number
}

// 11977 is the default raid boss armor in the wowsims Cataclysm sim.
const ARMOR = 11977

/**
 * Placeholder tuning for the raid bosses: single-target stand-ins until each encounter's mechanics are modelled.
 * Health and enrage time rise along each raid's boss order, and each raid starts above the one before it.
 */
const RAID_TUNING: Record<string, { hp: [number, number]; enrageMin: [number, number] }> = {
  'blackwing-descent': { hp: [7_000_000, 11_500_000], enrageMin: [5, 10] },
  'throne-of-the-four-winds': { hp: [9_000_000, 12_000_000], enrageMin: [7, 10] },
  'bastion-of-twilight': { hp: [8_000_000, 12_500_000], enrageMin: [6, 10] },
  firelands: { hp: [11_000_000, 15_000_000], enrageMin: [6, 10] },
  'dragon-soul': { hp: [14_000_000, 20_000_000], enrageMin: [6, 12] },
}

/** Bosses with their own numbers: Sinestra is a little tougher than Cho'gall, who closes Bastion of Twilight's other bosses. */
const OVERRIDES: Record<string, { hp: number; enrageMin: number }> = {
  sinestra: { hp: 13_500_000, enrageMin: 11 },
}

/** How far along its raid's tuning range a boss sits (0 to 1). Dragon Soul's bosses come in pairs of equal difficulty, and Sinestra is not counted. */
function tuningPosition(raidBosses: { id: string }[], id: string): number {
  if (id in DRAGON_SOUL_ILVL) {
    const levels = [...new Set(Object.values(DRAGON_SOUL_ILVL))].sort((a, b) => a - b)
    return levels.indexOf(DRAGON_SOUL_ILVL[id]!) / (levels.length - 1)
  }
  const counted = raidBosses.filter((b) => !(b.id in OVERRIDES))
  const index = counted.findIndex((b) => b.id === id)
  return counted.length > 1 ? index / (counted.length - 1) : 1
}

const RAID_BOSSES: BossDef[] = RAIDS.flatMap((raid) => {
  const tuning = RAID_TUNING[raid.id]!
  return raid.bosses.map((boss) => {
    const t = tuningPosition(raid.bosses, boss.id)
    const lerp = ([from, to]: [number, number]) => from + (to - from) * t
    const own = OVERRIDES[boss.id]
    const hp = own ? own.hp : Math.round(lerp(tuning.hp) / 100_000) * 100_000
    const enrageMs = own ? own.enrageMin * 60_000 : Math.round(lerp(tuning.enrageMin) * 30) * 2000
    return { id: boss.id, name: boss.name, level: 88, hp, armor: ARMOR, enrageMs, recommendedItemLevel: recommendedItemLevel(boss.id) }
  })
})

export const BOSSES: BossDef[] = [
  ...RAID_BOSSES,
  { id: 'training-dummy', name: 'Training Dummy', level: 88, hp: 3_000_000, armor: ARMOR, enrageMs: 180_000 },
  { id: 'raid-boss', name: 'Raid Boss', level: 88, hp: 8_000_000, armor: ARMOR, enrageMs: 300_000 },
]

export const BOSSES_BY_ID = new Map(BOSSES.map((boss) => [boss.id, boss]))
