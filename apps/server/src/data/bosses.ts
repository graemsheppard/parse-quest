import { RAIDS, recommendedItemLevel } from '@parse-quest/shared'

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

const RAID_BOSSES: BossDef[] = RAIDS.flatMap((raid) => {
  const tuning = RAID_TUNING[raid.id]
  return raid.bosses.map((boss, index) => {
    const t = raid.bosses.length > 1 ? index / (raid.bosses.length - 1) : 1
    const lerp = ([from, to]: [number, number]) => from + (to - from) * t
    return { id: boss.id, name: boss.name, level: 88, hp: Math.round(lerp(tuning.hp) / 100_000) * 100_000, armor: ARMOR, enrageMs: Math.round(lerp(tuning.enrageMin) * 30) * 2000, recommendedItemLevel: recommendedItemLevel(boss.id) }
  })
})

export const BOSSES: BossDef[] = [
  ...RAID_BOSSES,
  { id: 'training-dummy', name: 'Training Dummy', level: 88, hp: 3_000_000, armor: ARMOR, enrageMs: 180_000 },
  { id: 'raid-boss', name: 'Raid Boss', level: 88, hp: 8_000_000, armor: ARMOR, enrageMs: 300_000 },
]

export const BOSSES_BY_ID = new Map(BOSSES.map((boss) => [boss.id, boss]))
