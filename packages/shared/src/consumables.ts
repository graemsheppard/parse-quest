export type ConsumableKind = 'flask' | 'elixir' | 'food' | 'potion'

export interface ConsumableStats {
  strength?: number
  agility?: number
  stamina?: number
  hitRating?: number
  critRating?: number
  hasteRating?: number
  expertiseRating?: number
  masteryRating?: number
  intellect?: number
  spirit?: number
  spellPower?: number
  /** Goes to the class's main stat: Strength for a warrior, Intellect for a mage. */
  mainStat?: number
}

export interface ConsumableInfo {
  id: number
  name: string
  icon?: string
  kind: ConsumableKind
  stats: ConsumableStats
  /** Buff duration in seconds. */
  duration: number
}

/** Item ids of the consumables a character uses. A flask and elixirs are mutually exclusive (flask wins). */
export interface ConsumableSelection {
  flask?: number
  /** Up to two (one battle, one guardian). */
  elixirs?: number[]
  food?: number
  /** Combat potion used in the fight (APL `potion` action). */
  potion?: number
  /** Potion drunk one second before the pull. */
  prepot?: number
}

export const DEFAULT_CONSUMABLES: ConsumableSelection = {
  flask: 58088, // Flask of Titanic Strength
  food: 62670, // Beer-Basted Crocolisk
  potion: 58146, // Golemblood Potion
  prepot: 58146,
}
