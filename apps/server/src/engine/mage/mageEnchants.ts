import type { GearSet } from '@parse-quest/shared'

/**
 * Enchants that go off when a spell or damage tick lands (wowsims' enchant effects, values from the Cataclysm spell data).
 * Spirit-only buffs do nothing for a mage but still show as a buff when they proc.
 */
export interface EnchantProc {
  enchantId: number
  name: string
  stats: { intellect?: number; hasteRating?: number }
  durationMs: number
  chance: number
  icdMs: number
  /** Avalanche: a nature hit instead of a buff. */
  damage?: [number, number]
}

const PROCS: EnchantProc[] = [
  { enchantId: 4097, name: 'Power Torrent', stats: { intellect: 500 }, durationMs: 12000, chance: 0.2, icdMs: 45000 },
  { enchantId: 4083, name: 'Hurricane', stats: { hasteRating: 450 }, durationMs: 12000, chance: 0.15, icdMs: 45000 },
  { enchantId: 4084, name: 'Heartsong', stats: {}, durationMs: 15000, chance: 0.2, icdMs: 20000 },
  { enchantId: 4067, name: 'Avalanche', stats: {}, durationMs: 0, chance: 0.25, icdMs: 10000, damage: [463, 537] },
  { enchantId: 4115, name: 'Lightweave Embroidery', stats: { intellect: 580 }, durationMs: 15000, chance: 0.25, icdMs: 64000 },
  { enchantId: 4116, name: 'Darkglow Embroidery', stats: {}, durationMs: 15000, chance: 0.3, icdMs: 57000 },
]

/** The proc enchants on the weapon and cloak. */
export function enchantProcsFor(gear: GearSet): EnchantProc[] {
  const ids = [gear.mainHand?.enchantId, gear.offHand?.enchantId, gear.back?.enchantId, gear.back?.tinkerId]
  return PROCS.filter((p) => ids.includes(p.enchantId))
}
