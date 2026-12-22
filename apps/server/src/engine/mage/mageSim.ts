import { RATING_PER } from '@parse-quest/shared'
import { MAGE_SPELL_SCALING, SPELL_CRIT_PER_INTELLECT } from './mageConstants'
import type { MageSetup } from './mageSetup'

/**
 * Fire Mage spell engine, ported from wowsims/cata (sim/mage + fire). Single target.
 * Times are in seconds. The host supplies the clock and the scheduler, so the same engine runs inside a Fight
 * (driven by people and bots) or on its own through `runFireFight`.
 */

export type MageSpellId = 'fireball' | 'pyroblast' | 'scorch' | 'fireBlast' | 'livingBomb' | 'combustion' | 'flameOrb' | 'pyroblastDot' | 'livingBombDot' | 'livingBombExplosion' | 'combustionDot' | 'ignite' | 'flameOrbTick' | 'flameOrbExplosion' | 'mirrorImage' | 'mirrorImageHit' | 'avalanche' | 'darkmoonVolcano' | 'cunningOfTheCruel' | 'rathrak'

export interface MageOptions {
  /** Seconds of fight. */
  duration: number
  /** Distance to the target, for missile travel time (Fireball and Pyroblast fly 24 yd/s). */
  yards: number
  rand: () => number
  /** Current time in seconds. */
  clock: () => number
  /** Run `run` when the clock reaches `time`. */
  schedule: (time: number, run: () => void) => void
  /** The target is below 35% health (Molten Fury). */
  isExecute: () => boolean
  /** Whether the boss has been engaged (the images wait for it). Always true when left out. */
  engaged?: () => boolean
  /** Every point of damage the mage deals. */
  onDamage?: (spell: MageSpellId, amount: number, crit: boolean) => void
  /** The headless bot drinks its potion on its own. */
  usePotion?: boolean
  /** What the combat potion gives, for a few seconds. */
  potion?: PotionBuff | null
  /** Test hook for validating against wowsims, which fights with Bloodlust. The game itself leaves it off. */
  lustUntil?: number
}

export interface PotionBuff {
  durationMs: number
  stats: { intellect?: number; spellPower?: number; critRating?: number; hasteRating?: number; masteryRating?: number }
}

interface DotState {
  endsAt: number
  nextTick: number
  tickEvery: number
  ticksLeft: number
  tickDamage: number
  crit: number
}

const FIRE_POWER = [0, 0.01, 0.02, 0.03]
const IGNITE = [0, 0.13, 0.26, 0.4]

export const MAGE_MANA_COST_PERCENT: Record<string, number> = { fireball: 9, pyroblast: 17, scorch: 8, fireBlast: 21, livingBomb: 17, flameOrb: 6, combustion: 0, mirrorImage: 10 }

export class MageSim {
  mana: number
  readonly maxMana: number
  readonly damage: Record<string, number> = {}
  readonly casts: Record<string, number> = {}
  total = 0

  private lastT = 0
  gcdEnd = 0
  /** When the current cast (if any) finishes. */
  busyUntil = 0
  cooldowns: Record<string, number> = { manaGem: -Infinity, combustion: -Infinity, flameOrb: -Infinity, mirrorImage: -Infinity, fireBlast: -Infinity, volcanicPotion: 0, berserking: -Infinity, synapse: -Infinity, hyperspeed: -Infinity }

  hotStreakUntil = -Infinity
  critStreak = 0
  lb: DotState[] = []
  pyro: DotState | null = null
  ignite: DotState | null = null
  combustion: DotState | null = null
  potionUntil = -Infinity
  potionStats: PotionBuff['stats'] = {}
  armor: 'molten' | 'mage' = 'molten'
  gemsLeft = 3
  berserkingUntil = -Infinity
  mirrorImageUntil = -Infinity

  readonly talent: (id: string) => number
  private readonly baseHaste: number
  /** Stat procs from trinkets (and their cooldowns) that are running right now. */
  procBuffs: { name: string; until: number; stats: PotionBuff['stats']; stacks?: number }[] = []
  private procReadyAt = new Map<number, number>()
  private enchantReadyAt = new Map<number, number>()
  private readonly baseCrit: number
  private readonly moltenCrit: number
  private readonly baseHotStreak: number
  private readonly t11two: boolean
  private readonly t11four: boolean
  private readonly t13two: boolean
  private readonly t13four: boolean
  private readonly t12two: boolean
  private readonly gladiator4: boolean
  private t12ImageReadyAt = 0
  stolenStacks = 0
  stolenUntil = -Infinity
  private readonly glyph: (id: string) => boolean
  readonly travel: number
  private readonly critMult: number

