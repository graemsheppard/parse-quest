import type { GearItem } from './gear'

/** One item the player owns. The stash is shared by every character and every class. */
export interface StashEntry {
  id: string
  itemId: number
  /** Fixed random suffix for items that dropped with one; open (chosen when equipping) for starter items. */
  randomSuffixId?: number
}

export interface StashItemDto {
  id: string
  item: GearItem
  randomSuffixId?: number
}

export interface StashDto {
  items: StashItemDto[]
  /** Items in the stash the current catalog does not know yet (for example another class's drops). */
  hidden: number
}

/** Every class in the game (only Warrior is playable so far, but the stash holds loot for all of them). */
export const ALL_CLASSES = [
  { id: 'warrior', name: 'Warrior' },
  { id: 'paladin', name: 'Paladin' },
  { id: 'hunter', name: 'Hunter' },
  { id: 'rogue', name: 'Rogue' },
  { id: 'priest', name: 'Priest' },
  { id: 'deathknight', name: 'Death Knight' },
  { id: 'shaman', name: 'Shaman' },
  { id: 'mage', name: 'Mage' },
  { id: 'warlock', name: 'Warlock' },
  { id: 'druid', name: 'Druid' },
] as const

export type AnyClassId = (typeof ALL_CLASSES)[number]['id']

const PLATE: AnyClassId[] = ['warrior', 'paladin', 'deathknight']
const TWO_HAND: Record<string, AnyClassId[]> = {
  sword: ['warrior', 'paladin', 'deathknight', 'hunter'],
  axe: ['warrior', 'paladin', 'deathknight', 'hunter', 'shaman'],
  mace: ['warrior', 'paladin', 'deathknight', 'shaman', 'druid'],
  polearm: ['warrior', 'paladin', 'deathknight', 'hunter', 'druid'],
  staff: ['warrior', 'hunter', 'shaman', 'druid', 'priest', 'mage', 'warlock'],
}

/**
 * Which classes can wear or wield an item. The catalog only holds plate armor and two-handed weapons so far,
 * so the armor slots are plate; necks, cloaks, rings and trinkets are open to everyone.
 */
export function classesThatCanUse(item: GearItem): AnyClassId[] {
  switch (item.slot) {
    case 'neck':
    case 'back':
    case 'ring':
    case 'trinket':
      return ALL_CLASSES.map((c) => c.id)
    case 'twoHand':
      return TWO_HAND[item.weapon?.type ?? ''] ?? ['warrior']
    case 'ranged':
      return ['warrior', 'hunter', 'rogue']
    default:
      return PLATE
  }
}

/** An item won at the end of a fight. */
export interface LootDto {
  itemId: number
  name: string
  icon?: string
  quality?: number
  itemLevel?: number
  /** The boss's own drop, or the extra roll that can be any item from the raid. */
  source: 'boss' | 'bonus' | 'essence'
  /** Full item data when the item is one the catalog knows (usable by the current class). */
  item?: GearItem
  /** For a token such as the Essence of the Forlorn: the pieces it can be turned into. The player picks one and only that goes to the stash. */
  choices?: LootDto[]
}
