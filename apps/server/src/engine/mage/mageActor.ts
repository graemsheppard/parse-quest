import type { AbilityId, AbilityInfo, BuffSnapshot, CombatEvent, DamageSource, PlayerSnapshot } from '@parse-quest/shared'
import { ITEMS_BY_ID } from '../../data/catalog'
import spellbook from '../../data/generated/spellbook.mage.json'
import type { Sloppiness } from '../../apl/sloppyBrain'
import { SPELL_QUEUE_MS } from '../constants'
import { MAGE_BASE } from './mageConstants'
import { MAGE_MANA_COST_PERCENT, MageSim, fireBrain, type MageSpellId } from './mageSim'
import type { MageSetup } from './mageSetup'

void ITEMS_BY_ID

/** What the fight gives a mage: a clock, a scheduler and a place to put damage. */
export interface MageHost {
  /** Fight time in milliseconds (negative before the pull). */
  now(): number
  at(timeMs: number, run: () => void): void
  isExecute(): boolean
  deal(actor: MageActor, source: DamageSource, amount: number, crit: boolean): void
  emit(event: Omit<CombatEvent, 't'>): void
  readonly finished: boolean
  fightRemainingMs(): number
  /** True once the boss has been hit (or the countdown has run out). */
  engaged(): boolean
}

export type MageCheck = { ok: true } | { ok: false; reason: string; retryInMs?: number }

type DirectSpell = 'fireball' | 'pyroblast' | 'scorch' | 'fireBlast' | 'livingBomb' | 'combustion' | 'flameOrb' | 'mirrorImage'

const SPELL_OF: Partial<Record<AbilityId, DirectSpell>> = {
  fireball: 'fireball',
  pyroblast: 'pyroblast',
  scorch: 'scorch',
  fire_blast: 'fireBlast',
  living_bomb: 'livingBomb',
  combustion: 'combustion',
  flame_orb: 'flameOrb',
  mirror_image: 'mirrorImage',
}

const SOURCE_OF: Record<MageSpellId, DamageSource> = {
  fireball: 'fireball',
  pyroblast: 'pyroblast',
  scorch: 'scorch',
  fireBlast: 'fire_blast',
  livingBomb: 'living_bomb',
  combustion: 'combustion',
  flameOrb: 'flame_orb',
  pyroblastDot: 'pyroblast_dot',
  livingBombDot: 'living_bomb_dot',
  livingBombExplosion: 'living_bomb_explosion',
  combustionDot: 'combustion_dot',
  ignite: 'ignite',
  flameOrbTick: 'flame_orb_tick',
  flameOrbExplosion: 'flame_orb_explosion',
  mirrorImage: 'mirror_image',
  mirrorImageHit: 'mirror_image_hit',
  avalanche: 'avalanche',
  darkmoonVolcano: 'darkmoon_volcano',
  cunningOfTheCruel: 'cunning_of_the_cruel',
  rathrak: 'rathrak',
}

export const MAGE_ABILITY_IDS: AbilityId[] = ['fireball', 'pyroblast', 'scorch', 'fire_blast', 'living_bomb', 'combustion', 'flame_orb', 'mirror_image', 'molten_armor', 'mage_armor', 'mana_gem', 'berserking', 'potion', 'trinket1', 'trinket2', 'synapse_springs', 'hyperspeed_accelerators']

/** Abilities that start before the pull (Pyroblast and Fireball only if they will land after it). */

/** Cast without using the global cooldown. */
const OFF_GCD = new Set<AbilityId>(['mana_gem', 'berserking', 'potion', 'combustion', 'trinket1', 'trinket2', 'synapse_springs', 'hyperspeed_accelerators'])

const COOLDOWNS_MS: Partial<Record<AbilityId, number>> = { fire_blast: 8000, combustion: 120000, flame_orb: 60000, mirror_image: 180000, mana_gem: 120000, berserking: 180000 }

export class MageActor {
  readonly sim: MageSim
  damage = 0
  casting: { abilityId: AbilityId; finishAt: number; totalMs: number } | null = null
  private queued: AbilityId | null = null
  private prepotDrunk = false
  /** Sim time (s) the potion cooldown ends; the pre-pull potion starts it too. */
  private potionReadyAt = -Infinity
  private combatPotionDrunk = false
  private wasCasting = false
  private pending: { id: AbilityId; readyAt: number } | null = null
  private actGen = 0
  private lastBotCast: AbilityId | null = null
  private readonly rand: () => number

