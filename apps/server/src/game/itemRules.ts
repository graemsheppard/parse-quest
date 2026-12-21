import { equipSlotsFor, ITEM_SLOTS, GEAR_SLOTS, type GearItem, type GearSlot, type ItemSlot, type WowClass } from '@parse-quest/shared'
import { ITEMS } from '../data/catalog'

export function itemFitsSlot(item: GearItem, slot: GearSlot): boolean {
  return equipSlotsFor(item.slot).includes(slot)
}

export function itemSlotsFor(raw: string): ItemSlot[] {
  if ((GEAR_SLOTS as readonly string[]).includes(raw)) {
    return ITEM_SLOTS.filter((itemSlot) => equipSlotsFor(itemSlot).includes(raw as GearSlot))
  }
  if ((ITEM_SLOTS as readonly string[]).includes(raw)) return [raw as ItemSlot]
  return []
}

/** Items the class can use, by slot and minimum item level. */
export function listItems(slot?: string, minItemLevel = 0, wowClass: WowClass = 'warrior'): GearItem[] {
  const allowed = slot ? itemSlotsFor(slot) : null
  return ITEMS.filter(
    (item) => item.classes.includes(wowClass) && item.itemLevel >= minItemLevel && (allowed === null || allowed.includes(item.slot)),
  ).map(({ randPropPoints: _unused, ...item }) => item)
}
