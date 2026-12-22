export const ABILITY_IDS = [
  'synapse_springs',
  'hyperspeed_accelerators',
  'trinket1',
  'trinket2',
  'rend',
  'mortal_strike',
  'colossus_smash',
  'overpower',
  'slam',
  'heroic_strike',
  'execute',
  'deadly_calm',
  'recklessness',
  'inner_rage',
  'battle_stance',
  'berserker_stance',
  'battle_shout',
  'blood_fury',
  'berserking',
  'potion',
  'cleave',
  'thunder_clap',
  'hamstring',
  'pummel',
  'charge',
  'intercept',
  'heroic_leap',
  'heroic_throw',
  'shattering_throw',
  'victory_rush',
  'sunder_armor',
  'taunt',
  'disarm',
  'commanding_shout',
  'demoralizing_shout',
  'intimidating_shout',
  'challenging_shout',
  'rallying_cry',
  'berserker_rage',
  'retaliation',
  'shield_wall',
  'shield_block',
  'spell_reflection',
  'intervene',
  'enraged_regeneration',
  'defensive_stance',
  'bladestorm',
  'sweeping_strikes',
  'throwdown',
  'every_man_for_himself',
  'stoneform',
  'escape_artist',
  'shadowmeld',
  'gift_of_the_naaru',
  'darkflight',
  'will_of_the_forsaken',
  'war_stomp',
  'arcane_torrent',
  'rocket_barrage',
  'fireball',
  'pyroblast',
  'scorch',
  'fire_blast',
  'living_bomb',
  'combustion',
  'flame_orb',
  'mirror_image',
  'molten_armor',
  'mage_armor',
  'mana_gem',
] as const

export type AbilityId = (typeof ABILITY_IDS)[number]

export const BUFF_IDS = [
  'synapse_springs',
  'hyperspeed_acceleration',
  'tentacle_of_the_old_ones',
  'swordguard_embroidery',
  'hurricane',
  'deadly_calm',
  'recklessness',
  'inner_rage',
  'taste_for_blood',
  'overpower_ready',
  'battle_trance',
  'slaughter',
  'colossus_smash',
  'executioner',
  'wrecking_crew',
  'incite',
  'battle_stance',
  'berserker_stance',
  'bloodlust',
  'blood_fury',
  'berserking',
  'potion',
  'rageheart',
  'raw_fury',
  'forged_fury',
  'landslide',
  'burning_rage',
  'rage_of_the_ages',
  'matrix_restabilizer',
  'fury_of_the_beast',
  'volatile_outrage',
  'sweeping_strikes',
  'bladestorm',
  'thunder_clap',
  'demoralizing_shout',
  'sunder_armor',
  'shattering_throw',
  'hamstring',
  'throwdown',
  'intimidating_shout',
  'challenging_shout',
  'rallying_cry',
  'berserker_rage',
  'retaliation',
  'shield_wall',
  'shield_block',
  'spell_reflection',
  'intervene',
  'enraged_regeneration',
  'defensive_stance',
  'disarm',
  'taunt',
  'commanding_shout',
  'battle_shout',
  'every_man_for_himself',
  'stoneform',
  'escape_artist',
  'shadowmeld',
  'gift_of_the_naaru',
  'darkflight',
  'will_of_the_forsaken',
  'war_stomp',
  'hot_streak',
  'heating_up',
  'molten_armor',
  'mage_armor',
  'stolen_time',
  'living_bomb',
  'pyroblast',
  'ignite',
  'combustion',
  'flame_orb',
  'mirror_image',
] as const

export type BuffId = (typeof BUFF_IDS)[number]

export type DamageSource = AbilityId | 'auto_attack' | 'strikes_of_opportunity' | 'deep_wounds' | 'fiery_attack' | 'bone_link_fetish' | 'pyroblast_dot' | 'living_bomb_dot' | 'living_bomb_explosion' | 'combustion_dot' | 'ignite' | 'flame_orb_tick' | 'flame_orb_explosion' | 'mirror_image_hit' | 'avalanche' | 'darkmoon_hurricane' | 'darkmoon_volcano' | 'vial_of_shadows' | 'cunning_of_the_cruel' | 'rathrak' | 'mind_flay'

