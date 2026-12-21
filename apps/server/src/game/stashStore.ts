import { randomUUID } from 'node:crypto'
import { GEAR_SLOTS, type ProfessionId, type GearItem, type GearSet, type GearSlot, type StashDto, type StashEntry } from '@parse-quest/shared'
import { ITEMS, ITEMS_BY_ID } from '../data/catalog'
import { itemFitsSlot, itemSlotsFor } from './itemRules'

/**
 * Everyone starts with the pre-raid best-in-slot items (dungeons, Justice/Valor, reputation, crafting, archaeology)
 * from the Warcraft Tavern Arms Warrior pre-raid guide, and nothing else. The Zul'Aman / Zul'Gurub heroic items
 * the guide also lists are left out on purpose.
 */
const STARTER_ITEM_NAMES = [
  "Reinforced Bio-Optic Killshades",
  "Anomuran Helm",
  "Helm of Easeful Death",
  "Stonemason's Helm",
  "Gift of Nadun",
  "Baroness Silverlaine's Locket",
  "Seedling Pod",
  "Pauldrons of the High Requiem",
  "Raz's Pauldrons",
  "Missing Diplomat's Pauldrons",
  "Drape of Inimitable Fate",
  "Shadow of the Past",
  "Eagle Ray Cloak",
  "Earthen Battleplate",
  "Elementium Deathplate",
  "Breastplate of Raging Fury",
  "Lord Walden's Breastplate",
  "Bracers of Cooled Anger",
  "Alpha Bracers",
  "Reaping Gauntlets",
  "Hematite Plate Gloves",
  "Gear-Marked Gauntlets",
  "Belt of the Ferocious Wolf",
  "Garr's Girdle of Memories",
  "Belt of the Forgemaster",
  "Earthen Legplates",
  "Corefire Legplates",
  "Legguards of Winnowing Wind",
  "Greaves of Gallantry",
  "Woe Breeder's Boots",
  "Waywatcher's Boots",
  "Greaves of Wu the Elder",
  "Blauvelt's Family Crest",
  "Band of Bees",
  "Nova Band",
  "Circle of Bone",
  "Signet of Transformation",
  "Fury of Angerforge",
  "Darkmoon Card: Hurricane",
  "License to Slay",
  "Heart of Solace",
  "Right Eye of Rajh",
  "Zin'rokh, Destroyer of Worlds",
  "Foe Reaper",
  "Sword of the Bottomless Pit",
  "Wild Hammer",
  "Thundercall",
  "Kickback 5000",
]

/** Zul'Aman / Zul'Gurub heroic loot (patch 4.1) has item ids in this block; the starting set never uses it. */
const isZulLoot = (itemId: number) => itemId >= 69500 && itemId < 70000

/** The highest item level version of each listed item (nothing above the 359 pre-raid cap, which excludes the raid upgrades). */
function starterItems(): number[] {
  return STARTER_ITEM_NAMES.flatMap((name) => {
    const best = ITEMS.filter((i) => i.name === name && i.itemLevel <= 359 && !isZulLoot(i.id)).sort((a, b) => b.itemLevel - a.itemLevel)[0]
    return best ? [best.id] : []
  })
}


function toItem({ randPropPoints: _unused, ...item }: (typeof ITEMS)[number]): GearItem {
  return item
}

/**
 * The player's item collection. It is cross-class: whatever drops stays here, whichever character it dropped
 * for. Items the catalog does not know (other classes' gear) are kept and simply not shown yet.
 */
export class StashStore {
  private entries: StashEntry[] = []

  /** The player's saved entries, or null for a new player, who gets the starter items. */
  constructor(entries: StashEntry[] | null = null) {
    this.entries = entries ?? starterItems().map((itemId) => ({ id: randomUUID(), itemId }))
  }

  /** Entries to hand back to the browser for saving. */
  snapshot(): StashEntry[] {
    return this.entries.map((e) => ({ ...e }))
  }

  /** Whether the player owns this item (a starter item allows any suffix it can roll). */
  owns(itemId: number, randomSuffixId?: number): boolean {
    return this.entries.some((e) => e.itemId === itemId && (e.randomSuffixId === undefined || e.randomSuffixId === randomSuffixId))
  }

  add(itemId: number, randomSuffixId?: number): StashEntry {
    const entry: StashEntry = { id: randomUUID(), itemId, randomSuffixId }
    this.entries.push(entry)
    return entry
  }

  /** Make sure items already worn by saved characters are not orphaned by the stash. */
  ensureOwned(specs: { itemId: number; randomSuffixId?: number }[]): void {
    for (const spec of specs) {
      if (this.owns(spec.itemId, spec.randomSuffixId)) continue
      this.entries.push({ id: randomUUID(), itemId: spec.itemId, randomSuffixId: spec.randomSuffixId })
    }
  }

  list(slot?: string): StashDto {
    const allowed = slot ? itemSlotsFor(slot) : null
    const items: StashDto['items'] = []
    let hidden = 0
    for (const entry of this.entries) {
      const item = ITEMS_BY_ID.get(entry.itemId)
      if (!item) hidden++
      else if (allowed === null || allowed.includes(item.slot)) items.push({ id: entry.id, item: toItem(item), randomSuffixId: entry.randomSuffixId })
    }
    return { items, hidden }
  }

  /** A sensible first outfit for a new character: the best starter item for each slot. Raid drops in the stash never go into it. */
  starterGear(professions: readonly ProfessionId[] = []): GearSet {
    const gear: GearSet = {}
    const starter = new Set(starterItems())
    const used = new Set<number>()
    for (const slot of GEAR_SLOTS as readonly GearSlot[]) {
      let best: { item: (typeof ITEMS)[number]; suffix?: number; score: number } | null = null
      for (const entry of this.entries) {
        const item = ITEMS_BY_ID.get(entry.itemId)
        if (!item || !starter.has(item.id) || (item.requiredProfession && !professions.includes(item.requiredProfession)) || used.has(item.id) || !itemFitsSlot(item, slot)) continue
        const score = item.itemLevel * 1000 + Object.values(item.stats).reduce((a, b) => a + (b ?? 0), 0) / 10
        if (!best || score > best.score) best = { item, suffix: entry.randomSuffixId, score }
      }
      if (!best) continue
      used.add(best.item.id)
      gear[slot] = { itemId: best.item.id, randomSuffixId: best.suffix ?? best.item.randomSuffixIds[0], gemIds: best.item.sockets.map(() => null) }
    }
    return gear
  }
}