  constructor(
    readonly setup: MageSetup,
    readonly opts: MageOptions,
  ) {
    this.talent = (id) => setup.talents[id] ?? 0
    this.glyph = (id) => setup.glyphs.includes(id)
    this.maxMana = setup.maxMana
    this.mana = setup.maxMana
    const hastePct = setup.hasteRating / RATING_PER.hastePercent
    this.baseHaste = (1 + hastePct / 100) * setup.env.spellHasteMultiplier * (1 + 0.01 * this.talent('netherwindPresence'))
    this.moltenCrit = this.glyph('molten_armor') ? 5 : 3
    this.baseCrit = setup.spellCritPercent
    const t12 = [...setup.sets.entries()].some(([name, n]) => /Firehawk/i.test(name) && n >= 4)
    this.baseHotStreak = t12 ? 0.3 : 0
    this.t12two = [...setup.sets.entries()].some(([name, n]) => /Firehawk/i.test(name) && n >= 2)
    this.gladiator4 = [...setup.sets.entries()].some(([name, n]) => /Gladiator/i.test(name) && n >= 4)
    this.t11two = [...setup.sets.entries()].some(([name, n]) => /Firelord/i.test(name) && n >= 2)
    this.t11four = [...setup.sets.entries()].some(([name, n]) => /Firelord/i.test(name) && n >= 4)
    this.t13two = [...setup.sets.entries()].some(([name, n]) => /Time Lord/i.test(name) && n >= 2)
    this.t13four = [...setup.sets.entries()].some(([name, n]) => /Time Lord/i.test(name) && n >= 4)
    this.travel = opts.yards / 24
    this.critMult = setup.critMultiplier
    this.lastT = opts.clock()
    this.gcdEnd = this.lastT
    this.busyUntil = this.lastT
  }

  // ---- clock ---------------------------------------------------------------------------------------------------

  /** Now, in seconds. Reading it also brings mana regeneration up to date. */
  get t(): number {
    const now = this.opts.clock()
    if (now > this.lastT) {
      this.regen(now - this.lastT)
      this.lastT = now
    }
    return now
  }

  at(time: number, run: () => void) {
    this.opts.schedule(time, run)
  }

  private regen(seconds: number) {
    const armor = this.armor === 'mage' ? (this.maxMana * (this.glyph('mage_armor') ? 0.036 : 0.03)) / 5 : 0
    this.mana = Math.min(this.maxMana, this.mana + (this.setup.mp5 / 5 + armor) * seconds)
  }

  setArmor(armor: 'molten' | 'mage') {
    void this.t
    this.armor = armor
  }

  // ---- stats ---------------------------------------------------------------------------------------------------

  /** Potion and trinket procs added together, for whatever is active right now. */
  private get temp(): PotionBuff['stats'] {
    const sum: PotionBuff['stats'] = {}
    const add = (stats: PotionBuff['stats']) => {
      for (const k of Object.keys(stats) as (keyof PotionBuff['stats'])[]) sum[k] = (sum[k] ?? 0) + (stats[k] ?? 0)
    }
    if (this.t < this.potionUntil) add(this.potionStats)
    for (const b of this.procBuffs) if (this.t < b.until) add(b.stats)
    return sum
  }
  private get masteryBonus() {
    const points = 8 + (this.setup.masteryRating + (this.temp.masteryRating ?? 0)) / RATING_PER.masteryPoint
    return (22.4 + 2.8 * points) / 100
  }
  /** Weapon and cloak enchants that go off when a spell or a damage tick lands. */
  private enchantProcs() {
    for (const proc of this.setup.enchantProcs) {
      if (this.t < (this.enchantReadyAt.get(proc.enchantId) ?? 0)) continue
      if (this.opts.rand() >= proc.chance) continue
      this.enchantReadyAt.set(proc.enchantId, this.t + proc.icdMs / 1000)
      if (proc.damage) {
        const base = proc.damage[0] + this.opts.rand() * (proc.damage[1] - proc.damage[0])
        const crit = this.opts.rand() < this.critChance('scorch')
        this.record('avalanche', base * this.globalMult * (crit ? this.critMult : 1), crit)
        continue
      }
      this.procBuffs = this.procBuffs.filter((b) => this.t < b.until && b.name !== proc.name)
      this.procBuffs.push({ name: proc.name, until: this.t + proc.durationMs / 1000, stats: proc.stats })
    }
  }

  /** Adds a stat buff; a stacking one (maxStacks above 1) gains a stack, refreshes its time, and its stats grow with the stacks. */
  private addProcBuff(name: string, durationMs: number, stats: PotionBuff['stats'], maxStacks = 1) {
    const live = this.procBuffs.filter((b) => this.t < b.until)
    const before = live.find((b) => b.name === name)
    const stacks = Math.min(maxStacks, (before?.stacks ?? 0) + 1)
    const scaled: PotionBuff['stats'] = {}
    for (const k of Object.keys(stats) as (keyof PotionBuff['stats'])[]) scaled[k] = (stats[k] ?? 0) * stacks
    this.procBuffs = live.filter((b) => b.name !== name)
    this.procBuffs.push({ name, until: this.t + durationMs / 1000, stats: scaled, stacks })
  }

