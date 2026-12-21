import { mageStarterGear } from '../game/mageStarter'
import { GEAR_SLOTS, type EquippedItemSpec, type GearSet, type GearSlot } from '@parse-quest/shared'
import { GEAR_PRESETS, type GearPresetEntry } from './catalog'

// The wowsims presets list 17 entries: head, neck, shoulder, back, chest, wrist, hands, waist, legs, feet,
// ring1, ring2, trinket1, trinket2, mainHand, offHand, ranged.
const PRESET_ORDER: (GearSlot | null)[] = [
  'head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet',
  'ring1', 'ring2', 'trinket1', 'trinket2', 'mainHand', 'offHand', 'ranged',
]

export const GEAR_PRESET_IDS = ['preraid_arms', 'p1_arms_bis', 'p3_arms_bis', 'p4_arms_bis'] as const
export const MAGE_PRESET_IDS = ['starter_fire', 'p1_fire', 'p3_fire', 'p4_fire'] as const
export type GearPresetId = (typeof GEAR_PRESET_IDS)[number]
export type MagePresetId = (typeof MAGE_PRESET_IDS)[number]

function toSpec(entry: GearPresetEntry): EquippedItemSpec | null {
  if (!entry.id) return null
  return {
    itemId: entry.id,
    randomSuffixId: entry.randomSuffix,
    gemIds: entry.gems,
    enchantId: entry.enchant,
    reforgeId: entry.reforging,
  }
}

export function gearPreset(id: GearPresetId | MagePresetId): GearSet {
  if (id === 'starter_fire') return mageStarterGear()
  const entries = GEAR_PRESETS[id]
  const gear: GearSet = {}
  PRESET_ORDER.forEach((slot, index) => {
    const spec = entries[index] ? toSpec(entries[index]) : null
    if (slot && spec && (GEAR_SLOTS as readonly string[]).includes(slot)) gear[slot] = spec
  })
  return gear
}