  constructor(
    readonly id: string,
    readonly name: string,
    readonly isBot: boolean,
    readonly setup: MageSetup,
    private readonly host: MageHost,
    seed: () => number,
    private readonly durationSeconds: number,
    /** Bots only: late reactions and fumbled presses, already scaled to the difficulty. */
    private readonly skill?: Sloppiness,
  ) {
    this.rand = seed
    const potion = setup.consumables.potion
    this.sim = new MageSim(setup, {
      duration: durationSeconds,
      yards: 25,
      rand: seed,
      clock: () => host.now() / 1000,
      schedule: (time, run) => host.at(time * 1000, run),
      isExecute: () => host.isExecute(),
      engaged: () => host.engaged(),
      onDamage: (spell, amount, crit) => host.deal(this, SOURCE_OF[spell], amount, crit),
      potion: potion ? { durationMs: potion.duration * 1000, stats: potion.stats } : null,
    })
  }

  private get nowMs() {
    return this.host.now()
  }

  private spellOf(id: AbilityId): DirectSpell | undefined {
    return SPELL_OF[id]
  }

  /** Why a spell can't be used however long you wait. */
  private unusable(id: AbilityId): string | null {
    const sim = this.sim
    if (!MAGE_ABILITY_IDS.includes(id)) return 'unusable'
    switch (id) {
      case 'living_bomb':
        if (!sim.talent('livingBomb')) return 'talent'
        break
      case 'combustion':
        if (!sim.talent('combustion')) return 'talent'
        break
      case 'molten_armor':
        if (sim.armor === 'molten') return 'unusable'
        break
      case 'mage_armor':
        if (sim.armor === 'mage') return 'unusable'
        break
      case 'mana_gem':
        if (sim.gemsLeft <= 0) return 'unusable'
        break
      case 'synapse_springs':
        if (!this.setup.synapseSprings) return 'unusable'
        break
      case 'hyperspeed_accelerators':
        if (!this.setup.hyperspeed) return 'unusable'
        break
      case 'berserking':
        if (this.setup.race !== 'troll') return 'unusable'
        break
      case 'trinket1':
      case 'trinket2':
        if (!this.setup.trinkets.find((t) => t.slot === id)?.effect.onUse) return 'unusable'
        break
      case 'potion':
        if (!this.host.engaged()) {
          if (this.prepotDrunk || !(this.setup.consumables.prepot ?? this.setup.consumables.potion)) return 'unusable'
        } else if (this.combatPotionDrunk || !this.setup.consumables.potion) return 'unusable'
        break
    }
    return null
  }

  cooldownRemaining(id: AbilityId): number {
    const sim = this.sim
    const now = sim.t
    let readyAt = -Infinity
    switch (id) {
      case 'combustion':
        readyAt = sim.cooldowns.combustion
        break
      case 'flame_orb':
        readyAt = sim.cooldowns.flameOrb
        break
      case 'mirror_image':
        readyAt = sim.cooldowns.mirrorImage
        break
      case 'fire_blast':
        readyAt = sim.cooldowns.fireBlast
        break
      case 'mana_gem':
        readyAt = sim.cooldowns.manaGem
        break
      case 'berserking':
        readyAt = sim.cooldowns.berserking
        break
      case 'synapse_springs':
        readyAt = sim.cooldowns.synapse!
        break
      case 'hyperspeed_accelerators':
        readyAt = sim.cooldowns.hyperspeed!
        break
      case 'potion':
        readyAt = this.potionReadyAt
        break
      case 'trinket1':
      case 'trinket2':
        readyAt = Math.max(sim.cooldowns[id] ?? -Infinity, sim.cooldowns.trinketShared ?? -Infinity)
        break
    }
    return Math.max(0, (readyAt - now) * 1000)
  }

  castTimeMs(id: AbilityId): number {
    const spell = this.spellOf(id)
    return spell ? this.sim.castTime(spell) * 1000 : 0
  }

  costOf(id: AbilityId): number {
    const spell = this.spellOf(id)
    return spell ? this.sim.cost(spell) : 0
  }

