import type { AbilityId, AbilityInfo } from '@parse-quest/shared'
import abilityTooltipsJson from '../data/generated/abilityTooltips.json'
import { COOLDOWNS, GCD_MS } from './constants'
import type { PlayerSim } from './playerSim'

export interface AbilityDef {
  id: AbilityId
  name: string
  description: string
  rageCost: number
  gcd: boolean
  /** Off-GCD "major cooldown" style spells the rotation only fires on a free GCD. */
  mcd?: boolean
  /** Counts as a special attack (Deadly Calm, Recklessness). */
  special?: boolean
  /** Spell can consume Battle Trance. */
  battleTrance?: boolean
  requiresTalent?: string
  /** Cooldown groups this spell waits on, and how long it puts each on cooldown. */
  cooldowns: (p: PlayerSim) => Record<string, number>
  castTimeMs?: (p: PlayerSim) => number
  /** Doesn't refund rage when it misses. */
  noRefund?: boolean
  /** Stances the spell can be used in. */
  stances?: Stance[]
  /** Racial: only this race can use it. */
  race?: string
  /** Starts combat, so only usable at the pull. */
  opener?: boolean
}

export type Stance = 'battle' | 'defensive' | 'berserker'

const none = () => ({})

const CORE_ABILITIES: Partial<Record<AbilityId, AbilityDef>> = {
  rend: {
    id: 'rend',
    name: 'Rend',
    description: 'Bleed that ticks every 3s for 15s. Needs Battle Stance. Triggers Taste for Blood.',
    rageCost: 10,
    gcd: true,
    battleTrance: true,
    cooldowns: none,
  },
  mortal_strike: {
    id: 'mortal_strike',
    name: 'Mortal Strike',
    description: 'Normalized weapon strike. 4.5s cooldown.',
    rageCost: 20,
    gcd: true,
    special: true,
    battleTrance: true,
    cooldowns: () => ({ ms: COOLDOWNS.mortalStrike }),
  },
  colossus_smash: {
    id: 'colossus_smash',
    name: 'Colossus Smash',
    description: 'Strikes and ignores the target\'s armor for 6s. 20s cooldown.',
    rageCost: 20,
    gcd: true,
    special: true,
    battleTrance: true,
    cooldowns: () => ({ cs: COOLDOWNS.colossusSmash }),
  },
  overpower: {
    id: 'overpower',
    name: 'Overpower',
    description: 'Usable in Battle Stance after Taste for Blood or a dodge. Cannot be dodged.',
    rageCost: 5,
    gcd: true,
    special: true,
    cooldowns: none,
  },
  slam: {
    id: 'slam',
    name: 'Slam',
    description: 'Hasted cast that delays your next swing by its cast time.',
    rageCost: 15,
    gcd: true,
    special: true,
    battleTrance: true,
    castTimeMs: (p) => Math.max(0, 1500 - 500 * p.rank('improvedSlam')) / p.castSpeed,
    cooldowns: none,
  },
  heroic_strike: {
    id: 'heroic_strike',
    name: 'Heroic Strike',
    description: 'Instant, off the global cooldown. 3s cooldown shared with Cleave (halved by Inner Rage).',
    rageCost: 30,
    gcd: false,
    special: true,
    battleTrance: true,
    cooldowns: (p) => ({ hs: p.has('inner_rage') ? 1500 : 3000 }),
  },
  execute: {
    id: 'execute',
    name: 'Execute',
    description: 'Usable below 20% health. Spends up to 20 extra rage for more damage.',
    rageCost: 10,
    gcd: true,
    special: true,
    battleTrance: true,
    cooldowns: none,
  },
  deadly_calm: {
    id: 'deadly_calm',
    name: 'Deadly Calm',
    description: 'Special attacks cost no rage for 10s. Shares a lockout with Recklessness.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    requiresTalent: 'deadlyCalm',
    cooldowns: () => ({ dc: COOLDOWNS.deadlyCalm, lock: COOLDOWNS.deadlyCalmRecklessnessLock }),
  },
  recklessness: {
    id: 'recklessness',
    name: 'Recklessness',
    description: '+50% crit on special attacks for 12s. 5 minute cooldown.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ reck: COOLDOWNS.recklessness, lock: COOLDOWNS.recklessnessDeadlyCalmLock }),
  },
  inner_rage: {
    id: 'inner_rage',
    name: 'Inner Rage',
    description: 'Halves the Heroic Strike cooldown for 15s. Cannot be combined with Deadly Calm.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ ir: COOLDOWNS.innerRage }),
  },
  battle_stance: {
    id: 'battle_stance',
    name: 'Battle Stance',
    description: '+5% damage. Keeps up to 75 rage when swapping (Tactical Mastery).',
    rageCost: 0,
    gcd: false,
    cooldowns: () => ({ stance: 1000 }),
  },
  berserker_stance: {
    id: 'berserker_stance',
    name: 'Berserker Stance',
    description: '+10% damage.',
    rageCost: 0,
    gcd: false,
    cooldowns: () => ({ stance: 1000 }),
  },
  battle_shout: {
    id: 'battle_shout',
    name: 'Battle Shout',
    description: 'Generates 20 rage. 60s cooldown. Triggers Burning Rage with the Molten Giant 2-piece.',
    rageCost: 0,
    gcd: true,
    battleTrance: false,
    cooldowns: () => ({ shouts: COOLDOWNS.shouts }),
  },
  blood_fury: {
    id: 'blood_fury',
    name: 'Blood Fury',
    description: 'Orc racial: +1169 attack power for 15s.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ bf: COOLDOWNS.bloodFury }),
  },
  berserking: {
    id: 'berserking',
    name: 'Berserking',
    description: 'Troll racial: +20% haste for 10s.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ bers: COOLDOWNS.berserking }),
  },
  synapse_springs: {
    id: 'synapse_springs',
    name: 'Synapse Springs',
    description: 'Glove tinker (Engineering): +480 Strength for 10s. 1 minute cooldown.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ ss: COOLDOWNS.synapseSprings }),
  },
  hyperspeed_accelerators: {
    id: 'hyperspeed_accelerators',
    name: 'Hyperspeed Accelerators',
    description: 'Glove tinker (Engineering): +240 haste rating for 12s. 1 minute cooldown.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ hyper: COOLDOWNS.synapseSprings }),
  },
  trinket1: trinketAbility('trinket1'),
  trinket2: trinketAbility('trinket2'),
  potion: {
    id: 'potion',
    name: 'Golemblood Potion',
    description: '+1200 Strength for 25s. Once per fight.',
    rageCost: 0,
    gcd: false,
    mcd: true,
    cooldowns: () => ({ potion: COOLDOWNS.potion }),
  },
}

