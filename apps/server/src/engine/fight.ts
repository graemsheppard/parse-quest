import {
  type AbilityId,
  type CombatEvent,
  type ConsumableInfo,
  type DamageSource,
  type FightResult,
  type FightSnapshot,
  type PlayerSnapshot,
  type Stats,
  effectAuraKey,
} from '@parse-quest/shared'
import type { BossDef } from '../data/bosses'
import { ABILITIES } from './abilities'
import {
  AP_PER_DPS,
  ANGER_MANAGEMENT_PERIOD_MS,
  ANGER_MANAGEMENT_RAGE_MULTIPLIER,
  ARMOR_CONSTANT,
  BATTLE_STANCE_DAMAGE,
  BERSERKER_STANCE_DAMAGE,
  DEFENSIVE_STANCE_DAMAGE,
  OPENER_WINDOW_MS,
  BLOOD_FRENZY_RAGE,
  BOSS_DODGE_PERCENT,
  BOSS_GLANCE_PERCENT,
  BOSS_MISS_PERCENT,
  CLASS_SPELL_SCALING,
  COOLDOWNS,
  CRIT_SUPPRESSION_PERCENT,
  DODGE_PER_EXPERTISE,
  DURATIONS,
  EXECUTE_MAX_EXTRA_RAGE,
  EXECUTE_PHASE_PERCENT,
  GCD_MS,
  GLANCE_DAMAGE,
  SPELL_QUEUE_MS,
  STANCE_SWAP_RAGE_BASE,
  STANCE_SWAP_RAGE_PER_TACTICAL_MASTERY,
  STRIKES_INTERNAL_COOLDOWN_MS,
  TICK_MS,
  TWO_HAND_NORMALIZED_SPEED,
  TWO_HAND_SPECIALIZATION,
  WHITE_RAGE_FACTOR,
  PREPOT_LEAD_MS,
} from './constants'

/** Raid-wide +3% damage (Communion / Arcane Tactics / Ferocious Inspiration). */
const COMMUNION_DAMAGE = 1.03

/** Spells that only apply a timed aura in this fight (the rest of their effect has nothing to act on). */
/** Gurthalak's tentacle: base Mind Flay tick damage by item (raid finder, normal, heroic), how long it stays, and how many can be out at once. */
const GURTHALAK_TICK: Record<number, number> = { 78487: 9881, 77191: 11155, 78478: 12591 }
const TENTACLE_MS = 12000
const TENTACLE_LIMIT = 10
const TENTACLE_CRIT_MULTIPLIER = 1.5
/** A level 88 boss resists this much of a spell that has no hit rating behind it. */
const SPELL_MISS_PERCENT = 17

const AURA_ONLY_MS: Record<string, number> = {
  sweeping_strikes: 10000,
  throwdown: 5000,
  sunder_armor: 30000,
  taunt: 3000,
  disarm: 10000,
  demoralizing_shout: 30000,
  intimidating_shout: 8000,
  challenging_shout: 6000,
  rallying_cry: 10000,
  berserker_rage: 10000,
  retaliation: 12000,
  shield_wall: 12000,
  shield_block: 10000,
  spell_reflection: 5000,
  intervene: 3000,
  enraged_regeneration: 10000,
  every_man_for_himself: 3000,
  stoneform: 8000,
  escape_artist: 3000,
  shadowmeld: 3000,
  gift_of_the_naaru: 15000,
  darkflight: 10000,
  will_of_the_forsaken: 3000,
  war_stomp: 2000,
}
import { PlayerSim, type AuraId, type DotInstance, type Timer } from './playerSim'
import { createRng, type Rng } from './rng'
import type { CombatSetup } from './setup'
import { MageActor, type MageHost } from './mage/mageActor'
import type { Sloppiness } from '../apl/sloppyBrain'
import type { MageSetup } from './mage/mageSetup'

interface CombatantBase {
  id: string
  name: string
  isBot: boolean
}
export type Combatant = (CombatantBase & { wowClass?: 'warrior'; setup: CombatSetup }) | (CombatantBase & { wowClass: 'mage'; setup: MageSetup; sloppiness?: Sloppiness })

export interface Brain {
  decide(fight: Fight, player: PlayerSim): AbilityId | null
}

export type CastCheck = { ok: true } | { ok: false; reason: string; retryInMs?: number }

export interface BossState {
  id: string
  name: string
  hp: number
  maxHp: number
  armor: number
  enrageMs: number
}

export interface FightOptions {
  /** Boss never dies; execute phase is the final 20% of the enrage timer (reference sim behaviour). */
  infiniteHealth?: boolean
  /** The fight clock starts this long before the pull (t = 0), so buffs and stances can be cast first. */
  prepullMs?: number
}

type Outcome = 'miss' | 'dodge' | 'glance' | 'hit' | 'crit'
type HitSource = 'auto' | 'special' | 'proc'
type School = 'physical' | 'fire' | 'nature'

interface AttackSpec {
  source: DamageSource
  hit: HitSource
  school: School
  /** white = single roll table, special = miss/dodge then crit roll, noAvoid = miss then crit roll, apply = no crit. */
  table: 'white' | 'special' | 'noAvoid' | 'apply' | 'critOnly'
  base: number
  /** Spell damage multiplier. */
  multiplier: number
  /** Sum of additive "damage done" bonuses. */
  additive: number
  bonusCrit: number
  critMultiplier: number
}

interface AttackResult {
  outcome: Outcome
  damage: number
  landed: boolean
}

export interface SourceStats {
  damage: number
  hits: number
  crits: number
  misses: number
  dodges: number
  glances: number
}

const SPEED_AURAS = new Set(['bloodlust', 'berserking', 'executioner'])
const PROC_TABLE = [0, 0.33, 0.66, 1]

/** What can be cast before the pull: nothing that damages the boss. */

export class Fight {
  now = 0
  finished = false
  bossDefeated = false
  readonly boss: BossState
  readonly players = new Map<string, PlayerSim>()
  /** Mages fight in the same room; they have their own spell engine but share the clock and the boss. */
  readonly mages = new Map<string, MageActor>()
  private readonly order: string[] = []
  readonly rng: Rng
  /** Per player and damage source totals, for diagnostics. */
  readonly breakdown = new Map<string, SourceStats>()
  private events: CombatEvent[] = []
  private heap: Timer[] = []
  private seq = 0
  private readonly infiniteHealth: boolean
  /** Raid armor reduction debuffs (Sunder / Faerie Fire / Expose Armor do not stack: best is 12%). */
  private readonly armorMultiplier = 0.88
  private readonly physicalDamageTaken = 1.04
  private readonly bleedDamageTaken = 1.3
  private readonly statAuras = new Map<string, Partial<Stats>>()
  /** Gurthalak's Tentacles of the Old Ones that are out, by owner: when each one leaves. */
  private readonly tentacles = new Map<string, number[]>()

  constructor(
    bossDef: BossDef,
    combatants: Combatant[],
    private readonly brains: Map<string, Brain>,
    seed: number,
    options: FightOptions = {},
  ) {
    this.boss = {
      id: bossDef.id,
      name: bossDef.name,
      // the listed health is for three fighters (you and the two bots); more or fewer scale it in proportion
      hp: Math.round((bossDef.hp * Math.max(1, combatants.length)) / 3),
      maxHp: Math.round((bossDef.hp * Math.max(1, combatants.length)) / 3),
      armor: bossDef.armor,
      enrageMs: bossDef.enrageMs,
    }
    this.infiniteHealth = options.infiniteHealth ?? bossDef.infiniteHealth ?? false
    this.now = -(options.prepullMs ?? 0)
    this.rng = createRng(seed)
    const fight = this
    const mageHost: MageHost = {
      now: () => fight.now,
      at: (timeMs, run) => {
        fight.at(Math.max(timeMs, fight.now), run)
      },
      isExecute: () => fight.isExecutePhase(),
      deal: (actor, source, amount, crit) => fight.applyDamage(actor, source, amount, crit),
      emit: (event) => fight.emit(event),
      get finished() {
        return fight.finished
      },
      fightRemainingMs: () => fight.fightRemainingMs(),
      engaged: () => fight.engaged,
    }
    for (const c of combatants) {
      this.order.push(c.id)
      if (c.wowClass === 'mage') {
        const rand = () => this.rng()
        this.mages.set(c.id, new MageActor(c.id, c.name, c.isBot, c.setup, mageHost, rand, this.boss.enrageMs / 1000, c.sloppiness))
      } else this.players.set(c.id, new PlayerSim(c.id, c.name, c.isBot, c.setup))
    }
    for (const p of this.players.values()) this.initPlayer(p)
    // the fight starts when the boss is first hit, or when the countdown runs out
    this.at(0, () => this.engage())
  }