  evaluate(id: AbilityId): MageCheck {
    const sim = this.sim
    if (this.host.finished) return { ok: false, reason: 'finished' }
    const bad = this.unusable(id)
    if (bad) return { ok: false, reason: bad }
    const onGcd = !OFF_GCD.has(id)
    const busy = (sim.busyUntil - sim.t) * 1000
    if (busy > 0) return { ok: false, reason: 'casting', retryInMs: busy }
    const gcd = (sim.gcdEnd - sim.t) * 1000
    if (onGcd && gcd > 0) return { ok: false, reason: 'gcd', retryInMs: gcd }
    const cd = this.cooldownRemaining(id)
    if (cd > 0) return { ok: false, reason: 'cooldown', retryInMs: cd }
    if (sim.mana < this.costOf(id)) return { ok: false, reason: 'mana' }
    return { ok: true }
  }

  canQueue(id: AbilityId): boolean {
    if (this.host.finished || this.unusable(id)) return false
    const sim = this.sim
    if ((sim.busyUntil - sim.t) * 1000 > SPELL_QUEUE_MS) return false
    const onGcd = !OFF_GCD.has(id)
    if (onGcd && (sim.gcdEnd - sim.t) * 1000 > SPELL_QUEUE_MS) return false
    if (this.cooldownRemaining(id) > SPELL_QUEUE_MS) return false
    return sim.mana >= this.costOf(id)
  }

  /** Cast now if possible, else line it up for when the current spell or global cooldown ends. */
  queueCast(id: AbilityId): void {
    const check = this.evaluate(id)
    if (check.ok) {
      this.cast(id)
      return
    }
    if (!this.canQueue(id)) {
      this.host.emit({ type: 'cast_failed', sourceId: this.id, abilityId: id, reason: check.reason })
      return
    }
    const wait = check.retryInMs ?? 0
    this.queued = id
    this.host.at(this.nowMs + wait + 1, () => {
      if (this.queued !== id) return
      this.queued = null
      if (this.evaluate(id).ok) this.cast(id)
    })
  }

  /** Perform a cast (already validated). */
  cast(id: AbilityId): boolean {
    if (!this.evaluate(id).ok) return false
    this.queued = null
    const sim = this.sim
    this.host.emit({ type: 'cast', sourceId: this.id, abilityId: id })
    const spell = this.spellOf(id)
    if (spell) {
      const castMs = this.castTimeMs(id)
      sim.cast(spell)
      if (castMs > 0) {
        this.casting = { abilityId: id, finishAt: this.nowMs + castMs, totalMs: castMs }
        this.host.at(this.nowMs + castMs, () => {
          this.casting = null
        })
      }
      return true
    }
    switch (id) {
      case 'molten_armor':
      case 'mage_armor':
        sim.setArmor(id === 'mage_armor' ? 'mage' : 'molten')
        sim.gcdEnd = sim.t + sim.gcd()
        break
      case 'mana_gem':
        sim.useManaGem()
        break
      case 'berserking':
        sim.useBerserking()
        break
      case 'synapse_springs':
        sim.useTinker('synapse')
        break
      case 'hyperspeed_accelerators':
        sim.useTinker('hyperspeed')
        break
      case 'trinket1':
      case 'trinket2': {
        const trinket = this.setup.trinkets.find((t) => t.slot === id)
        if (trinket) sim.useTrinket(trinket)
        break
      }
      case 'potion': {
        const pre = !this.host.engaged()
        const potion = pre ? (this.setup.consumables.prepot ?? this.setup.consumables.potion) : this.setup.consumables.potion
        if (pre) this.prepotDrunk = true
        else this.combatPotionDrunk = true
        this.potionReadyAt = sim.t + 60
        if (potion) sim.usePotion({ durationMs: potion.duration * 1000, stats: potion.stats })
        break
      }
    }
    return true
  }

  /** The pull: the fight clock the enrage runs on starts here. */
  engage(atMs: number): void {
    this.sim.opts.duration = atMs / 1000 + this.durationSeconds
    if (this.isBot) this.act()
  }