/** Manually used on-use trinket in a slot (off the GCD; all on-use trinkets share a 20s cooldown). */
function trinketAbility(slot: 'trinket1' | 'trinket2'): AbilityDef {
  return {
    id: slot,
    name: slot === 'trinket1' ? 'Trinket 1' : 'Trinket 2',
    description: 'Uses the on-use effect of the trinket in this slot.',
    rageCost: 0,
    gcd: false,
    cooldowns: (p) => {
      const t = p.setup?.trinkets?.find((x) => x.slot === slot)
      return { [slot]: t?.effect.onUse?.cooldownMs ?? 120_000, trinketShared: 20_000 }
    },
  }
}

const BD: Stance[] = ['battle', 'defensive']
const BB: Stance[] = ['battle', 'berserker']

function ability(id: AbilityId, name: string, description: string, o: { rage?: number; gcd?: boolean; cd?: number; group?: string; stances?: Stance[]; race?: string; opener?: boolean; talent?: string }): AbilityDef {
  const group = o.group ?? id
  return {
    id,
    name,
    description,
    rageCost: o.rage ?? 0,
    gcd: o.gcd ?? true,
    special: (o.rage ?? 0) > 0,
    cooldowns: o.cd ? () => ({ [group]: o.cd! }) : none,
    stances: o.stances,
    race: o.race,
    opener: o.opener,
    requiresTalent: o.talent,
  }
}