  /** Trinkets and weapons that go off when a damaging spell is cast: a chance to give stats (stacking ones every time) or to deal damage, with an internal cooldown. */
  private trinketProcs() {
    for (const trinket of this.setup.trinkets) {
      const { proc, stats, durationMs, trigger, onCrit, maxStacks } = trinket.effect
      const id = trinket.itemId
      // Cunning of the Cruel: a Shadowbolt Volley
      if (id === 77208 || id === 77980 || id === 78000) {
        if (this.t < (this.procReadyAt.get(id) ?? 0) || this.opts.rand() >= 0.45) continue
        this.procReadyAt.set(id, this.t + 9)
        const [min, max] = id === 78000 ? [3183, 4774] : id === 77980 ? [2498, 3747] : [2820, 4230]
        const crit = this.opts.rand() < this.critChance('scorch')
        this.record('cunningOfTheCruel', (min + this.opts.rand() * (max - min)) * this.setup.env.spellDamageTaken * this.setup.env.damageDealtMultiplier * (crit ? this.critMult : 1), crit)
        continue
      }
      // Rathrak, the Poisonous Mind: poison for nature damage over ten seconds
      if (id === 77195 || id === 78475 || id === 78484) {
        if (this.t < (this.procReadyAt.get(id) ?? 0) || this.opts.rand() >= 0.15) continue
        this.procReadyAt.set(id, this.t + 17)
        const total = id === 78475 ? 9830 : id === 78484 ? 7715 : 8710
        for (let k = 1; k <= 5; k++) {
          this.at(this.t + 2 * k, () => this.record('rathrak', (total / 5) * this.setup.env.spellDamageTaken * this.setup.env.damageDealtMultiplier))
        }
        continue
      }
      if (!proc || proc.chance === undefined || !durationMs || Object.keys(stats).length === 0) continue
      // only what the trinket is worded for: melee and healing ones do nothing for a mage, and crit-only ones are not modelled
      if (trigger && trigger !== 'spell' && trigger !== 'any') continue
      if (onCrit) continue
      if (proc.chance >= 1 && !(maxStacks && maxStacks > 1) && !trigger) continue
      if (this.t < (this.procReadyAt.get(id) ?? 0)) continue
      if (proc.chance < 1 && this.opts.rand() >= proc.chance) continue
      this.procReadyAt.set(id, this.t + (proc.icdMs ?? 0) / 1000)
      if (id === 62047) {
        const crit = this.opts.rand() < this.critChance('scorch')
        this.record('darkmoonVolcano', (900 + this.opts.rand() * 600 + 0.1 * this.spellPower) * this.globalMult * (crit ? this.critMult : 1), crit)
      }
      this.addProcBuff(trinket.effect.name, durationMs, stats, maxStacks)
    }
  }

  /** Can this on-use trinket be used now? (Heart of Ignacious only pays off with a full set of stacks.) */
  trinketReady(trinket: MageSetup['trinkets'][number], left: number): boolean {
    const e = trinket.effect
    if (!e.onUse || this.t < (this.cooldowns[trinket.slot] ?? -Infinity) || this.t < (this.cooldowns.trinketShared ?? -Infinity)) return false
    if (trinket.itemId === 59514 || trinket.itemId === 65110) return (this.procBuffs.find((b) => b.name === e.name && this.t < b.until)?.stacks ?? 0) >= 5 || left < 20
    return Object.keys(e.stats).length > 0 && left > 6
  }

  /** Use an on-use trinket: its buff, the trinket's own cooldown, and the 20 second lockout on the other one. */
  useTrinket(trinket: MageSetup['trinkets'][number]) {
    const e = trinket.effect
    this.cooldowns[trinket.slot] = this.t + (e.onUse?.cooldownMs ?? 120000) / 1000
    this.cooldowns.trinketShared = this.t + 20
    if (trinket.itemId === 59514 || trinket.itemId === 65110) {
      const buff = this.procBuffs.find((b) => b.name === e.name && this.t < b.until)
      const stacks = buff?.stacks ?? 0
      this.procBuffs = this.procBuffs.filter((b) => b !== buff)
      if (stacks > 0) this.procBuffs.push({ name: 'Heart of Ignacious', until: this.t + 20, stats: { hasteRating: stacks * (trinket.itemId === 65110 ? 363 : 321) }, stacks })
      return
    }
    if (e.durationMs) this.procBuffs.push({ name: e.name, until: this.t + e.durationMs / 1000, stats: { ...e.stats } as PotionBuff['stats'], stacks: 1 })
  }