  /** Bots: take the next action when free. */
  act(): void {
    if (!this.isBot || !this.host.engaged() || this.host.finished) return
    const sim = this.sim
    if (!sim.free) {
      this.actAt(Math.max(sim.gcdEnd, sim.busyUntil) * 1000 + 1)
      return
    }
    const choice = fireBrain(sim)
    if (choice === 'wait') {
      this.pending = null
      this.actAt(this.nowMs + 50)
      return
    }
    const id: AbilityId = choice === 'fireBlast' ? 'fire_blast' : choice === 'livingBomb' ? 'living_bomb' : choice === 'flameOrb' ? 'flame_orb' : choice === 'mirrorImage' ? 'mirror_image' : choice === 'mageArmor' ? 'mage_armor' : choice === 'moltenArmor' ? 'molten_armor' : (choice as AbilityId)
    // chaining the same filler again is a habit, not a reaction: only a changed choice (a proc, a cooldown) is seen late
    const habit = id === this.lastBotCast && (id === 'fireball' || id === 'scorch')
    if (this.skill && !habit) {
      // like the warrior bots: the right press is seen late, and now and then fumbled
      if (this.pending?.id === id) {
        if (this.nowMs < this.pending.readyAt) {
          this.actAt(this.pending.readyAt)
          return
        }
        this.pending = null
      } else {
        const between = ([lo, hi]: [number, number]) => lo + (hi - lo) * this.rand()
        let delay = between(this.skill.reactionMs)
        if (this.rand() < this.skill.mistakeChance) delay += between(this.skill.mistakeMs)
        if (delay >= 1) {
          this.pending = { id, readyAt: this.nowMs + delay }
          this.actAt(this.nowMs + delay)
          return
        }
      }
    }
    this.lastBotCast = id
    if (this.evaluate(id).ok) this.cast(id)
    this.actAt(Math.max(this.nowMs + 1, Math.max(sim.gcdEnd, sim.busyUntil) * 1000 + 1))
  }

  /** Looks again at the given time; a later call replaces an earlier one so only one chain runs. */
  private actAt(ms: number): void {
    const gen = ++this.actGen
    this.host.at(ms, () => {
      if (gen === this.actGen) this.act()
    })
  }

  snapshot(dps: number): PlayerSnapshot {
    const sim = this.sim
    const now = sim.t
    const cooldowns: PlayerSnapshot['cooldowns'] = {}
    for (const id of MAGE_ABILITY_IDS) {
      const remaining = this.cooldownRemaining(id)
      if (remaining > 0) cooldowns[id] = remaining
    }
    const blocked = MAGE_ABILITY_IDS.filter((id) => this.unusable(id))
    const buffs: BuffSnapshot[] = []
    const add = (id: string, until: number, stacks = 1) => {
      if (until > now) buffs.push({ id, remainingMs: (until - now) * 1000, stacks })
    }
    add('hot_streak', sim.hotStreakUntil)
    if (sim.critStreak > 0) buffs.push({ id: 'heating_up', remainingMs: 3600000, stacks: 1 })
    buffs.push({ id: sim.armor === 'molten' ? 'molten_armor' : 'mage_armor', remainingMs: 3600000, stacks: 1 })
    add('berserking', sim.berserkingUntil)
    add('mirror_image', sim.mirrorImageUntil)
    add('potion', sim.potionUntil)
    for (const b of sim.procBuffs) add(b.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), b.until, b.stacks ?? 1)
    if (sim.stolenStacks > 0) add('stolen_time', sim.stolenUntil, sim.stolenStacks)
    const dot = (id: string, d: { endsAt: number } | null | undefined) => d && add(id, d.endsAt)
    if (sim.lb.length) buffs.push({ id: 'living_bomb', remainingMs: Math.max(...sim.lb.map((d) => d.endsAt - now)) * 1000, stacks: sim.lb.length })
    dot('pyroblast', sim.pyro)
    dot('ignite', sim.ignite)
    dot('combustion', sim.combustion)
    return {
      id: this.id,
      name: this.name,
      isBot: this.isBot,
      wowClass: 'mage',
      rage: 0,
      mana: Math.round(sim.mana),
      maxMana: Math.round(sim.maxMana),
      damage: this.damage,
      dps,
      gcdRemainingMs: Math.max(0, (sim.gcdEnd - now) * 1000),
      stance: null,
      casting: this.casting && this.casting.finishAt > this.nowMs ? { abilityId: this.casting.abilityId, remainingMs: this.casting.finishAt - this.nowMs, totalMs: this.casting.totalMs } : null,
      cooldowns,
      sources: [],
      blocked,
      buffs,
      rendRemainingMs: 0,
      deepWoundsRemainingMs: 0,
    }
  }
}

