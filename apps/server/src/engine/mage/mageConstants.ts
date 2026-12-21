import type { Race } from '@parse-quest/shared'

/** Level 85 mage base stats (the wowsims Cataclysm class table). */
export const MAGE_BASE = {
  strength: 37,
  agility: 46,
  stamina: 63,
  intellect: 198,
  spirit: 190,
  health: 37113,
  mana: 17418,
  spellCritPercent: 0.9075,
} as const

/** Race offsets to the class base stats (the wowsims race table). Orc and tauren cannot be mages. */
export const MAGE_RACE_OFFSETS: Partial<Record<Race, { strength: number; agility: number; stamina: number; intellect: number; spirit: number }>> = {
  human: { strength: 0, agility: 0, stamina: 0, intellect: 0, spirit: 0 },
  dwarf: { strength: 5, agility: -4, stamina: 1, intellect: -1, spirit: -1 },
  night_elf: { strength: -4, agility: 4, stamina: 0, intellect: 0, spirit: 0 },
  undead: { strength: -1, agility: -2, stamina: 0, intellect: -2, spirit: 5 },
  gnome: { strength: -5, agility: 2, stamina: 0, intellect: 3, spirit: 0 },
  troll: { strength: 1, agility: 2, stamina: 0, intellect: -4, spirit: 1 },
  blood_elf: { strength: -3, agility: 2, stamina: 0, intellect: 3, spirit: -2 },
  draenei: { strength: 1, agility: -3, stamina: 0, intellect: 0, spirit: 2 },
  goblin: { strength: -3, agility: 2, stamina: 0, intellect: 3, spirit: -2 },
  worgen: { strength: 3, agility: 2, stamina: 0, intellect: -4, spirit: -1 },
}

export const MANA_PER_INTELLECT = 15
/** Spell crit percent per point of Intellect at level 85. */
export const SPELL_CRIT_PER_INTELLECT = 0.0015
/** Spell power per point of Intellect (the first 10 Intellect do not count). */
export const SPELL_POWER_PER_INTELLECT = 1
/** Mp5 in combat is 5% of the base mana pool. */
export const COMBAT_MP5_OF_BASE_MANA = 0.05
/** Class spell scaling at level 85 (multiplies each spell's base coefficient). */
export const MAGE_SPELL_SCALING = 937.33008
/** Spell crit damage: 1.5 x 1.33 (the mage's own bonus), 3% more with a meta gem. */
export const MAGE_CRIT_MULTIPLIER = 1 + (1.5 * 1.33 - 1)
export const META_CRIT_BONUS = 1.03

/** Spirit-based regeneration per second (out of combat; in combat a fire mage gets none of it). */
export const spiritRegenPerSecond = (spirit: number, intellect: number): number => 0.001 + spirit * Math.sqrt(intellect) * 0.003345