export type DamageSchool = 'physical' | 'bleed' | 'fire' | 'nature' | 'shadow'

const MAGE_SOURCES = new Set<string>(['fireball', 'pyroblast', 'scorch', 'fire_blast', 'living_bomb', 'combustion', 'flame_orb', 'pyroblast_dot', 'living_bomb_dot', 'living_bomb_explosion', 'combustion_dot', 'ignite', 'flame_orb_tick', 'flame_orb_explosion', 'mirror_image', 'mirror_image_hit'])

/** Weapon enchant that hits for nature damage. */
const NATURE_SOURCES = new Set<string>(['avalanche', 'darkmoon_hurricane', 'rathrak'])

/** Which kind of damage a source deals, for meters. */
export function damageSchool(source: DamageSource): DamageSchool {
  if (source === 'rend' || source === 'deep_wounds') return 'bleed'
  if (source === 'fiery_attack' || source === 'rocket_barrage') return 'fire'
  if (source === 'cunning_of_the_cruel' || source === 'mind_flay') return 'shadow'
  if (NATURE_SOURCES.has(source)) return 'nature'
  if (MAGE_SOURCES.has(source) || source === 'darkmoon_volcano') return 'fire'
  return 'physical'
}

export interface AbilityInfo {
  id: AbilityId
  name: string
  description: string
  rageCost: number
  /** Mana spells: the cost in mana (rageCost is 0). */
  manaCost?: number
  cooldownMs: number
  castTimeMs: number
  gcd: boolean
  requiresTalent?: string
  /** Wowhead icon name (https://wow.zamimg.com/images/wow/icons/{size}/{icon}.jpg). */
  icon?: string
}

/** An entry in the spellbook: every spell a class can learn, simulated or not, plus racials and the combat potion. */
export interface SpellInfo {
  id: string
  name: string
  icon: string
  section: 'arms' | 'fire' | 'general' | 'racial' | 'items'
  /** Only set for racials. */
  race?: string
  cost?: string
  range?: string
  cast: string
  cooldown?: string
  requires?: string
  /** Only learned with this talent (a talent id): the spellbook hides it until a point is spent. */
  talent?: string
  description: string
}

export type CombatEventType =
  | 'cast'
  | 'damage'
  | 'miss'
  | 'dodge'
  | 'glance'
  | 'buff_gain'
  | 'buff_fade'
  | 'cast_failed'

export interface CombatEvent {
  t: number
  type: CombatEventType
  sourceId: string
  abilityId?: DamageSource
  amount?: number
  crit?: boolean
  buffId?: string
  reason?: string
}

export interface BuffSnapshot {
  id: string
  remainingMs: number
  stacks: number
}

export interface PlayerSnapshot {
  id: string
  name: string
  isBot: boolean
  wowClass?: 'warrior' | 'mage'
  rage: number
  mana?: number
  maxMana?: number
  damage: number
  dps: number
  gcdRemainingMs: number
  stance: 'battle' | 'defensive' | 'berserker' | null
  casting: { abilityId: AbilityId; remainingMs: number; totalMs: number } | null
  cooldowns: Partial<Record<AbilityId, number>>
  /** Damage done so far per source (abilities, auto attacks, bleeds, procs). */
  sources: { id: DamageSource; damage: number; hits: number; crits: number }[]
  /** Spells that can't be cast at all right now (wrong stance, no proc, not learned...), as opposed to merely on cooldown. */
  blocked: AbilityId[]
  buffs: BuffSnapshot[]
  rendRemainingMs: number
  deepWoundsRemainingMs: number
}

export interface BossSnapshot {
  id: string
  name: string
  hp: number
  maxHp: number
}

export interface FightSnapshot {
  t: number
  boss: BossSnapshot
  players: PlayerSnapshot[]
  events: CombatEvent[]
}

export interface FightResultEntry {
  id: string
  name: string
  isBot: boolean
  wowClass?: 'warrior' | 'mage'
  damage: number
  dps: number
}

export interface FightResult {
  durationMs: number
  bossDefeated: boolean
  players: FightResultEntry[]
}