// ---------------------------------------------------------------- ability info for the API

const BOOK = new Map((spellbook as { id: string; icon: string; description: string }[]).map((s) => [s.id, s]))

const INFO: { id: AbilityId; name: string; description: string; cast: number; cooldown?: number; gcd?: boolean; talent?: string; pct?: number }[] = [
  { id: 'fireball', name: 'Fireball', description: 'Hurls a fiery ball that flies to the target and burns it. Can trigger Hot Streak and Ignite.', cast: 2500, pct: 9 },
  { id: 'pyroblast', name: 'Pyroblast', description: 'A slow, heavy fireball that also sets the target ablaze for 12s. Free and instant after Hot Streak.', cast: 3500, pct: 17 },
  { id: 'scorch', name: 'Scorch', description: 'A quick, cheap fire blast. Instant travel.', cast: 1500, pct: 8 },
  { id: 'fire_blast', name: 'Fire Blast', description: 'Instant fire damage. 8s cooldown (Impact resets it).', cast: 0, cooldown: 8000, pct: 21 },
  { id: 'living_bomb', name: 'Living Bomb', description: 'Burns the target for 12s, then explodes. At most three bombs at a time.', cast: 0, pct: 17, talent: 'livingBomb' },
  { id: 'combustion', name: 'Combustion', description: 'Adds up your Living Bomb, Pyroblast and Ignite damage into a 10s burn. 2 min cooldown.', cast: 0, cooldown: 120000, gcd: false, talent: 'combustion' },
  { id: 'flame_orb', name: 'Flame Orb', description: 'Sends an orb that burns the target for 15s. 1 min cooldown.', cast: 0, cooldown: 60000, pct: 6 },
  { id: 'mirror_image', name: 'Mirror Image', description: 'Summons three images for 30s that cast at your target. They only start once the fight does. 3 min cooldown.', cast: 0, cooldown: 180000, pct: 10 },
  { id: 'molten_armor', name: 'Molten Armor', description: 'Raises your critical strike chance.', cast: 0 },
  { id: 'mage_armor', name: 'Mage Armor', description: 'Restores mana every 5s instead of the crit bonus. Swap to it when mana runs low.', cast: 0 },
  { id: 'mana_gem', name: 'Mana Gem', description: 'Restores about 12,000 mana. Three gems, 2 min cooldown.', cast: 0, cooldown: 120000, gcd: false },
  { id: 'berserking', name: 'Berserking', description: 'Troll racial: 20% haste for 10s.', cast: 0, cooldown: 180000, gcd: false },
  { id: 'synapse_springs', name: 'Synapse Springs', description: 'Glove tinker (Engineering): +480 Intellect for 10s. 1 minute cooldown.', cast: 0, cooldown: 60000, gcd: false },
  { id: 'hyperspeed_accelerators', name: 'Hyperspeed Accelerators', description: 'Glove tinker (Engineering): +240 haste rating for 12s. 1 minute cooldown.', cast: 0, cooldown: 60000, gcd: false },
  { id: 'trinket1', name: 'Trinket 1', description: 'Uses the on-use effect of the trinket in the first slot. On-use trinkets share a 20 sec cooldown.', cast: 0, gcd: false },
  { id: 'trinket2', name: 'Trinket 2', description: 'Uses the on-use effect of the trinket in the second slot. On-use trinkets share a 20 sec cooldown.', cast: 0, gcd: false },
  { id: 'potion', name: 'Potion', description: 'Your combat potion, one before the pull and one in the fight.', cast: 0, gcd: false },
]

export function mageAbilityInfo(): AbilityInfo[] {
  return INFO.map((i) => ({
    id: i.id,
    name: i.name,
    description: i.description,
    rageCost: 0,
    manaCost: i.pct ? Math.round((i.pct / 100) * MAGE_BASE.mana) : undefined,
    cooldownMs: i.cooldown ?? 0,
    castTimeMs: i.cast,
    gcd: i.gcd ?? true,
    requiresTalent: i.talent,
    icon: BOOK.get(i.id)?.icon,
  }))
}

void MAGE_MANA_COST_PERCENT
