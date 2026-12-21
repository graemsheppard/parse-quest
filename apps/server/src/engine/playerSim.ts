import { RATING_PER, emptyStats, type AbilityId, type Stats } from '@parse-quest/shared'
import {
  AP_PER_STRENGTH,
  BLOODLUST_HASTE,
  CRIT_PER_AGILITY,
  MASTERY_BASE_PROC_PERCENT,
  MASTERY_PROC_PER_POINT,
} from './constants'
import type { CombatSetup } from './setup'

export type AuraId = string

export interface Timer {
  at: number
  seq: number
  fn: () => void
  cancelled: boolean
}

export interface AuraInstance {
  expiresAt: number
  stacks: number
  timer: Timer | null
}

export interface DotInstance {
  endsAt: number
  nextTickAt: number
  tickDamage: number
  ticksLeft: number
  timer: Timer | null
}

export class PlayerSim {
  rage = 0
  damage = 0
  gcdReadyAt = -Infinity
  /** One potion before the pull and one in combat; a potion drunk late is the combat potion and there is no second. */
  prepotDrunk = false
  combatPotionDrunk = false
  stance: 'battle' | 'defensive' | 'berserker' | null = 'battle'
  casting: { abilityId: AbilityId; finishAt: number; totalMs: number; timer: Timer } | null = null
  queued: { abilityId: AbilityId; fireAt: number; timer: Timer } | null = null
  swingAt = 0
  swingTimer: Timer | null = null
  readonly auras = new Map<AuraId, AuraInstance>()
  readonly cooldowns = new Map<string, number>()
  readonly icds = new Map<string, number>()
  rend: DotInstance | null = null
  deepWounds: DotInstance | null = null
  /** Temporary additive stats from procs/cooldowns. */
  readonly dyn: Stats = emptyStats()
  /** Extra multiplicative attack power (Rage of the Ages). */
  attackPowerBonus = 1
  /** Rage spent/gained bookkeeping for diagnostics. */
  readonly stats = { rageGained: 0, rageSpent: 0, rageCapped: 0 }

  constructor(
    readonly id: string,
    readonly name: string,
    readonly isBot: boolean,
    readonly setup: CombatSetup,
  ) {}

  rank(talentId: string): number {
    return this.setup.talents[talentId] ?? 0
  }

  hasGlyph(id: string): boolean {
    return (this.setup.glyphs as string[]).includes(id)
  }

  has(id: AuraId): boolean {
    return this.auras.has(id)
  }

  stacks(id: AuraId): number {
    return this.auras.get(id)?.stacks ?? 0
  }

  get strength(): number {
    const b = this.setup.base
    return (b.strengthPre + this.dyn.strength) * this.setup.statMultiplier * this.setup.plateSpecialization
  }

  get agility(): number {
    return (this.setup.base.agilityPre + this.dyn.agility) * this.setup.statMultiplier
  }

  get attackPower(): number {
    const raw = this.strength * AP_PER_STRENGTH + this.setup.base.flatAttackPower + this.dyn.attackPower
    return raw * this.setup.env.attackPowerMultiplier * this.attackPowerBonus
  }

  /** Physical crit chance in percent (before per-spell bonuses and suppression). */
  get critPercent(): number {
    const s = this.setup
    const agilityDelta = this.agility - s.stats.agility
    return s.base.critPercent + agilityDelta * CRIT_PER_AGILITY + this.dyn.critRating / RATING_PER.critPercent
  }

  get hitPercent(): number {
    return (this.setup.stats.hitRating + this.dyn.hitRating) / RATING_PER.hitPercent
  }

  get expertise(): number {
    return (this.setup.stats.expertiseRating + this.dyn.expertiseRating) / RATING_PER.expertisePoint
  }

  get masteryPoints(): number {
    return (this.setup.stats.masteryRating + this.dyn.masteryRating) / RATING_PER.masteryPoint
  }

  get strikesChance(): number {
    return (MASTERY_BASE_PROC_PERCENT + MASTERY_PROC_PER_POINT * this.masteryPoints) / 100
  }

  /** Melee attack speed multiplier (haste rating, raid haste, bloodlust, Berserking, Executioner). */
  get meleeSpeed(): number {
    const s = this.setup
    let speed = 1 + (s.stats.hasteRating + this.dyn.hasteRating) / RATING_PER.hastePercent / 100
    speed *= s.env.meleeHasteMultiplier
    if (s.race === 'goblin') speed *= 1.01
    if (this.has('bloodlust')) speed *= BLOODLUST_HASTE
    if (this.has('berserking')) speed *= 1.2
    speed *= 1 + 0.05 * this.stacks('executioner')
    return speed
  }

  /** Cast speed used for hasted cast times (Slam). */
  get castSpeed(): number {
    let speed = 1 + (this.setup.stats.hasteRating + this.dyn.hasteRating) / RATING_PER.hastePercent / 100
    if (this.has('bloodlust')) speed *= BLOODLUST_HASTE
    if (this.has('berserking')) speed *= 1.2
    return speed
  }

  addRage(amount: number): void {
    const before = this.rage
    this.rage = Math.min(100, Math.max(0, this.rage + amount))
    if (amount > 0) {
      this.stats.rageGained += this.rage - before
      this.stats.rageCapped += amount - (this.rage - before)
    } else {
      this.stats.rageSpent += before - this.rage
    }
  }
}