  get haste() {
    const stolen = this.t13two && this.t < this.stolenUntil ? (this.stolenStacks * 50) / RATING_PER.hastePercent / 100 : 0
    const potionHaste = (this.temp.hasteRating ?? 0) / RATING_PER.hastePercent / 100
    return this.baseHaste * (1 + stolen + potionHaste) * (this.t < this.berserkingUntil ? 1.2 : 1) * (this.opts.lustUntil && this.t < this.opts.lustUntil ? 1.3 : 1)
  }
  get spellPower() {
    const p = this.temp
    return this.setup.stats.spellPower + ((p.spellPower ?? 0) + (p.intellect ?? 0) * this.setup.base.intellectMultiplier) * this.setup.env.spellPowerMultiplier
  }
  get critStat() {
    const p = this.temp
    const potion = (p.critRating ?? 0) / RATING_PER.critPercent + (p.intellect ?? 0) * this.setup.base.intellectMultiplier * SPELL_CRIT_PER_INTELLECT
    return this.baseCrit + potion + (this.armor === 'molten' ? this.moltenCrit : 0)
  }
  private critChance(spell: MageSpellId) {
    let c = this.critStat + this.setup.env.critPercentDebuff
    if (spell === 'fireBlast') c += 4 * this.talent('improvedFireBlast')
    if (this.glyph('fireball') && spell === 'fireball') c += 5
    if (this.glyph('pyroblast') && (spell === 'pyroblast' || spell === 'pyroblastDot')) c += 5
    if (this.t11two && (spell === 'pyroblast' || spell === 'pyroblastDot')) c += 5
    return c / 100
  }
  private get executing() {
    return this.opts.isExecute()
  }
  /** Damage multiplier that applies to every hit regardless of spell (school, target, buffs). */
  private get globalMult() {
    const molten = this.executing ? 1 + 0.04 * this.talent('moltenFury') : 1
    return 1.25 * this.setup.env.spellDamageTaken * this.setup.env.damageDealtMultiplier * molten
  }
  private additive(spell: MageSpellId) {
    let a = 1 + FIRE_POWER[this.talent('firePower')]
    if (this.gladiator4 && (spell === 'fireball' || spell === 'scorch')) a += 0.05
    if (spell === 'livingBombDot' || spell === 'pyroblastDot' || spell === 'combustionDot') a += this.masteryBonus
    if (spell === 'livingBomb' || spell === 'livingBombDot' || spell === 'livingBombExplosion' || spell === 'flameOrbTick' || spell === 'flameOrbExplosion') a += 0.05 * this.talent('criticalMass')
    if (this.glyph('living_bomb') && (spell === 'livingBombDot' || spell === 'livingBombExplosion')) a += 0.03
    return a
  }

  private record(spell: MageSpellId, amount: number, crit = false) {
    this.damage[spell] = (this.damage[spell] ?? 0) + amount
    this.total += amount
    this.opts.onDamage?.(spell, amount, crit)
  }

  // ---- damage --------------------------------------------------------------------------------------------------

  /** Rolls a hit; returns damage and whether it crit. `base` is coefficient × scaling, `coef` the spell power coefficient. */
  private roll(spell: MageSpellId, base: number, coef: number, canMiss = true): { damage: number; crit: boolean; landed: boolean } {
    const missChance = Math.max(0, 0.17 - this.setup.spellHitPercent / 100)
    if (canMiss && this.opts.rand() < missChance) return { damage: 0, crit: false, landed: false }
    let dmg = (base + coef * this.spellPower) * this.additive(spell) * this.globalMult
    const crit = this.opts.rand() < this.critChance(spell)
    if (crit) dmg *= this.critMult
    return { damage: dmg, crit, landed: true }
  }

  /** Everything that happens when a direct fire spell lands. */
  private land(spell: MageSpellId, result: { damage: number; crit: boolean }, opts: { hotStreak: boolean; refundCost?: number }) {
    this.record(spell, result.damage, result.crit)
    this.enchantProcs()
    if (result.crit) {
      this.triggerIgnite(result.damage)
      if (opts.refundCost) this.mana = Math.min(this.maxMana, this.mana + opts.refundCost * 0.15 * this.talent('masterOfElements'))
    }
    if (opts.hotStreak) this.hotStreakCheck(result.crit)
    // Impact: 10% to reset Fire Blast
    if (this.talent('impact') > 0 && this.opts.rand() < 0.05 * this.talent('impact')) this.cooldowns.fireBlast = this.t
    if (this.talent('criticalMass') > 0) {
      /* the crit debuff is part of the raid environment */
    }
  }

  private hotStreakCheck(crit: boolean) {
    if (!this.talent('hotStreak')) return
    if (crit) {
      const x = Math.min(this.critStat / 100, 0.3402)
      const chance = this.baseHotStreak + (-2.67 * x + 0.923)
      if (this.opts.rand() < chance) this.hotStreakUntil = this.t + 10
    }
    const improved = this.talent('improvedHotStreak')
    if (improved > 0) {
      if (!crit) {
        this.critStreak = 0
        return
      }
      if (this.critStreak === 1) {
        if (this.opts.rand() < improved * 0.5) {
          this.critStreak = 0
          this.hotStreakUntil = this.t + 10
        }
      } else {
        this.critStreak = 1
      }
    }
  }

  private triggerIgnite(critDamage: number) {
    const rank = this.talent('ignite')
    if (!rank) return
    const add = critDamage * IGNITE[rank] * (1 + this.masteryBonus)
    const ig = this.ignite && this.ignite.ticksLeft > 0 ? this.ignite : null
    const outstanding = ig ? ig.tickDamage * ig.ticksLeft : 0
    const ticks = 2 + (ig ? 1 : 0)
    const per = (outstanding + add) / ticks
    if (ig) {
      ig.tickDamage = per
      ig.ticksLeft = 3
      ig.endsAt = ig.nextTick + 4
    } else {
      this.ignite = { endsAt: this.t + 4, nextTick: this.t + 2, tickEvery: 2, ticksLeft: 2, tickDamage: per, crit: 0 }
      this.scheduleTick('ignite')
    }
  }

