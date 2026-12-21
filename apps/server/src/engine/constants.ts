// Mechanics follow the wowsims Cataclysm (4.3.4) sim for a level 85 player against a level 88 raid boss.

export const TICK_MS = 100
/** Frame cadence sent to clients; the simulation itself is event driven. */
export const SPELL_QUEUE_MS = 400
/** Warrior abilities ignore haste, so the global cooldown is a flat 1.5s. */
export const GCD_MS = 1500
export const MAX_RAGE = 100

export const PLAYER_LEVEL = 85
export const BOSS_LEVEL = 88
/** Armor damage reduction: A / (A + (85 * 2167.5 - 158167.5)). */
export const ARMOR_CONSTANT = PLAYER_LEVEL * 2167.5 - 158167.5

export const BOSS_MISS_PERCENT = 8
export const BOSS_DODGE_PERCENT = 6.5
export const BOSS_GLANCE_PERCENT = 24
export const GLANCE_DAMAGE = 0.75
export const DODGE_PER_EXPERTISE = 0.25
/** Critical strike suppression against a +3 level target. */
export const CRIT_SUPPRESSION_PERCENT = 4.8

export const CLASS_SPELL_SCALING = 1125.2274
export const BASE_STATS = { strength: 189, agility: 123, stamina: 173 }
export const BASE_ATTACK_POWER = PLAYER_LEVEL * 3 - 20
export const AP_PER_STRENGTH = 2
export const AP_PER_DPS = 14
export const TWO_HAND_NORMALIZED_SPEED = 3.3
export const CRIT_PER_AGILITY = 0.0041
export const BASE_CRIT_MULTIPLIER = 2
export const META_GEM_CRIT_MULTIPLIER = 1.03

export const WHITE_RAGE_FACTOR = 6.5
export const ANGER_MANAGEMENT_RAGE_MULTIPLIER = 1.25
export const ANGER_MANAGEMENT_PERIOD_MS = 3000
export const BLOOD_FRENZY_RAGE = 20

export const TWO_HAND_SPECIALIZATION = 1.12
export const BATTLE_STANCE_DAMAGE = 1.05
export const BERSERKER_STANCE_DAMAGE = 1.1
export const DEFENSIVE_STANCE_DAMAGE = 0.9
/** Charge starts combat, so it only works in the first moments of the pull. */
export const OPENER_WINDOW_MS = 3000
export const STANCE_COOLDOWN_MS = 1000
export const STANCE_SWAP_RAGE_BASE = 25
export const STANCE_SWAP_RAGE_PER_TACTICAL_MASTERY = 25

export const MASTERY_BASE_PROC_PERCENT = 17.6
export const MASTERY_PROC_PER_POINT = 2.2
export const STRIKES_INTERNAL_COOLDOWN_MS = 100

export const EXECUTE_PHASE_PERCENT = 20
export const EXECUTE_MAX_EXTRA_RAGE = 20
export const HEROIC_STRIKE_COOLDOWN_MS = 3000

export const DURATIONS = {
  rend: 15000,
  rendTick: 3000,
  deepWounds: 6000,
  deepWoundsTick: 1000,
  colossusSmash: 6000,
  tasteForBlood: 9000,
  tasteForBloodInternalCooldown: 5000,
  overpowerReady: 5000,
  battleTrance: 15000,
  battleTranceInternalCooldown: 5000,
  slaughter: 15000,
  executioner: 9000,
  wreckingCrew: 12000,
  incite: 10000,
  deadlyCalm: 10000,
  recklessness: 12000,
  innerRage: 15000,
  burningRage: 12000,
  rageOfTheAges: 30000,
  volatileOutrage: 15000,
  bloodlust: 40000,
  bloodFury: 15000,
  berserking: 10000,
  potion: 25000,
  landslide: 12000,
  synapseSprings: 10000,
} as const

export const COOLDOWNS = {
  mortalStrike: 4500,
  colossusSmash: 20000,
  innerRage: 30000,
  deadlyCalm: 120000,
  recklessness: 300000,
  recklessnessDeadlyCalmLock: 12000,
  deadlyCalmRecklessnessLock: 10000,
  shouts: 60000,
  bloodFury: 120000,
  berserking: 180000,
  potion: 60_000,
  synapseSprings: 60_000,
} as const

/** How long before the pull the pre-pull potion is drunk. */
export const PREPOT_LEAD_MS = 1000

export const BLOODLUST_HASTE = 1.3
export const RAID_MELEE_HASTE = 1.1

/** The countdown before a pull, during which buffs and stances can be cast. */
export const PULL_COUNTDOWN_MS = 10000
