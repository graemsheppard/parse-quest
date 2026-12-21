import type { Race, WeaponType } from '@parse-quest/shared'

export interface RaceTraits {
  /** Offsets from the level 85 warrior base stats. */
  strength: number
  agility: number
  stamina: number
  hitPercent: number
  critPercent: number
  /** Extra melee haste multiplier (Goblin: 1%). */
  hasteMultiplier: number
  /** +3 expertise while wielding one of these weapon types. */
  expertiseWeapons: WeaponType[]
}

const base: RaceTraits = {
  strength: 0,
  agility: 0,
  stamina: 0,
  hitPercent: 0,
  critPercent: 0,
  hasteMultiplier: 1,
  expertiseWeapons: [],
}

// Stat offsets and racials as modelled by the wowsims Cataclysm sim.
export const RACE_TRAITS: Record<Race, RaceTraits> = {
  human: { ...base, expertiseWeapons: ['sword', 'mace'] },
  dwarf: { ...base, strength: 5, agility: -4, stamina: 1, expertiseWeapons: ['mace'] },
  gnome: { ...base, strength: -5, agility: 2 },
  night_elf: { ...base, strength: -4, agility: 4 },
  draenei: { ...base, strength: 1, agility: -3, hitPercent: 1 },
  worgen: { ...base, strength: 3, agility: 2, critPercent: 1 },
  orc: { ...base, strength: 3, agility: -3, stamina: 1, expertiseWeapons: ['axe', 'fist'] },
  undead: { ...base, strength: -1, agility: -2 },
  tauren: { ...base, strength: 5, agility: -4, stamina: 1 },
  troll: { ...base, strength: 1, agility: 2 },
  blood_elf: { ...base, strength: -3, agility: 2 },
  goblin: { ...base, strength: -3, agility: 2, hasteMultiplier: 1.01 },
}