  /** Fight time at which the boss was first hit; null while the countdown is still running. */
  private engagedAt: number | null = null

  get engaged(): boolean {
    return this.engagedAt !== null
  }

  /** Time since the pull in ms: negative during the countdown. */
  get combatTime(): number {
    return this.engagedAt === null ? this.now : this.now - this.engagedAt
  }

  /** The pull. Everything that ran off the start of the fight (auto attacks, the enrage, the bots) begins here. */
  private engage(): void {
    if (this.engagedAt !== null) return
    this.engagedAt = this.now
    this.at(this.now + this.boss.enrageMs, () => this.finish(false))
    for (const p of this.players.values()) this.startCombat(p)
    for (const m of this.mages.values()) m.engage(this.now)
  }

  // ---------------------------------------------------------------- scheduling

  at(time: number, fn: () => void): Timer {
    const timer: Timer = { at: time, seq: this.seq++, fn, cancelled: false }
    const heap = this.heap
    heap.push(timer)
    let i = heap.length - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.before(heap[parent], heap[i])) break
      ;[heap[parent], heap[i]] = [heap[i], heap[parent]]
      i = parent
    }
    return timer
  }

  private before(a: Timer, b: Timer): boolean {
    return a.at < b.at || (a.at === b.at && a.seq < b.seq)
  }

  private popTimer(): Timer {
    const heap = this.heap
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length > 0) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < heap.length && this.before(heap[l], heap[m])) m = l
        if (r < heap.length && this.before(heap[r], heap[m])) m = r
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i], heap[m]]
        i = m
      }
    }
    return top
  }

  private cancel(timer: Timer | null | undefined): void {
    if (timer) timer.cancelled = true
  }

  private runUntil(target: number): void {
    while (!this.finished && this.heap.length > 0 && this.heap[0].at <= target) {
      const timer = this.popTimer()
      if (timer.cancelled) continue
      this.now = Math.max(this.now, timer.at)
      timer.fn()
      if (!this.finished) this.actAll()
    }
    if (!this.finished) this.now = Math.max(this.now, target)
  }

  /** Advance to a point in time (the room's real-time clock) and return what happened. */
  stepTo(time: number): CombatEvent[] {
    if (!this.finished) this.runUntil(time)
    return this.takeEvents()
  }

  /** Advance to a specific time (headless simulation). */
  advanceTo(time: number): void {
    this.runUntil(time)
    this.takeEvents()
  }

  takeEvents(): CombatEvent[] {
    const out = this.events
    this.events = []
    return out
  }

  emit(event: Omit<CombatEvent, 't'>): void {
    this.events.push({ t: this.combatTime, ...event })
  }

  // ---------------------------------------------------------------- init

  private initPlayer(p: PlayerSim): void {
    // starts in Battle Stance
    this.gain(p, 'battle_stance', Infinity)
  }

  /** What starts with the pull: the first swing, Anger Management and what the bots drank beforehand. */
  private startCombat(p: PlayerSim): void {
    const s = p.setup
    p.swingAt = this.now
    p.swingTimer = this.at(this.now, () => this.swing(p))
    // Anger Management: +1 rage every 3s
    const tick = () => {
      p.addRage(1)
      this.at(this.now + ANGER_MANAGEMENT_PERIOD_MS, tick)
    }
    this.at(this.now + ANGER_MANAGEMENT_PERIOD_MS, tick)
    // bots drink their pre-pull potion 1s before the pull (so it has 1s less duration and its cooldown is already running); people drink theirs themselves
    const prepot = s.consumables.prepot
    if (prepot && this.brains.has(p.id)) {
      p.prepotDrunk = true
      this.drinkPotion(p, prepot, PREPOT_LEAD_MS)
      p.cooldowns.set('potion', COOLDOWNS.potion - PREPOT_LEAD_MS)
    }
    if (s.env.bloodlust) this.at(this.now, () => this.gain(p, 'bloodlust', DURATIONS.bloodlust))
  }

  // ---------------------------------------------------------------- auras

  gain(
    p: PlayerSim,
    id: AuraId,
    durationMs: number,
    opts: { addStack?: boolean; maxStacks?: number; stats?: Partial<Stats>; stackStats?: Partial<Stats> } = {},
  ): void {
    const existing = p.auras.get(id)
    const stacksBefore = existing?.stacks ?? 0
    const stacks = opts.addStack ? Math.min(opts.maxStacks ?? 1, stacksBefore + 1) : Math.max(1, stacksBefore)
    const apply = () => {
      this.cancel(existing?.timer)
      const instance = {
        expiresAt: Number.isFinite(durationMs) ? this.now + durationMs : Infinity,
        stacks,
        timer: null as Timer | null,
      }
      if (Number.isFinite(durationMs)) instance.timer = this.at(instance.expiresAt, () => this.drop(p, id))
      p.auras.set(id, instance)
    }
    if (SPEED_AURAS.has(id)) this.withSpeedChange(p, apply)
    else apply()
    if (existing && opts.stackStats && stacks > stacksBefore) this.addStats(p, id, opts.stackStats)
    if (!existing) {
      if (opts.stats ?? opts.stackStats) this.applyStats(p, id, opts.stats ?? opts.stackStats!)
      if (id !== 'battle_stance' && id !== 'berserker_stance') this.emit({ type: 'buff_gain', sourceId: p.id, buffId: id })
    }
    if (id === 'rage_of_the_ages') p.attackPowerBonus = 1 + 0.01 * stacks
  }

  drop(p: PlayerSim, id: AuraId): void {
    const instance = p.auras.get(id)
    if (!instance) return
    this.cancel(instance.timer)
    const remove = () => p.auras.delete(id)
    if (SPEED_AURAS.has(id)) this.withSpeedChange(p, remove)
    else remove()
    const stats = this.statAuras.get(`${p.id}:${id}`)
    if (stats) this.removeStats(p, id, stats)
    if (id === 'rage_of_the_ages') p.attackPowerBonus = 1
    if (id === 'accelerated') {
      const perStack = p.setup.trinkets.some((t) => t.itemId === 69167) ? 92 : 82
      p.dyn.critRating -= perStack * instance.stacks
    }
    if (id === 'battle_stance' || id === 'berserker_stance') return
    this.emit({ type: 'buff_fade', sourceId: p.id, buffId: id })
  }

  private applyStats(p: PlayerSim, id: AuraId, stats: Partial<Stats>): void {
    this.statAuras.set(`${p.id}:${id}`, stats)
    for (const [k, v] of Object.entries(stats)) p.dyn[k as keyof Stats] += v ?? 0
  }

  /** One more stack of a stacking stat buff: its stats go on top of what is already applied, and come off together. */
  private addStats(p: PlayerSim, id: AuraId, stats: Partial<Stats>): void {
    const key = `${p.id}:${id}`
    const total: Partial<Stats> = { ...(this.statAuras.get(key) ?? {}) }
    for (const [k, v] of Object.entries(stats)) {
      total[k as keyof Stats] = (total[k as keyof Stats] ?? 0) + (v ?? 0)
      p.dyn[k as keyof Stats] += v ?? 0
    }
    this.statAuras.set(key, total)
  }

  private removeStats(p: PlayerSim, id: AuraId, stats: Partial<Stats>): void {
    this.statAuras.delete(`${p.id}:${id}`)
    for (const [k, v] of Object.entries(stats)) p.dyn[k as keyof Stats] -= v ?? 0
  }

  private withSpeedChange(p: PlayerSim, change: () => void): void {
    const before = p.meleeSpeed
    change()
    const after = p.meleeSpeed
    if (!p.swingTimer || before === after) return
    const remaining = Math.max(0, p.swingAt - this.now) * (before / after)
    this.rescheduleSwing(p, this.now + remaining)
  }

  private rescheduleSwing(p: PlayerSim, at: number): void {
    if (!this.engaged) return // auto attacks start with the pull
    this.cancel(p.swingTimer)
    p.swingAt = at
    p.swingTimer = this.at(at, () => this.swing(p))
  }

  private delayMelee(p: PlayerSim, ms: number): void {
    if (ms <= 0) return
    this.rescheduleSwing(p, Math.max(p.swingAt, this.now) + ms)
  }

  // ---------------------------------------------------------------- fight state

  isExecutePhase(): boolean {
    if (this.infiniteHealth) return this.combatTime >= this.boss.enrageMs * (1 - EXECUTE_PHASE_PERCENT / 100)
    return this.boss.hp / this.boss.maxHp <= EXECUTE_PHASE_PERCENT / 100
  }

  fightRemainingMs(): number {
    return Math.max(0, this.boss.enrageMs - this.combatTime)
  }

  private finish(defeated: boolean): void {
    this.finished = true
    this.bossDefeated = defeated
  }

  private entry(p: { id: string }, source: DamageSource): SourceStats {
    const key = `${p.id}:${source}`
    let entry = this.breakdown.get(key)
    if (!entry) {
      entry = { damage: 0, hits: 0, crits: 0, misses: 0, dodges: 0, glances: 0 }
      this.breakdown.set(key, entry)
    }
    return entry
  }

  private applyDamage(p: { id: string; damage: number }, source: DamageSource, amount: number, crit: boolean): void {
    if (this.finished || amount <= 0) return
    if (amount > 0) this.engage()
    const dealt = this.infiniteHealth ? amount : Math.min(amount, this.boss.hp)
    p.damage += dealt
    const entry = this.entry(p, source)
    entry.damage += dealt
    if (p instanceof MageActor) {
      if (crit) entry.crits++
      else entry.hits++
    }
    this.emit({ type: 'damage', sourceId: p.id, abilityId: source, amount: dealt, crit })
    if (!this.infiniteHealth) {
      this.boss.hp -= dealt
      if (this.boss.hp <= 0) this.finish(true)
    }
  }

  private count(p: PlayerSim, source: DamageSource, outcome: Outcome): void {
    const entry = this.entry(p, source)
    if (outcome === 'miss') entry.misses++
    else if (outcome === 'dodge') entry.dodges++
    else if (outcome === 'glance') entry.glances++
    else if (outcome === 'crit') entry.crits++
    else entry.hits++
  }

  // ---------------------------------------------------------------- damage model

  /** Damage dealt multipliers that apply to every school (stance). */
  private stanceMultiplier(p: PlayerSim): number {
    const stance = p.stance === 'battle' ? BATTLE_STANCE_DAMAGE : p.stance === 'berserker' ? BERSERKER_STANCE_DAMAGE : p.stance === 'defensive' ? DEFENSIVE_STANCE_DAMAGE : 1
    return stance * COMMUNION_DAMAGE
  }

  /** Physical-only damage dealt multipliers. */
  private physicalMultiplier(p: PlayerSim): number {
    let m = TWO_HAND_SPECIALIZATION
    if (p.has('wrecking_crew')) m *= 1 + 0.05 * p.rank('wreckingCrew')
    if (p.has('burning_rage')) m *= 1.1
    return m
  }

  private armorReduction(p: PlayerSim): number {
    if (p.has('colossus_smash')) return 1
    const armor = this.boss.armor * this.armorMultiplier * (p.has('shattering_throw') ? 0.8 : 1)
    return 1 - armor / (armor + ARMOR_CONSTANT)
  }

  private weaponRoll(p: PlayerSim): number {
    const w = p.setup.weapon
    return w.minDamage + (w.maxDamage - w.minDamage) * this.rng()
  }

  private weaponDamage(p: PlayerSim, normalized: boolean): number {
    const w = p.setup.weapon
    const speed = normalized ? TWO_HAND_NORMALIZED_SPEED : w.speed
    return this.weaponRoll(p) + (speed * p.attackPower) / AP_PER_DPS
  }

  private averageWeaponDamage(p: PlayerSim): number {
    const w = p.setup.weapon
    return (w.minDamage + w.maxDamage) / 2 + (w.speed * p.attackPower) / AP_PER_DPS
  }

  private critChance(p: PlayerSim, bonus: number): number {
    return Math.max(0, p.critPercent + bonus - CRIT_SUPPRESSION_PERCENT) / 100
  }

  private missChance(p: PlayerSim): number {
    return Math.max(0, BOSS_MISS_PERCENT - p.hitPercent) / 100
  }

  private dodgeChance(p: PlayerSim): number {
    return Math.max(0, BOSS_DODGE_PERCENT - p.expertise * DODGE_PER_EXPERTISE) / 100
  }

  private resolve(p: PlayerSim, spec: AttackSpec): AttackResult {
    let outcome: Outcome
    const miss = this.missChance(p)
    const crit = this.critChance(p, spec.bonusCrit)
    if (spec.table === 'white') {
      const dodge = this.dodgeChance(p)
      const glance = BOSS_GLANCE_PERCENT / 100
      const roll = this.rng()
      if (roll < miss) outcome = 'miss'
      else if (roll < miss + dodge) outcome = 'dodge'
      else if (roll < miss + dodge + glance) outcome = 'glance'
      else if (roll < miss + dodge + glance + crit) outcome = 'crit'
      else outcome = 'hit'
    } else if (spec.table === 'critOnly') {
      outcome = this.rng() < crit ? 'crit' : 'hit'
    } else {
      const dodge = spec.table === 'noAvoid' ? 0 : this.dodgeChance(p)
      const roll = this.rng()
      if (roll < miss) outcome = 'miss'
      else if (roll < miss + dodge) outcome = 'dodge'
      else if (spec.table !== 'apply' && this.rng() < crit) outcome = 'crit'
      else outcome = 'hit'
    }

    this.count(p, spec.source, outcome)
    if (outcome === 'miss' || outcome === 'dodge') {
      this.emit({ type: outcome, sourceId: p.id, abilityId: spec.source })
      return { outcome, damage: 0, landed: false }
    }

    let damage = spec.base * spec.multiplier * (1 + spec.additive) * this.stanceMultiplier(p)
    if (spec.school === 'physical') {
      damage *= this.physicalMultiplier(p) * this.physicalDamageTaken * this.armorReduction(p)
    }
    if (outcome === 'glance') damage *= GLANCE_DAMAGE
    if (outcome === 'crit') damage *= spec.critMultiplier
    return { outcome, damage, landed: true }
  }

  private deal(p: PlayerSim, spec: AttackSpec, result: AttackResult): void {
    if (result.landed) this.applyDamage(p, spec.source, result.damage, result.outcome === 'crit')
  }

  private baseSpec(p: PlayerSim, source: DamageSource, hit: HitSource, table: AttackSpec['table'], base: number): AttackSpec {
    return {
      source,
      hit,
      school: 'physical',
      table,
      base,
      multiplier: 1,
      additive: 0,
      bonusCrit: 0,
      critMultiplier: p.setup.critMultiplier,
    }
  }

  private impale(p: PlayerSim): number {
    return p.setup.critMultiplier + 0.1 * p.rank('impale')
  }

  /** Recklessness crit for special attacks. */
  private specialCrit(p: PlayerSim): number {
    return p.has('recklessness') ? 50 : 0
  }

  private slaughterBonus(p: PlayerSim): number {
    return 0.1 * p.stacks('slaughter')
  }

  // ---------------------------------------------------------------- on hit effects

  private onLanded(p: PlayerSim, spec: AttackSpec, result: AttackResult): void {
    const crit = result.outcome === 'crit'
    if (spec.source === 'auto_attack') {
      const bf = p.rank('bloodFrenzy')
      if (bf > 0 && this.rng() < 0.05 * bf) p.addRage(BLOOD_FRENZY_RAGE)
    }
    if (crit && spec.school === 'physical' && p.rank('deepWounds') > 0) this.procDeepWounds(p)

    // Sudden Death: any landed melee hit resets Colossus Smash
    const sd = p.rank('suddenDeath')
    if (sd > 0 && this.rng() < 0.03 * sd) {
      p.cooldowns.set('cs', this.now)
    }

    if (spec.source !== 'strikes_of_opportunity') this.tryStrikes(p)
    this.procItems(p, crit)
  }

  private tryStrikes(p: PlayerSim): void {
    if (this.now < (p.icds.get('soo') ?? -Infinity)) return
    if (this.rng() >= p.strikesChance) return
    p.icds.set('soo', this.now + STRIKES_INTERNAL_COOLDOWN_MS)
    const spec = this.baseSpec(p, 'strikes_of_opportunity', 'proc', 'special', this.weaponDamage(p, true))
    const result = this.resolve(p, spec)
    this.deal(p, spec, result)
    if (result.outcome === 'dodge') this.onDodge(p)
    if (result.landed) this.onLanded(p, spec, result)
  }

  private onDodge(p: PlayerSim): void {
    if (!p.has('taste_for_blood')) this.gain(p, 'overpower_ready', DURATIONS.overpowerReady)
  }

  private effectAuraId(itemId: number, name: string, onUse?: unknown): string {
    if (itemId === 65072) return 'rageheart'
    return effectAuraKey(name, onUse)
  }

  private procItems(p: PlayerSim, crit: boolean): void {
    const s = p.setup
    for (const t of s.trinkets) {
      const e = t.effect
      const id = t.itemId
      // Apparatus of Khaz'goroth: melee crits build Titanic Power (used by the on-use effect)
      if (id === 68972 || id === 69113) {
        if (crit && !p.has('blessing_of_the_shaper')) this.gain(p, 'titanic_power', 30000, { addStack: true, maxStacks: 5 })
        continue
      }
      // Vessel of Acceleration: melee crits stack crit rating
      if (id === 68995 || id === 69167) {
        if (crit) {
          const before = p.stacks('accelerated')
          this.gain(p, 'accelerated', 20000, { addStack: true, maxStacks: 5 })
          if (p.stacks('accelerated') > before) p.dyn.critRating += id === 69167 ? 92 : 82
        }
        continue
      }
      // Bone-Link Fetish: 15% chance (27s ICD) for a physical blast
      if (id === 77210 || id === 77982 || id === 78002) {
        if (this.now < (p.icds.get('bonelink') ?? -Infinity) || this.rng() >= 0.15) continue
        p.icds.set('bonelink', this.now + 27000)
        const v = [77982, 77210, 78002].indexOf(id)
        const min = [8029, 9063, 10230][v]
        const max = [12044, 13594, 15345][v]
        const mod = [0.598, 0.675, 0.762][v]
        const spec = this.baseSpec(p, 'bone_link_fetish', 'proc', 'critOnly', min + (max - min) * this.rng() + mod * p.attackPower)
        this.deal(p, spec, this.resolve(p, spec))
        continue
      }
      if (id === 62049 || id === 62051) {
        // Darkmoon Card: Hurricane, 1 proc per minute (wowsims)
        if (this.rng() >= (1 * s.weapon.speed) / 60) continue
        const spec = this.baseSpec(p, 'darkmoon_hurricane', 'proc', 'critOnly', 5250 + 3500 * this.rng())
        spec.school = 'nature'
        this.deal(p, spec, this.resolve(p, spec))
        continue
      }
      const icdKey = `trinket_${t.itemId}`
      // Fury of Angerforge is an on-use trinket in the data, so it has no proc entry: its Raw Fury stacks are built here
      if (t.itemId === 59461) {
        if (this.now < (p.icds.get(icdKey) ?? -Infinity) || this.rng() >= 0.5) continue
        p.icds.set(icdKey, this.now + 5000)
        this.gain(p, 'raw_fury', 15000, { addStack: true, maxStacks: 5 })
        continue
      }
      // Matrix Restabilizer: the highest of crit, haste and mastery
      if (id === 68994 || id === 69150) {
        if (this.now < (p.icds.get(icdKey) ?? -Infinity) || this.rng() >= 0.2) continue
        p.icds.set(icdKey, this.now + 105000)
        const st = p.setup.stats
        const best = (['critRating', 'hasteRating', 'masteryRating'] as const).reduce((a, b) => (st[b] + p.dyn[b] > st[a] + p.dyn[a] ? b : a))
        this.gain(p, 'matrix_restabilizer', 30000, { stats: { [best]: id === 69150 ? 1834 : 1624 } })
        continue
      }
      // Vial of Shadows: an extra physical attack
      if (id === 77207 || id === 77999) {
        if (this.now < (p.icds.get(icdKey) ?? -Infinity) || this.rng() >= 0.45) continue
        p.icds.set(icdKey, this.now + 9000)
        const [min, max] = id === 77999 ? [4546, 6819] : [4028, 6042]
        const spec = this.baseSpec(p, 'vial_of_shadows', 'proc', 'critOnly', min + (max - min) * this.rng())
        this.deal(p, spec, this.resolve(p, spec))
        continue
      }
      // Kiril, Fury of Beasts: a stack of Agility every second for ten seconds
      if (id === 77194 || id === 78473) {
        if (this.now < (p.icds.get(icdKey) ?? -Infinity) || this.rng() >= 0.15) continue
        p.icds.set(icdKey, this.now + 55000)
        this.gain(p, 'fury_of_the_beast', 20000, { addStack: true, maxStacks: 10, stackStats: { agility: 107 } })
        for (let k = 1; k < 10; k++) {
          this.at(this.now + k * 1000, () => {
            if (p.has('fury_of_the_beast')) this.gain(p, 'fury_of_the_beast', 20000, { addStack: true, maxStacks: 10, stackStats: { agility: 107 } })
          })
        }
        continue
      }
      if (!e.proc) continue
      // a proc only goes off for what it is worded for: a healing or spell trinket does nothing for a warrior, and crit-only ones need the crit
      if (e.trigger && e.trigger !== 'melee' && e.trigger !== 'any') continue
      if (e.onCrit && !crit) continue
      if (this.now < (p.icds.get(icdKey) ?? -Infinity)) continue
      const chance = e.proc.chance ?? ((e.proc.ppm ?? 0) * s.weapon.speed) / 60
      if (this.rng() >= chance) continue
      if (e.proc.icdMs) p.icds.set(icdKey, this.now + e.proc.icdMs)
      const aura = this.effectAuraId(t.itemId, e.name)
      if (e.maxStacks && e.maxStacks > 1) this.gain(p, aura, e.durationMs ?? 20000, { addStack: true, maxStacks: e.maxStacks, stackStats: e.stats })
      else this.gain(p, aura, e.durationMs ?? 20000, { stats: e.stats })
    }
    const gurthalak = s.trinkets.find((t) => GURTHALAK_TICK[t.itemId] !== undefined)
    if (gurthalak && this.rng() < 0.02) this.summonTentacle(p, GURTHALAK_TICK[gurthalak.itemId]!)
    if (s.landslide && this.rng() < (1 * s.weapon.speed) / 60) {
      this.gain(p, 'landslide', DURATIONS.landslide, { stats: { attackPower: 1000 } })
    }
    // Hurricane: about 1 proc per minute on a melee hit, +450 haste for 12 sec
    if (s.hurricane && this.rng() < (1 * s.weapon.speed) / 60) this.gain(p, 'hurricane', 12000, { stats: { hasteRating: 450 } })
    // Swordguard Embroidery (cloak): 15% on a damaging melee or ranged attack, 55 sec cooldown, +1000 attack power for 15 sec
    if (s.swordguard && this.now >= (p.icds.get('swordguard') ?? -Infinity) && this.rng() < 0.15) {
      p.icds.set('swordguard', this.now + 55000)
      this.gain(p, 'swordguard_embroidery', 15000, { stats: { attackPower: 1000 } })
    }
  }

  /** Gurthalak: a Tentacle of the Old Ones fights beside you for 12 sec, channelling Mind Flay (three ticks of shadow damage, then straight into the next one). */
  private summonTentacle(p: PlayerSim, tick: number): void {
    const out = (this.tentacles.get(p.id) ?? []).filter((end) => end > this.now)
    this.tentacles.set(p.id, out)
    if (out.length >= TENTACLE_LIMIT) return
    const end = this.now + TENTACLE_MS
    out.push(end)
    this.at(this.now + 1000 + 500 * this.rng(), () => this.tentacleFlay(p, end, tick))
  }

  private tentacleFlay(p: PlayerSim, end: number, tick: number): void {
    if (this.finished || this.now >= end) return
    // the tentacle borrows its owner's spell hit and crit; a miss is retried at once
    const hit = 1 - Math.max(0, SPELL_MISS_PERCENT - p.hitPercent) / 100
    if (this.rng() >= hit) {
      this.emit({ type: 'miss', sourceId: p.id, abilityId: 'mind_flay' })
      this.at(this.now + 1, () => this.tentacleFlay(p, end, tick))
      return
    }
    // the cast event is what plays the Mind Flay sound for the owner
    this.emit({ type: 'cast', sourceId: p.id, abilityId: 'mind_flay' })
    for (let i = 1; i <= 3; i++) {
      this.at(this.now + i * 1000, () => {
        if (this.finished || this.now > end) return
        const crit = this.rng() < this.critChance(p, 0)
        const damage = tick * TWO_HAND_SPECIALIZATION * (p.has('wrecking_crew') ? 1 + 0.05 * p.rank('wreckingCrew') : 1) * (crit ? TENTACLE_CRIT_MULTIPLIER : 1)
        this.count(p, 'mind_flay', crit ? 'crit' : 'hit')
        this.applyDamage(p, 'mind_flay', damage, crit)
      })
    }
    this.at(this.now + 3000, () => this.tentacleFlay(p, end, tick))
  }

  private procDeepWounds(p: PlayerSim): void {
    const rank = p.rank('deepWounds')
    const damageMultiplier = this.stanceMultiplier(p) * this.physicalMultiplier(p) * this.physicalDamageTaken
    const fresh = this.averageWeaponDamage(p) * damageMultiplier * 0.16 * rank
    const active = p.deepWounds && p.deepWounds.ticksLeft > 0
    const outstanding = active ? p.deepWounds!.tickDamage * p.deepWounds!.ticksLeft : 0
    const ticks = 6 + (active ? 1 : 0)
    this.cancel(p.deepWounds?.timer)
    const dot: DotInstance = {
      endsAt: this.now + DURATIONS.deepWounds,
      nextTickAt: this.now + DURATIONS.deepWoundsTick,
      tickDamage: (outstanding + fresh) / ticks,
      ticksLeft: 6,
      timer: null,
    }
    p.deepWounds = dot
    const tick = () => {
      if (p.deepWounds !== dot) return
      this.applyDamage(p, 'deep_wounds', dot.tickDamage * this.bleedDamageTaken, false)
      dot.ticksLeft--
      if (dot.ticksLeft > 0) {
        dot.nextTickAt += DURATIONS.deepWoundsTick
        dot.timer = this.at(dot.nextTickAt, tick)
      } else {
        p.deepWounds = null
      }
    }
    dot.timer = this.at(dot.nextTickAt, tick)
  }

  // ---------------------------------------------------------------- white swings

  private swing(p: PlayerSim): void {
    const storm = p.auras.get('bladestorm')
    if (storm) {
      this.rescheduleSwing(p, storm.expiresAt)
      return
    }
    const w = p.setup.weapon
    const spec = this.baseSpec(p, 'auto_attack', 'auto', 'white', this.weaponDamage(p, false))
    const result = this.resolve(p, spec)
    this.deal(p, spec, result)
    if (result.outcome === 'dodge') this.onDodge(p)
    // rage is generated by any non-miss white hit (dodges included), without crit bonus
    if (result.outcome !== 'miss') p.addRage(WHITE_RAGE_FACTOR * w.speed * ANGER_MANAGEMENT_RAGE_MULTIPLIER)
    if (result.landed) this.onLanded(p, spec, result)
    if (this.finished) return
    this.rescheduleSwing(p, this.now + (w.speed * 1000) / p.meleeSpeed)
  }

  // ---------------------------------------------------------------- casting

  private cooldownReadyAt(p: PlayerSim, id: AbilityId): number {
    let ready = -Infinity
    for (const group of Object.keys(ABILITIES[id].cooldowns(p))) {
      ready = Math.max(ready, p.cooldowns.get(group) ?? -Infinity)
    }
    return ready
  }

  /** Remaining cooldown for display and APL conditions. */
  cooldownRemaining(p: PlayerSim, id: AbilityId): number {
    return Math.max(0, this.cooldownReadyAt(p, id) - this.now)
  }

  costOf(p: PlayerSim, id: AbilityId): number {
    const def = ABILITIES[id]
    let cost = def.rageCost
    if (def.battleTrance && p.has('battle_trance')) return 0
    if (def.special && p.has('deadly_calm')) return 0
    if (id === 'heroic_strike' && p.has('volatile_outrage')) cost -= 10
    if (id === 'sunder_armor' && p.hasGlyph('furious_sundering')) cost *= 0.5
    return Math.max(0, cost)
  }

  /** Why a spell can't be used right now, ignoring timing (cooldown/GCD/cast) and resources. */
  private unusable(p: PlayerSim, id: AbilityId): string | null {
    const def = ABILITIES[id]
    if (def.requiresTalent && p.rank(def.requiresTalent) === 0) return 'talent'
    if (p.has('bladestorm')) return 'unusable'
    if (def.stances && !(p.stance && def.stances.includes(p.stance))) return 'stance'
    if (def.race && p.setup.race !== def.race) return 'unusable'
    if (def.opener && this.combatTime > OPENER_WINDOW_MS) return 'combat'
    switch (id) {
      case 'victory_rush':
        return 'unusable'
      case 'defensive_stance':
        if (p.stance === 'defensive') return 'unusable'
        break
      case 'rend':
        if (p.stance !== 'battle') return 'stance'
        break
      case 'overpower':
        if (p.stance !== 'battle') return 'stance'
        if (!p.has('taste_for_blood') && !p.has('overpower_ready')) return 'unusable'
        break
      case 'execute':
        if (!this.isExecutePhase()) return 'unusable'
        break
      case 'deadly_calm':
        if (p.has('inner_rage')) return 'unusable'
        break
      case 'inner_rage':
        if (p.has('deadly_calm') || p.has('inner_rage')) return 'unusable'
        break
      case 'battle_stance':
        if (p.stance === 'battle') return 'unusable'
        break
      case 'berserker_stance':
        if (p.stance === 'berserker') return 'unusable'
        break
      case 'blood_fury':
        if (p.setup.race !== 'orc') return 'unusable'
        break
      case 'synapse_springs':
        if (!p.setup.synapseSprings) return 'unusable'
        break
      case 'hyperspeed_accelerators':
        if (!p.setup.hyperspeed) return 'unusable'
        break
      case 'berserking':
        if (p.setup.race !== 'troll') return 'unusable'
        break
      case 'potion':
        if (!this.engaged) {
          if (p.prepotDrunk || !(p.setup.consumables.prepot ?? p.setup.consumables.potion)) return 'unusable'
        } else if (p.combatPotionDrunk || !p.setup.consumables.potion) return 'unusable'
        break
      case 'trinket1':
      case 'trinket2': {
        const t = p.setup.trinkets.find((x) => x.slot === id)
        if (!t?.effect.onUse || !this.trinketReady(p, t)) return 'unusable'
        break
      }
    }
    return null
  }

  evaluate(p: PlayerSim, id: AbilityId): CastCheck {
    const def = ABILITIES[id]
    if (this.finished) return { ok: false, reason: 'finished' }
    const bad = this.unusable(p, id)
    if (bad) return { ok: false, reason: bad }
    const hardcastLeft = p.casting ? p.casting.finishAt - this.now : 0
    if (hardcastLeft > 0) return { ok: false, reason: 'casting', retryInMs: hardcastLeft }
    const gcdLeft = def.gcd ? p.gcdReadyAt - this.now : 0
    if (gcdLeft > 0) return { ok: false, reason: 'gcd', retryInMs: gcdLeft }
    const cdLeft = this.cooldownReadyAt(p, id) - this.now
    if (cdLeft > 0) return { ok: false, reason: 'cooldown', retryInMs: cdLeft }
    if (p.rage < this.costOf(p, id)) return { ok: false, reason: 'rage' }
    return { ok: true }
  }

  /** Spell queue rules: hardcast, GCD and cooldowns must end within 400ms; rage and conditions must already be met. */
  canQueue(p: PlayerSim, id: AbilityId): boolean {
    const def = ABILITIES[id]
    if (this.finished || this.unusable(p, id)) return false
    if (p.casting && p.casting.finishAt - this.now > SPELL_QUEUE_MS) return false
    if (def.gcd && p.gcdReadyAt - this.now > SPELL_QUEUE_MS) return false
    if (this.cooldownReadyAt(p, id) - this.now > SPELL_QUEUE_MS) return false
    return p.rage >= this.costOf(p, id)
  }

  /** Rotation helper: can the spell be cast now, or queued within the 400ms window? */
  canCastOrQueue(p: PlayerSim, id: AbilityId): boolean {
    const def = ABILITIES[id]
    if (def.mcd && p.gcdReadyAt > this.now) return false
    return this.evaluate(p, id).ok || this.canQueue(p, id)
  }

  /** Cast immediately if possible, otherwise queue for the moment it becomes available. Returns whether it cast now. */
  castOrQueue(p: PlayerSim, id: AbilityId): boolean {
    if (this.evaluate(p, id).ok) return this.cast(p, id)
    if (!this.canQueue(p, id)) return false
    const def = ABILITIES[id]
    let fireAt = Math.max(p.casting?.finishAt ?? -Infinity, this.cooldownReadyAt(p, id), this.now)
    if (def.gcd) fireAt = Math.max(fireAt, p.gcdReadyAt)
    fireAt += 0.001 // the sim delays queued casts by 1ns to allow last-moment cancellation
    if (p.queued && p.queued.abilityId === id && Math.abs(p.queued.fireAt - fireAt) < 1e-6) return false
    if (p.queued) this.cancel(p.queued.timer)
    const timer = this.at(fireAt, () => {
      if (p.queued?.timer !== timer) return
      p.queued = null
      const check = this.evaluate(p, id)
      if (check.ok) this.cast(p, id)
      else this.emit({ type: 'cast_failed', sourceId: p.id, abilityId: id, reason: check.reason })
    })
    p.queued = { abilityId: id, fireAt, timer }
    return false
  }

  /** Player input (WebSocket). */
  queueCast(playerId: string, id: AbilityId): void {
    const mage = this.mages.get(playerId)
    if (mage) {
      if (!this.finished) mage.queueCast(id)
      return
    }
    const p = this.players.get(playerId)
    if (!p || this.finished) return
    const check = this.evaluate(p, id)
    if (!check.ok && !this.canQueue(p, id)) {
      this.emit({ type: 'cast_failed', sourceId: p.id, abilityId: id, reason: check.reason })
      return
    }
    this.castOrQueue(p, id)
  }

  private actAll(): void {
    for (const p of this.players.values()) {
      if (this.finished) return
      this.act(p)
    }
  }

  private act(p: PlayerSim): void {
    const brain = this.brains.get(p.id)
    if (!brain || !this.engaged) return // people use their own trinkets; bots wait for the pull
    this.autoCooldowns(p)
    for (let i = 0; i < 12 && !this.finished; i++) {
      const choice = brain.decide(this, p)
      if (!choice) return
      if (!this.castOrQueue(p, choice)) return
    }
  }

  /** Can this trinket's on-use effect do something right now (stack-based ones need their stacks)? */
  private trinketReady(p: PlayerSim, t: PlayerSim['setup']['trinkets'][number]): boolean {
    if (!t.effect.onUse) return false
    if (t.itemId === 68972 || t.itemId === 69113) return p.stacks('titanic_power') >= 1
    if (t.itemId === 59461) return p.stacks('raw_fury') >= 5
    // on-use trinkets with no damage effect (dodge, parry, spell power, health, resistances) still go on cooldown and show their buff
    return true
  }

  /** Apply an on-use trinket's effect (cooldowns are handled by the cast, or by autoCooldowns for bots). */
  private applyTrinketUse(p: PlayerSim, t: PlayerSim['setup']['trinkets'][number]): void {
    if (t.itemId === 68972 || t.itemId === 69113) {
      const stacks = p.stacks('titanic_power')
      const per = t.itemId === 69113 ? 575 : 508
      const s = p.setup.stats
      const best = (['critRating', 'hasteRating', 'masteryRating'] as const).reduce((a, b) => (s[b] + p.dyn[b] > s[a] + p.dyn[a] ? b : a))
      this.drop(p, 'titanic_power')
      this.gain(p, 'blessing_of_the_shaper', 15000, { stats: { [best]: per * stacks } })
    } else if (t.itemId === 59461) {
      this.drop(p, 'raw_fury')
      this.gain(p, 'forged_fury', 20000, { stats: { strength: 1926 } })
    } else {
      this.gain(p, this.effectAuraId(t.itemId, t.effect.name, t.effect.onUse), t.effect.durationMs ?? 20000, { stats: t.effect.stats })
    }
  }

  /** Bots fire on-use trinkets as soon as they are available, like the sim's "other cooldowns". */
  private autoCooldowns(p: PlayerSim): void {
    for (const t of p.setup.trinkets) {
      if (!t.effect.onUse) continue
      const key = `trinket_${t.itemId}`
      if (this.now < (p.cooldowns.get(key) ?? -Infinity) || this.now < (p.cooldowns.get('trinketShared') ?? -Infinity)) continue
      const worthIt = this.fightRemainingMs() > 120_000 || this.isExecutePhase()
      if (!worthIt || !this.trinketReady(p, t)) continue
      if (t.itemId === 68972 || t.itemId === 69113) {
        if (p.stacks('titanic_power') < 5) continue
        if (!p.has('colossus_smash') && this.cooldownRemaining(p, 'colossus_smash') < 6000) continue
      }
      this.applyTrinketUse(p, t)
      p.cooldowns.set(key, this.now + t.effect.onUse.cooldownMs)
      p.cooldowns.set('trinketShared', this.now + 20000)
    }
  }

  private wakeAt(time: number): void {
    this.at(time, () => undefined)
  }

  /** Perform a cast (validated first). */
  private cast(p: PlayerSim, id: AbilityId): boolean {
    const def = ABILITIES[id]
    if (!this.evaluate(p, id).ok) return false
    if (p.queued) {
      this.cancel(p.queued.timer)
      p.queued = null
    }
    const cost = this.costOf(p, id)
    // Battle Trance is consumed by the next affected spell
    if (def.battleTrance && p.has('battle_trance')) this.drop(p, 'battle_trance')
    p.addRage(-cost)
    if (def.gcd) {
      p.gcdReadyAt = this.now + GCD_MS
      this.wakeAt(p.gcdReadyAt)
    }
    for (const [group, duration] of Object.entries(def.cooldowns(p))) {
      p.cooldowns.set(group, this.now + duration)
      this.wakeAt(this.now + duration)
    }
    this.emit({ type: 'cast', sourceId: p.id, abilityId: id })

    const castMs = def.castTimeMs?.(p) ?? 0
    if (castMs > 0) {
      const finishAt = this.now + castMs
      const timer = this.at(finishAt, () => {
        p.casting = null
        this.effect(p, id, cost)
      })
      p.casting = { abilityId: id, finishAt, totalMs: castMs, timer }
      this.delayMelee(p, castMs)
      return true
    }
    this.effect(p, id, cost)
    return true
  }

  private refund(p: PlayerSim, cost: number): void {
    p.addRage(cost * 0.8)
  }

  /** Spell-specific effects once the cast has completed. */
  private effect(p: PlayerSim, id: AbilityId, cost: number): void {
    const S = CLASS_SPELL_SCALING
    const warAcademy = p.rank('warAcademy') * 0.05
    const glyph = (g: string) => (p.hasGlyph(g) ? 1 : 0)
    const cruelty = p.rank('cruelty') * 5
    const sets = p.setup.sets
    const t11 = sets.get('Earthen Warplate') ?? 0
    const t12 = sets.get('Molten Giant Warplate') ?? 0
    const t13 = sets.get('Colossal Dragonplate Battlegear') ?? 0

    const finish = (spec: AttackSpec, result: AttackResult) => {
      this.deal(p, spec, result)
      if (result.outcome === 'dodge') this.onDodge(p)
      if (!result.landed) {
        this.refund(p, cost)
        return
      }
      this.onLanded(p, spec, result)
    }

    switch (id) {
      case 'mortal_strike': {
        const spec = this.baseSpec(p, 'mortal_strike', 'special', 'special', 0.376 * S + this.weaponDamage(p, true))
        spec.multiplier = 1.5
        spec.additive = warAcademy + 0.1 * glyph('mortal_strike') + (t11 >= 2 ? 0.05 : 0) + this.slaughterBonus(p)
        spec.bonusCrit = this.specialCrit(p) + cruelty
        spec.critMultiplier = this.impale(p)
        const result = this.resolve(p, spec)
        finish(spec, result)
        if (result.landed) {
          this.triggerSlaughter(p)
          if (result.outcome === 'crit' && p.rank('wreckingCrew') > 0 && this.rng() < 0.5 * p.rank('wreckingCrew')) {
            this.gain(p, 'wrecking_crew', DURATIONS.wreckingCrew)
          }
          if (t12 >= 4 && this.rng() < 0.3) this.fieryAttack(p)
          if (t13 >= 4 && this.rng() < 0.13) this.gain(p, 'colossus_smash', DURATIONS.colossusSmash)
          this.battleTrance(p)
        }
        break
      }
      case 'colossus_smash': {
        const spec = this.baseSpec(p, 'colossus_smash', 'special', 'special', 120 + this.weaponDamage(p, true))
        spec.multiplier = 1.5
        spec.bonusCrit = this.specialCrit(p)
        const result = this.resolve(p, spec)
        finish(spec, result)
        if (result.landed) this.gain(p, 'colossus_smash', DURATIONS.colossusSmash)
        break
      }
      case 'overpower': {
        this.drop(p, 'taste_for_blood')
        this.drop(p, 'overpower_ready')
        const spec = this.baseSpec(p, 'overpower', 'special', 'noAvoid', this.weaponDamage(p, false))
        spec.multiplier = 1.25
        spec.additive = 0.1 * glyph('overpower') + this.slaughterBonus(p)
        spec.bonusCrit = this.specialCrit(p) + 20 * p.rank('tasteForBlood')
        spec.critMultiplier = this.impale(p)
        const result = this.resolve(p, spec)
        finish(spec, result)
        if (t11 >= 4) this.gain(p, 'rage_of_the_ages', DURATIONS.rageOfTheAges, { addStack: true, maxStacks: 3 })
        break
      }
      case 'slam': {
        const spec = this.baseSpec(p, 'slam', 'special', 'special', 0.383 * S + this.weaponDamage(p, true))
        spec.multiplier = 1.4503
        spec.additive = warAcademy + 0.1 * p.rank('improvedSlam') + this.slaughterBonus(p)
        spec.bonusCrit = this.specialCrit(p) + 5 * glyph('slam')
        spec.critMultiplier = this.impale(p)
        const result = this.resolve(p, spec)
        finish(spec, result)
        break
      }
      case 'heroic_strike': {
        const spec = this.baseSpec(p, 'heroic_strike', 'special', 'special', 8 + 0.6 * p.attackPower)
        const incite = p.rank('incite')
        const hadIncite = p.has('incite')
        spec.bonusCrit = this.specialCrit(p) + 5 * incite + (hadIncite ? 200 : 0)
        const result = this.resolve(p, spec)
        finish(spec, result)
        if (result.outcome === 'crit' && incite > 0) {
          if (hadIncite) this.drop(p, 'incite')
          else if (this.rng() < PROC_TABLE[incite]) this.gain(p, 'incite', DURATIONS.incite)
        }
        break
      }
      case 'execute': {
        const extra = Math.min(p.rage, EXECUTE_MAX_EXTRA_RAGE)
        // under Deadly Calm Execute takes no rage at all, not even the extra rage, but that rage still adds its damage
        if (!p.has('deadly_calm')) {
          p.addRage(-extra)
          const floor = 5 * p.rank('suddenDeath')
          if (p.rage < floor) p.addRage(floor - p.rage)
        }
        const ap = p.attackPower
        const base = 10 + ap * 0.437 + (ap * 0.874 - 1) * (extra / EXECUTE_MAX_EXTRA_RAGE)
        const spec = this.baseSpec(p, 'execute', 'special', 'special', base)
        spec.additive = this.slaughterBonus(p)
        spec.bonusCrit = this.specialCrit(p)
        const result = this.resolve(p, spec)
        finish(spec, result)
        if (result.landed) {
          const exec = p.rank('executioner')
          if (exec > 0 && this.rng() < 0.5 * exec) {
            this.gain(p, 'executioner', DURATIONS.executioner, { addStack: true, maxStacks: 5 })
          }
        }
        break
      }
      case 'rend': {
        const spec = this.baseSpec(p, 'rend', 'special', 'apply', 0)
        const result = this.resolve(p, spec)
        if (!result.landed) {
          if (result.outcome === 'dodge') this.onDodge(p)
          this.refund(p, cost)
          break
        }
        this.applyRend(p)
        this.onLanded(p, spec, result)
        break
      }
      case 'deadly_calm':
        this.gain(p, 'deadly_calm', DURATIONS.deadlyCalm)
        break
      case 'recklessness':
        this.gain(p, 'recklessness', DURATIONS.recklessness)
        break
      case 'inner_rage':
        this.gain(p, 'inner_rage', DURATIONS.innerRage)
        if (t13 >= 2) this.gain(p, 'volatile_outrage', DURATIONS.volatileOutrage)
        break
      case 'battle_stance':
      case 'berserker_stance':
      case 'defensive_stance':
        this.changeStance(p, id === 'battle_stance' ? 'battle' : id === 'defensive_stance' ? 'defensive' : 'berserker')
        break
      case 'cleave':
        this.abilityHit(p, id, cost, 6 + 0.45 * p.attackPower)
        break
      case 'thunder_clap':
        if (this.abilityHit(p, id, cost, 303 + 0.12 * p.attackPower).landed) this.gain(p, 'thunder_clap', 30000)
        break
      case 'hamstring':
        this.gain(p, 'hamstring', 15000)
        break
      case 'charge':
        p.addRage(15)
        break
      case 'intercept':
        this.abilityHit(p, id, cost, 0.12 * p.attackPower)
        break
      case 'heroic_leap':
        this.abilityHit(p, id, cost, 1 + 0.5 * p.attackPower)
        break
      case 'heroic_throw':
        this.abilityHit(p, id, cost, 12 + 0.5 * p.attackPower)
        break
      case 'shattering_throw':
        this.abilityHit(p, id, cost, 12 + 0.5 * p.attackPower)
        this.gain(p, 'shattering_throw', 10000)
        break
      case 'commanding_shout':
        p.addRage(20)
        this.gain(p, 'commanding_shout', p.hasGlyph('command') ? 240000 : 120000)
        // the Molten Giant 2-piece goes off for either shout
        if (t12 >= 2) this.gain(p, 'burning_rage', DURATIONS.burningRage - 3000 * p.rank('boomingVoice'))
        break
      case 'arcane_torrent':
        p.addRage(15)
        break
      case 'rocket_barrage': {
        const spec = this.baseSpec(p, id, 'special', 'special', 1 + 85 * 2)
        spec.school = 'fire'
        this.deal(p, spec, this.resolve(p, spec))
        break
      }
      case 'bladestorm':
        this.startBladestorm(p, cost)
        break
      case 'battle_shout':
        p.addRage(20)
        // its Strength and Agility are already part of the raid buffs from the start; the buff is shown so you can see it is up
        this.gain(p, 'battle_shout', p.hasGlyph('battle') ? 240000 : 120000)
        if (t12 >= 2) this.gain(p, 'burning_rage', DURATIONS.burningRage - 3000 * p.rank('boomingVoice'))
        break
      case 'blood_fury':
        this.gain(p, 'blood_fury', DURATIONS.bloodFury, { stats: { attackPower: 1169 } })
        break
      case 'synapse_springs':
        // raises the highest primary stat, which is Strength for a warrior
        this.gain(p, 'synapse_springs', DURATIONS.synapseSprings, { stats: { strength: 480 } })
        break
      case 'hyperspeed_accelerators':
        this.gain(p, 'hyperspeed_acceleration', 12000, { stats: { hasteRating: 240 } })
        break
      case 'berserking':
        this.gain(p, 'berserking', DURATIONS.berserking)
        break
      case 'potion':
        if (!this.engaged) {
          p.prepotDrunk = true
          this.drinkPotion(p, p.setup.consumables.prepot ?? p.setup.consumables.potion, 0)
        } else {
          p.combatPotionDrunk = true
          this.drinkPotion(p, p.setup.consumables.potion, 0)
        }
        break
      case 'trinket1':
      case 'trinket2': {
        const t = p.setup.trinkets.find((x) => x.slot === id)
        if (t) this.applyTrinketUse(p, t)
        break
      }
      case 'berserker_rage':
        if (p.hasGlyph('berserker_rage')) p.addRage(5)
        this.gain(p, id, AURA_ONLY_MS.berserker_rage!)
        break
      default: {
        // spells whose only effect in this fight is a timed buff or debuff
        const duration = AURA_ONLY_MS[id] ? AURA_ONLY_MS[id]! + (id === 'demoralizing_shout' && p.hasGlyph('demoralizing_shout') ? 15000 : 0) : 0
        if (duration) this.gain(p, id, duration)
      }
    }
  }

  /** A simple special attack on the target; refunds rage when it misses or is dodged. */
  private abilityHit(p: PlayerSim, id: AbilityId, cost: number, base: number, multiplier = 1): AttackResult {
    const spec = this.baseSpec(p, id, 'special', 'special', base)
    spec.multiplier = multiplier
    spec.bonusCrit = this.specialCrit(p)
    spec.critMultiplier = this.impale(p)
    const result = this.resolve(p, spec)
    this.deal(p, spec, result)
    if (result.outcome === 'dodge') this.onDodge(p)
    if (!result.landed) this.refund(p, cost)
    else this.onLanded(p, spec, result)
    return result
  }

  /** Whirlwinds for 6s: a 150% weapon hit now and every second after; no other abilities or white swings meanwhile. */
  private startBladestorm(p: PlayerSim, cost: number): void {
    const duration = 6000
    this.gain(p, 'bladestorm', duration)
    const hit = () => this.abilityHit(p, 'bladestorm', cost, this.weaponDamage(p, true), 1.5)
    hit()
    for (let i = 1; i <= 6; i++) this.at(this.now + i * 1000, () => !this.finished && hit())
    this.rescheduleSwing(p, Math.max(p.swingAt, this.now + duration))
  }

  private drinkPotion(p: PlayerSim, potion: ConsumableInfo | null, elapsedMs: number): void {
    if (!potion) return
    const { strength, agility } = potion.stats
    this.gain(p, 'potion', potion.duration * 1000 - elapsedMs, { stats: { strength: strength ?? 0, agility: agility ?? 0 } })
  }

  private fieryAttack(p: PlayerSim): void {
    const spec = this.baseSpec(p, 'fiery_attack', 'proc', 'special', this.weaponDamage(p, true))
    spec.school = 'fire'
    const result = this.resolve(p, spec)
    this.deal(p, spec, result)
  }

  private changeStance(p: PlayerSim, stance: 'battle' | 'defensive' | 'berserker'): void {
    const retained = STANCE_SWAP_RAGE_BASE + STANCE_SWAP_RAGE_PER_TACTICAL_MASTERY * p.rank('tacticalMastery')
    if (p.rage > retained) p.addRage(retained - p.rage)
    if (p.stance) this.drop(p, `${p.stance}_stance`)
    p.stance = stance
    this.gain(p, `${stance}_stance`, Infinity)
  }

  private battleTrance(p: PlayerSim): void {
    const rank = p.rank('battleTrance')
    if (rank === 0) return
    if (this.now < (p.icds.get('bt') ?? -Infinity)) return
    if (this.rng() >= 0.05 * rank) return
    p.icds.set('bt', this.now + DURATIONS.battleTranceInternalCooldown)
    this.gain(p, 'battle_trance', DURATIONS.battleTrance)
  }

  private triggerSlaughter(p: PlayerSim): void {
    const rank = p.rank('lambsToTheSlaughter')
    if (rank === 0) return
    if (p.rend && p.rend.ticksLeft > 0) this.applyRend(p)
    this.gain(p, 'slaughter', DURATIONS.slaughter, { addStack: true, maxStacks: rank })
  }

  // ---------------------------------------------------------------- Rend

  private applyRend(p: PlayerSim): void {
    this.cancel(p.rend?.timer)
    const tickBase = CLASS_SPELL_SCALING * 0.094 + 0.25 * this.averageWeaponDamage(p)
    const multiplier =
      this.stanceMultiplier(p) * this.physicalMultiplier(p) * this.physicalDamageTaken * this.bleedDamageTaken
    const critChance = this.critChance(p, 0)
    const critMultiplier = p.setup.critMultiplier
    const dot: DotInstance = {
      endsAt: this.now + DURATIONS.rend,
      nextTickAt: this.now + DURATIONS.rendTick,
      tickDamage: tickBase * multiplier,
      ticksLeft: 5,
      timer: null,
    }
    p.rend = dot
    const doTick = () => {
      const crit = this.rng() < critChance
      this.applyDamage(p, 'rend', dot.tickDamage * (crit ? critMultiplier : 1), crit)
      this.tasteForBlood(p)
    }
    const tick = () => {
      if (p.rend !== dot) return
      doTick()
      dot.ticksLeft--
      if (dot.ticksLeft > 0) {
        dot.nextTickAt += DURATIONS.rendTick
        dot.timer = this.at(dot.nextTickAt, tick)
      } else {
        p.rend = null
      }
    }
    // Rend ticks once on application
    doTick()
    dot.timer = this.at(dot.nextTickAt, tick)
  }

  private tasteForBlood(p: PlayerSim): void {
    const rank = p.rank('tasteForBlood')
    if (rank === 0) return
    if (this.now < (p.icds.get('tfb') ?? -Infinity)) return
    if (this.rng() >= PROC_TABLE[rank]) return
    p.icds.set('tfb', this.now + DURATIONS.tasteForBloodInternalCooldown)
    this.gain(p, 'taste_for_blood', DURATIONS.tasteForBlood)
  }

  // ---------------------------------------------------------------- reporting

  snapshot(events: CombatEvent[]): FightSnapshot {
    return {
      t: this.combatTime,
      boss: { id: this.boss.id, name: this.boss.name, hp: this.boss.hp, maxHp: this.boss.maxHp },
      players: this.order.map((id) => this.players.has(id) ? this.snapshotPlayer(this.players.get(id)!) : this.snapshotMage(this.mages.get(id)!)),
      events,
    }
  }

  result(): FightResult {
    const seconds = Math.max(this.combatTime, 1) / 1000
    const players = [...this.players.values(), ...this.mages.values()]
      .map((p) => ({ id: p.id, name: p.name, isBot: p.isBot, wowClass: this.mages.has(p.id) ? ('mage' as const) : ('warrior' as const), damage: p.damage, dps: p.damage / seconds }))
      .sort((a, b) => b.damage - a.damage)
    return { durationMs: Math.max(0, this.combatTime), bossDefeated: this.bossDefeated, players }
  }

  private tentacleBuff(p: PlayerSim): { id: string; remainingMs: number; stacks: number }[] {
    const out = (this.tentacles.get(p.id) ?? []).filter((end) => end > this.now)
    return out.length ? [{ id: 'tentacle_of_the_old_ones', remainingMs: Math.max(...out) - this.now, stacks: out.length }] : []
  }

  private snapshotMage(m: MageActor): PlayerSnapshot {
    const snap = m.snapshot(m.damage / (Math.max(this.combatTime, 1) / 1000))
    for (const [key, s] of this.breakdown) {
      if (key.startsWith(`${m.id}:`) && s.damage > 0) snap.sources.push({ id: key.slice(m.id.length + 1) as DamageSource, damage: s.damage, hits: s.hits + s.crits, crits: s.crits })
    }
    return snap
  }

  private snapshotPlayer(p: PlayerSim): PlayerSnapshot {
    const cooldowns: Partial<Record<AbilityId, number>> = {}
    for (const id of Object.keys(ABILITIES) as AbilityId[]) {
      const remaining = this.cooldownRemaining(p, id)
      if (remaining > 0) cooldowns[id] = remaining
    }
    const sources: PlayerSnapshot['sources'] = []
    for (const [key, s] of this.breakdown) {
      if (key.startsWith(`${p.id}:`) && s.damage > 0) sources.push({ id: key.slice(p.id.length + 1) as DamageSource, damage: s.damage, hits: s.hits + s.crits + s.glances, crits: s.crits })
    }
    const blocked = (Object.keys(ABILITIES) as AbilityId[]).filter((id) => this.unusable(p, id))
    const seconds = Math.max(this.combatTime, 1) / 1000
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      wowClass: 'warrior',
      rage: Math.round(p.rage),
      damage: p.damage,
      dps: p.damage / seconds,
      gcdRemainingMs: Math.max(0, p.gcdReadyAt - this.now),
      stance: p.stance,
      casting: p.casting ? { abilityId: p.casting.abilityId, remainingMs: p.casting.finishAt - this.now, totalMs: p.casting.totalMs } : null,
      cooldowns,
      sources,
      blocked,
      buffs: [
        ...[...p.auras]
          .filter(([id]) => id !== 'battle_stance' && id !== 'berserker_stance')
          .map(([id, a]) => ({ id, remainingMs: a.expiresAt - this.now, stacks: a.stacks })),
        ...this.tentacleBuff(p),
      ],
      rendRemainingMs: p.rend ? Math.max(0, p.rend.endsAt - this.now) : 0,
      deepWoundsRemainingMs: p.deepWounds ? Math.max(0, p.deepWounds.endsAt - this.now) : 0,
    }
  }
}