  private scheduleTick(kind: 'ignite' | 'pyro' | 'combustion' | 'lb', dot?: DotState) {
    const state = kind === 'ignite' ? this.ignite! : kind === 'pyro' ? this.pyro! : kind === 'combustion' ? this.combustion! : dot!
    const at = state.nextTick
    this.at(at, () => {
      if (kind === 'ignite' && this.ignite !== state) return
      if (kind === 'pyro' && this.pyro !== state) return
      if (kind === 'combustion' && this.combustion !== state) return
      if (kind === 'lb' && !this.lb.includes(state)) return
      if (state.ticksLeft <= 0 || state.nextTick !== at) {
        // a refresh moved the tick; reschedule at the new time if still running
        if (state.ticksLeft > 0 && state.nextTick > at) this.scheduleTick(kind, state)
        return
      }
      this.tick(kind, state)
    })
  }

  private tick(kind: 'ignite' | 'pyro' | 'combustion' | 'lb', state: DotState) {
    if (kind === 'ignite') {
      this.record('ignite', state.tickDamage)
    } else {
      const spell: MageSpellId = kind === 'pyro' ? 'pyroblastDot' : kind === 'lb' ? 'livingBombDot' : 'combustionDot'
      const crit = this.opts.rand() < state.crit
      const dmg = state.tickDamage * (crit ? this.critMult : 1)
      this.record(spell, dmg, crit)
      this.enchantProcs()
      if (crit) this.triggerIgnite(dmg)
    }
    state.ticksLeft--
    state.nextTick += state.tickEvery
    if (state.ticksLeft > 0) {
      this.scheduleTick(kind, state)
    } else if (kind === 'lb') {
      this.lb = this.lb.filter((d) => d !== state)
      this.explodeBomb()
    } else if (kind === 'pyro') this.pyro = null
    else if (kind === 'combustion') {
      this.combustion = null
      this.stolenStacks = 0
      this.stolenUntil = -Infinity
    }
    else this.ignite = null
  }

  private explodeBomb() {
    const r = this.roll('livingBombExplosion', 0.5 * MAGE_SPELL_SCALING, 0.516)
    if (r.landed) this.land('livingBombExplosion', r, { hotStreak: false })
  }

  // ---- spells --------------------------------------------------------------------------------------------------

  castTime(spell: MageSpellId): number {
    const base: Record<string, number> = { fireball: 2.5, pyroblast: 3.5, scorch: 1.5 }
    let c = base[spell] ?? 0
    if (spell === 'pyroblast' && this.t < this.hotStreakUntil) return 0
    if (spell === 'fireball' && this.t11four) c *= 0.9
    return c / this.haste
  }
  gcd() {
    return Math.max(1, 1.5 / this.haste)
  }
  cost(spell: MageSpellId): number {
    if (spell === 'pyroblast' && this.t < this.hotStreakUntil) return 0
    let pct = MAGE_MANA_COST_PERCENT[spell] ?? 0
    if (spell === 'scorch') pct *= 1 - 0.5 * this.talent('improvedScorch')
    return (pct / 100) * 17418
  }
  ready(spell: 'combustion' | 'flameOrb' | 'fireBlast' | 'mirrorImage') {
    return this.t >= this.cooldowns[spell]
  }
  hasHotStreak() {
    return this.t < this.hotStreakUntil
  }
  lbRemaining() {
    return this.lb.length ? Math.max(...this.lb.map((d) => d.endsAt)) - this.t : 0
  }

  /** The player is free to start a new spell. */
  get free() {
    return this.t >= this.gcdEnd && this.t >= this.busyUntil
  }

  /** Starts casting `spell` now. Returns the time at which the player is next free. */
  cast(spell: 'fireball' | 'pyroblast' | 'scorch' | 'fireBlast' | 'livingBomb' | 'combustion' | 'flameOrb' | 'mirrorImage'): number {
    this.casts[spell] = (this.casts[spell] ?? 0) + 1
    const castTime = this.castTime(spell)
    const free = spell === 'pyroblast' && this.hasHotStreak()
    const cost = this.cost(spell)
    const startedAt = this.t
    if (spell !== 'combustion') this.gcdEnd = this.t + this.gcd()
    this.busyUntil = this.t + castTime
    const finish = () => {
      if (free) this.hotStreakUntil = -Infinity
      this.mana -= cost
      this.complete(spell, cost, free)
    }
    if (castTime <= 0) finish()
    else this.at(startedAt + castTime, finish)
    return Math.max(this.gcdEnd, this.busyUntil)
  }

  private stolenTime(spell: string) {
    if (!this.t13two || (spell !== 'fireball' && spell !== 'pyroblast')) return
    if (this.opts.rand() >= 0.5) return
    if (this.t >= this.stolenUntil) this.stolenStacks = 0
    this.stolenStacks = Math.min(10, this.stolenStacks + 1)
    this.stolenUntil = this.t + 30
  }

