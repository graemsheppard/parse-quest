export interface Stats {
  strength: number
  agility: number
  stamina: number
  /** Intellect and Spirit do nothing for warriors; kept so item tooltips match the game and for classes added later. */
  intellect: number
  spirit: number
  hitRating: number
  critRating: number
  expertiseRating: number
  masteryRating: number
  hasteRating: number
  /** Defensive ratings and PvP stats do nothing for a DPS, but they sit on items and can be reforged away, so they are kept. */
  dodgeRating: number
  parryRating: number
  resilienceRating: number
  spellPenetration: number
  attackPower: number
  armor: number
  /** Spell power on gear; a mage also gets 1 per point of Intellect. */
  spellPower: number
}

export type StatKey = keyof Stats

export const STAT_KEYS: readonly StatKey[] = [
  'strength',
  'agility',
  'stamina',
  'intellect',
  'spirit',
  'hitRating',
  'critRating',
  'expertiseRating',
  'masteryRating',
  'hasteRating',
  'dodgeRating',
  'parryRating',
  'resilienceRating',
  'spellPenetration',
  'attackPower',
  'armor',
  'spellPower',
]

export const emptyStats = (): Stats => ({
  strength: 0,
  agility: 0,
  stamina: 0,
  intellect: 0,
  spirit: 0,
  hitRating: 0,
  critRating: 0,
  expertiseRating: 0,
  masteryRating: 0,
  hasteRating: 0,
  dodgeRating: 0,
  parryRating: 0,
  resilienceRating: 0,
  spellPenetration: 0,
  attackPower: 0,
  armor: 0,
  spellPower: 0,
})

/** Level 85 rating conversions (same constants the wowsims Cataclysm sim uses). */
export const RATING_PER = {
  hitPercent: 120.1088,
  /** Spell hit rating per 1% (the caster hit cap of 17% is 1742 rating). */
  spellHitPercent: 102.4463,
  /** Expertise rating per expertise point; each point is 0.25% dodge/parry reduction. */
  expertisePoint: 30.027197,
  critPercent: 179.28004,
  hastePercent: 128.05716,
  masteryPoint: 179.28004,
} as const

/** Against a level 88 boss: 8% miss for melee. */
export const HIT_CAP_PERCENT = 8
/** 6.5% boss dodge / 0.25% per expertise point. */
export const EXPERTISE_CAP = 26

export interface CapStatus {
  current: number
  cap: number
  ratingNeeded: number
}

export interface DerivedStats {
  attackPower: number
  hitPercent: number
  expertise: number
  critPercent: number
  hastePercent: number
  masteryPoints: number
  strikesOfOpportunityChance: number
  armor: number
  /** Casters only. */
  spellPower?: number
  maxMana?: number
  caps: {
    hit: CapStatus
    expertise: CapStatus
  }
}