const SEC = 1000
/** The rest of the spellbook. Area effects only hit the single target, and effects with no target to act on are reduced to their cost and cooldown. */
const EXTRA_ABILITIES: Partial<Record<AbilityId, AbilityDef>> = {
  cleave: {
    ...ability('cleave', 'Cleave', 'Instant, off the global cooldown. Shares its cooldown with Heroic Strike. Hits the target only.', { rage: 30, gcd: false }),
    battleTrance: true,
    cooldowns: (p) => ({ hs: p.has('inner_rage') ? 1500 : 3000 }),
  },
  thunder_clap: ability('thunder_clap', 'Thunder Clap', 'Damages the target and slows its attacks for 30s.', { rage: 20, cd: 6 * SEC, stances: BD }),
  hamstring: ability('hamstring', 'Hamstring', 'Slows the target for 15s.', { rage: 10, stances: BB }),
  pummel: ability('pummel', 'Pummel', 'Interrupts spellcasting. Nothing to interrupt on this boss.', { rage: 10, gcd: false, cd: 10 * SEC }),
  charge: ability('charge', 'Charge', 'Generates 15 rage. Out of combat only, so you can only use it on the pull.', { gcd: false, cd: 15 * SEC, stances: ['battle'], opener: true }),
  intercept: ability('intercept', 'Intercept', 'Charges the target for a little damage.', { rage: 10, gcd: false, cd: 30 * SEC, stances: ['berserker'] }),
  heroic_leap: ability('heroic_leap', 'Heroic Leap', 'Leap onto the target for damage.', { gcd: false, cd: 60 * SEC }),
  heroic_throw: ability('heroic_throw', 'Heroic Throw', 'Throw your weapon at the target.', { cd: 60 * SEC }),
  shattering_throw: ability('shattering_throw', 'Shattering Throw', 'Throws your weapon, reducing the target\'s armor by 20% for 10s.', { rage: 25, cd: 300 * SEC, stances: ['battle'] }),
  victory_rush: ability('victory_rush', 'Victory Rush', 'Needs a kill within the last 20s. The only kill in this fight ends it, so it is never usable.', {}),
  sunder_armor: ability('sunder_armor', 'Sunder Armor', 'Reduces armor, but the raid already has this armor debuff.', { rage: 15 }),
  taunt: ability('taunt', 'Taunt', 'Defensive Stance only. No effect against a boss that is already attacking you.', { gcd: false, cd: 8 * SEC, stances: ['defensive'] }),
  disarm: ability('disarm', 'Disarm', 'Disarms the target for 10s.', { rage: 15, cd: 60 * SEC, stances: ['defensive'] }),
  commanding_shout: ability('commanding_shout', 'Commanding Shout', 'Generates 20 rage. 60s cooldown shared with Battle Shout.', { cd: COOLDOWNS.shouts, group: 'shouts' }),
  demoralizing_shout: ability('demoralizing_shout', 'Demoralizing Shout', 'Weakens the target for 30s.', { rage: 10 }),
  intimidating_shout: ability('intimidating_shout', 'Intimidating Shout', 'Fears the target for 8s.', { rage: 25, cd: 120 * SEC }),
  challenging_shout: ability('challenging_shout', 'Challenging Shout', 'Forces the target to attack you for 6s.', { rage: 5, cd: 180 * SEC }),
  rallying_cry: ability('rallying_cry', 'Rallying Cry', 'Raises maximum health for 10s.', { gcd: false, cd: 180 * SEC }),
  berserker_rage: ability('berserker_rage', 'Berserker Rage', 'Immune to fear for 10s.', { gcd: false, cd: 30 * SEC }),
  retaliation: ability('retaliation', 'Retaliation', 'Counterattacks melee hits for 12s.', { gcd: false, cd: 300 * SEC, stances: ['battle'] }),
  shield_wall: ability('shield_wall', 'Shield Wall', 'Reduces damage taken by 40% for 12s.', { gcd: false, cd: 300 * SEC, stances: ['defensive'] }),
  shield_block: ability('shield_block', 'Shield Block', 'Increases block chance for 10s.', { rage: 10, gcd: false, cd: 60 * SEC, stances: ['defensive'] }),
  spell_reflection: ability('spell_reflection', 'Spell Reflection', 'Reflects the next spell for 5s.', { rage: 15, gcd: false, cd: 25 * SEC, stances: BD }),
  intervene: ability('intervene', 'Intervene', 'Run to an ally. There is no ally to protect here.', { rage: 10, cd: 30 * SEC, stances: ['defensive'] }),
  enraged_regeneration: ability('enraged_regeneration', 'Enraged Regeneration', 'Regenerates health for 10s.', { rage: 15, gcd: false, cd: 180 * SEC }),
  defensive_stance: { ...ability('defensive_stance', 'Defensive Stance', 'Takes 10% less damage and deals 10% less.', { gcd: false }), cooldowns: () => ({ stance: 1000 }) },
  bladestorm: ability('bladestorm', 'Bladestorm', 'Strikes for 150% weapon damage every second for 6s. You cannot use other abilities or swing meanwhile.', { rage: 25, cd: 90 * SEC, talent: 'bladestorm' }),
  sweeping_strikes: ability('sweeping_strikes', 'Sweeping Strikes', 'Your attacks also hit a second target for 10s. There is only one target here.', { rage: 30, cd: 60 * SEC, stances: BB, talent: 'sweepingStrikes' }),
  throwdown: ability('throwdown', 'Throwdown', 'Stuns the target for 5s.', { rage: 15, cd: 45 * SEC, stances: ['battle'], talent: 'throwdown' }),
  every_man_for_himself: ability('every_man_for_himself', 'Every Man for Himself', 'Human racial: breaks stuns.', { gcd: false, cd: 120 * SEC, race: 'human' }),
  stoneform: ability('stoneform', 'Stoneform', 'Dwarf racial: 10% less damage taken for 8s.', { gcd: false, cd: 120 * SEC, race: 'dwarf' }),
  escape_artist: ability('escape_artist', 'Escape Artist', 'Gnome racial: breaks snares.', { gcd: false, cd: 90 * SEC, race: 'gnome' }),
  shadowmeld: ability('shadowmeld', 'Shadowmeld', 'Night elf racial: slip into the shadows.', { gcd: false, cd: 120 * SEC, race: 'night_elf' }),
  gift_of_the_naaru: ability('gift_of_the_naaru', 'Gift of the Naaru', 'Draenei racial: heals over 15s.', { gcd: false, cd: 180 * SEC, race: 'draenei' }),
  darkflight: ability('darkflight', 'Darkflight', 'Worgen racial: run faster for 10s.', { gcd: false, cd: 120 * SEC, race: 'worgen' }),
  will_of_the_forsaken: ability('will_of_the_forsaken', 'Will of the Forsaken', 'Undead racial: breaks fear and charm.', { gcd: false, cd: 120 * SEC, race: 'undead' }),
  war_stomp: ability('war_stomp', 'War Stomp', 'Tauren racial: stuns for 2s.', { gcd: false, cd: 120 * SEC, race: 'tauren' }),
  arcane_torrent: ability('arcane_torrent', 'Arcane Torrent', 'Blood elf racial: silences and gives 15 rage.', { gcd: false, cd: 120 * SEC, race: 'blood_elf' }),
  rocket_barrage: ability('rocket_barrage', 'Rocket Barrage', 'Goblin racial: fire damage to the target.', { gcd: false, cd: 120 * SEC, race: 'goblin' }),
}

export const ABILITIES = { ...CORE_ABILITIES, ...EXTRA_ABILITIES } as Record<AbilityId, AbilityDef>

export const GCD = GCD_MS

const ICONS = abilityTooltipsJson as Record<string, { icon: string }>

export function abilityInfo(): AbilityInfo[] {
  const dummy = { rank: () => 0, castSpeed: 1, has: () => false } as unknown as PlayerSim
  return Object.values(ABILITIES).map((def) => {
    const cds = def.cooldowns(dummy)
    return {
      id: def.id,
      name: def.name,
      description: def.description,
      rageCost: def.rageCost,
      cooldownMs: Math.max(0, ...Object.values(cds).filter((v) => v > 1000)),
      castTimeMs: def.castTimeMs?.(dummy) ?? 0,
      gcd: def.gcd,
      requiresTalent: def.requiresTalent,
      icon: ICONS[def.id]?.icon,
    }
  })
}