  private complete(spell: 'fireball' | 'pyroblast' | 'scorch' | 'fireBlast' | 'livingBomb' | 'combustion' | 'flameOrb' | 'mirrorImage', cost: number, free: boolean) {
    const S = MAGE_SPELL_SCALING
    this.stolenTime(spell)
    this.trinketProcs()
    const direct = (id: MageSpellId, base: number, coef: number, flight: number, after?: (landedAt: number) => void) => {
      const r = this.roll(id, base * S, coef)
      this.at(this.t + flight, () => {
        if (!r.landed) return
        this.land(id, r, { hotStreak: !(id === 'pyroblast' && free), refundCost: cost })
        after?.(this.t)
      })
    }
    switch (spell) {
      case 'fireball':
        direct('fireball', 1.2, 1.236, this.travel)
        if (this.t12two && this.t >= this.t12ImageReadyAt && this.opts.rand() < 0.2) {
          this.t12ImageReadyAt = this.t + 45
          this.startMirrorImage(15, 1)
        }
        break
      case 'pyroblast':
        direct('pyroblast', 1.5, 1.545, this.travel, () => this.applyPyroDot())
        break
      case 'scorch':
        direct('scorch', 0.781, 0.512, 0)
        break
      case 'fireBlast':
        this.cooldowns.fireBlast = this.t + 8
        direct('fireBlast', 1.113, 0.429, 0)
        break
      case 'livingBomb':
        this.applyLivingBomb()
        break
      case 'flameOrb':
        this.cooldowns.flameOrb = this.t + 60
        this.startFlameOrb()
        break
      case 'mirrorImage':
        this.cooldowns.mirrorImage = this.t + 180
        this.startMirrorImage()
        break
      case 'combustion':
        this.cooldowns.combustion = this.t + 120
        if (this.t13four && this.t < this.stolenUntil) this.cooldowns.combustion -= 5 * this.stolenStacks
        this.doCombustion()
        break
    }
  }

  private dotCrit(id: MageSpellId) {
    return this.critChance(id)
  }

  private applyPyroDot() {
    const per = (0.175 * MAGE_SPELL_SCALING + 0.18 * this.spellPower) * this.additive('pyroblastDot') * this.globalMult
    const every = 3 / this.haste
    const live = this.pyro && this.pyro.ticksLeft > 0 ? this.pyro : null
    if (live) this.refreshDot(live, per, every, this.dotCrit('pyroblastDot'))
    else {
      this.pyro = { endsAt: this.t + every * 4, nextTick: this.t + every, tickEvery: every, ticksLeft: 4, tickDamage: per, crit: this.dotCrit('pyroblastDot') }
      this.scheduleTick('pyro')
    }
  }

  /** Reapplying a running dot (wowsims): the tick that is due is never lost, then a full set of ticks follows, at the new haste and snapshot. */
  private refreshDot(dot: DotState, tickDamage: number, every: number, crit: number) {
    dot.tickDamage = tickDamage
    dot.tickEvery = every
    dot.crit = crit
    dot.ticksLeft = 5
    dot.endsAt = dot.nextTick + every * 4
  }

  private applyLivingBomb() {
    const missChance = Math.max(0, 0.17 - this.setup.spellHitPercent / 100)
    if (this.opts.rand() < missChance) return
    const per = (0.25 * MAGE_SPELL_SCALING + 0.258 * this.spellPower) * this.additive('livingBombDot') * this.globalMult
    const every = 3 / this.haste
    // one target: Living Bomb does not stack. Recasting refreshes it and still explodes when it runs out
    const live = this.lb[0]
    if (live) {
      this.refreshDot(live, per, every, this.dotCrit('livingBombDot'))
      return
    }
    const dot: DotState = { endsAt: this.t + every * 4, nextTick: this.t + every, tickEvery: every, ticksLeft: 4, tickDamage: per, crit: this.dotCrit('livingBombDot') }
    this.lb.push(dot)
    this.scheduleTick('lb', dot)
  }

  /** Per second damage of the periodic effects, which Combustion adds up. */
  combustionTickEstimate() {
    let sum = 0
    for (const d of this.lb) sum += (0.25 * MAGE_SPELL_SCALING + 0.258 * this.spellPower) * this.additive('livingBombDot') * 1.25 / 3
    if (this.pyro) sum += (0.175 * MAGE_SPELL_SCALING + 0.18 * this.spellPower) * this.additive('pyroblastDot') * 1.25 / 3
    if (this.ignite) sum += this.ignite.tickDamage / 2
    return sum
  }

  /** Expected total of the Combustion dot if cast now (wowsims' mageCurrentCombustionDotEstimate). */
  combustionEstimate() {
    const target = this.setup.env.spellDamageTaken * this.setup.env.damageDealtMultiplier
    const crit = 1 + this.critChance('combustionDot') * (this.critMult - 1)
    return this.combustionTickEstimate() * target * crit * 10
  }

  private doCombustion() {
    let tick = 0
    for (const d of this.lb) tick += (0.25 * MAGE_SPELL_SCALING + 0.258 * this.spellPower) * this.additive('livingBombDot') * 1.25 / 3
    if (this.pyro) tick += (0.175 * MAGE_SPELL_SCALING + 0.18 * this.spellPower) * this.additive('pyroblastDot') * 1.25 / 3
    if (this.ignite) tick += this.ignite.tickDamage / 2
    // the dot ignores the damage modifiers but not the target's
    const target = this.setup.env.spellDamageTaken * this.setup.env.damageDealtMultiplier * (this.executing ? 1 + 0.04 * this.talent('moltenFury') : 1)
    const r = this.roll('combustionDot', 0.429 * MAGE_SPELL_SCALING, 1.113)
    if (r.landed) this.land('combustionDot', r, { hotStreak: false })
    const every = 1 / this.haste
    this.combustion = { endsAt: this.t + every * 10, nextTick: this.t + every, tickEvery: every, ticksLeft: 10, tickDamage: tick * target, crit: this.dotCrit('combustionDot') }
    this.scheduleTick('combustion')
  }

  private startFlameOrb() {
    // the orb flies out and then ticks once a second for 15 seconds
    const first = this.t + 1
    for (let i = 0; i < 15; i++) {
      this.at(first + i, () => {
        const r = this.roll('flameOrbTick', 0.278 * MAGE_SPELL_SCALING, 0.134)
        if (r.landed) this.land('flameOrbTick', r, { hotStreak: true })
      })
    }
    const explodeChance = [0, 0.33, 0.66, 1][this.talent('firePower')]
    this.at(first + 15, () => {
      if (this.opts.rand() >= explodeChance) return
      const r = this.roll('flameOrbExplosion', 1.318 * MAGE_SPELL_SCALING, 0.193)
      if (r.landed) this.land('flameOrbExplosion', r, { hotStreak: false })
    })
  }

  /**
   * Three images for 30 seconds. Each casts half a Fireball every 2.5 seconds (an estimate) that uses your spell power and
   * crit but cannot trigger Hot Streak or Ignite. They only attack once the boss is engaged, so a cast before the
   * pull loses the seconds spent waiting.
   */
  private startMirrorImage(duration = 30, images = 3) {
    const start = this.t
    this.mirrorImageUntil = Math.max(this.mirrorImageUntil, start + duration)
    for (let image = 0; image < images; image++) {
      for (let i = 0; i < Math.floor((duration - 1.5) / 2.5) + 1; i++) {
        const at = start + 1.5 + 2.5 * i + image * 0.1
        this.at(at, () => {
          if (this.opts.engaged && !this.opts.engaged()) return
          // with the glyph the images cast Fireball (wowsims: 317 + 0.338 spell power) instead of Frostbolt
          const r = this.glyph('mirror_image') ? this.roll('mirrorImageHit', 317, 0.338) : this.roll('mirrorImageHit', 0.3 * MAGE_SPELL_SCALING, 0.309)
          if (r.landed) this.record('mirrorImageHit', r.damage, r.crit)
        })
      }
    }
  }

  /** Pyroblast cast so that it finishes as the fight starts. */
  prepull() {
    this.casts.pyroblast = 1
    const r = this.roll('pyroblast', 1.5 * MAGE_SPELL_SCALING, 1.545)
    this.at(this.travel, () => {
      if (!r.landed) return
      this.land('pyroblast', r, { hotStreak: true })
      this.applyPyroDot()
    })
  }

  useManaGem() {
    this.cooldowns.manaGem = this.t + 120
    this.gemsLeft--
    this.mana = Math.min(this.maxMana, this.mana + 11801 + this.opts.rand() * 604)
  }

  usePotion(potion: PotionBuff | null | undefined = this.opts.potion) {
    this.cooldowns.volcanicPotion = Infinity
    if (!potion) return
    this.potionStats = potion.stats
    this.potionUntil = this.t + potion.durationMs / 1000
  }
  /** Glove tinkers: Synapse Springs (+480 Intellect, 10 s) and Hyperspeed Accelerators (+240 haste, 12 s), each on a 1 minute cooldown. */
  useTinker(kind: 'synapse' | 'hyperspeed') {
    this.cooldowns[kind] = this.t + 60
    if (kind === 'synapse') this.procBuffs.push({ name: 'Synapse Springs', until: this.t + 10, stats: { intellect: 480 } as PotionBuff['stats'], stacks: 1 })
    else this.procBuffs.push({ name: 'Hyperspeed Acceleration', until: this.t + 12, stats: { hasteRating: 240 } as PotionBuff['stats'], stacks: 1 })
  }
  useBerserking() {
    this.cooldowns.berserking = this.t + 180
    this.berserkingUntil = this.t + 10
  }
}

export const mageRng = (seed: number) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** The fire priority list from wowsims (ui/fire.apl.json), reduced to what a single target needs. */
export function fireBrain(sim: MageSim): 'fireball' | 'pyroblast' | 'scorch' | 'fireBlast' | 'livingBomb' | 'combustion' | 'flameOrb' | 'mirrorImage' | 'wait' | 'mageArmor' | 'moltenArmor' {
  const left = sim.opts.duration - sim.t
  // on-use trinkets go off as soon as they are ready, like the wowsims "other cooldowns"
  for (const trinket of sim.setup.trinkets) if (sim.trinketReady(trinket, left)) sim.useTrinket(trinket)
  if (sim.setup.synapseSprings && sim.t >= sim.cooldowns.synapse && left > 10) sim.useTinker('synapse')
  if (sim.setup.hyperspeed && sim.t >= sim.cooldowns.hyperspeed && left > 12) sim.useTinker('hyperspeed')
  if (sim.setup.race === 'troll' && sim.t >= sim.cooldowns.berserking && left > 7 && sim.t > 0) sim.useBerserking()
  const comboReady = sim.ready('combustion') && sim.talent('combustion') > 0
  if (sim.opts.usePotion && comboReady && sim.t < sim.cooldowns.volcanicPotion && (sim.lb.length > 0 || left < 40)) sim.usePotion()
  if (comboReady && sim.pyro && sim.lb.length > 0 && combustionOk(sim, left)) return 'combustion'
  // mana
  if (sim.t > 25 && sim.mana < sim.maxMana * 0.9 && sim.maxMana - sim.mana >= 12405 && sim.gemsLeft > 0 && sim.t >= (sim.cooldowns.manaGem ?? 0)) sim.useManaGem()
  if (sim.armor === 'molten' && sim.free && left >= 20 && sim.mana < sim.maxMana * 0.1) return 'mageArmor'
  if (sim.armor === 'mage' && sim.free && left > 10 && sim.mana > sim.maxMana * 0.25) return 'moltenArmor'
  if (sim.hasHotStreak() && left > sim.travel) return 'pyroblast'
  if (sim.ready('mirrorImage') && left > 15) return 'mirrorImage'
  if (sim.ready('flameOrb')) return 'flameOrb'
  if (sim.lb.length === 0 && left > 5 && sim.talent('livingBomb') > 0) return 'livingBomb'
  if (sim.lb.length > 0 && sim.lbRemaining() < 0.3 && left > 5) return 'wait'
  if (sim.mana > sim.maxMana * 0.1 && left > sim.castTime('fireball') + sim.travel) return 'fireball'
  if (left > sim.castTime('scorch')) return 'scorch'
  return 'fireBlast'
}

function combustionOk(sim: MageSim, left: number) {
  const est = sim.combustionEstimate()
  const troll = sim.setup.race === 'troll'
  if (left < 15) return est > 190000
  if (troll && sim.t <= 17) {
    const rem = sim.berserkingUntil - sim.t
    if (rem > 0) return rem < 2.5 ? est > 260000 : est > 515000
    return false
  }
  return est > 190000
}

export interface MageRunResult {
  dps: number
  total: number
  damage: Record<string, number>
  casts: Record<string, number>
  endMana: number
}

export interface HeadlessOptions {
  duration: number
  yards: number
  rand: () => number
  /** Second at which the target drops below 35% health. */
  executeFromTime?: number
  usePotion?: boolean
  potion?: PotionBuff | null
  lustUntil?: number
}

/** Runs a whole fight headless with the bot (used to check the engine against the reference sim). */
export function runFireFight(setup: MageSetup, options: HeadlessOptions): MageRunResult {
  let now = 0
  let seq = 0
  const queue: { at: number; seq: number; run: () => void }[] = []
  const sim = new MageSim(setup, {
    ...options,
    clock: () => now,
    schedule: (at, run) => queue.push({ at, seq: seq++, run }),
    isExecute: () => options.executeFromTime !== undefined && now >= options.executeFromTime,
  })
  const runUntil = (time: number) => {
    for (;;) {
      let best = -1
      for (let i = 0; i < queue.length; i++) {
        if (queue[i].at <= time && (best < 0 || queue[i].at < queue[best].at || (queue[i].at === queue[best].at && queue[i].seq < queue[best].seq))) best = i
      }
      if (best < 0) break
      const [ev] = queue.splice(best, 1)
      now = Math.max(now, ev.at)
      ev.run()
    }
    now = Math.max(now, time)
  }
  sim.prepull()
  let next = 0
  while (now < options.duration) {
    runUntil(Math.max(now, next))
    if (now >= options.duration) break
    if (!sim.free) {
      next = Math.max(sim.gcdEnd, sim.busyUntil)
      continue
    }
    const choice = fireBrain(sim)
    if (choice === 'wait') {
      next = now + 0.05
      continue
    }
    if (choice === 'mageArmor' || choice === 'moltenArmor') {
      sim.setArmor(choice === 'mageArmor' ? 'mage' : 'molten')
      sim.gcdEnd = now + sim.gcd()
      next = sim.gcdEnd
      continue
    }
    next = sim.cast(choice)
  }
  runUntil(options.duration)
  return { dps: sim.total / options.duration, total: sim.total, damage: sim.damage, casts: sim.casts, endMana: sim.mana }
}
