import type { AbilityId } from '@parse-quest/shared'
import type { Brain, Fight } from '../engine/fight'
import type { PlayerSim } from '../engine/playerSim'

export interface Sloppiness {
  /** Human-ish reaction time range once a spell becomes the right press, in ms. */
  reactionMs: [number, number]
  /** Chance that a press is fumbled and comes late. */
  mistakeChance: number
  /** How late a fumbled press is, on top of the reaction time. */
  mistakeMs: [number, number]
}

/** How John Bot plays with the difficulty slider at its lowest. */
export const A_LITTLE_WORSE: Sloppiness = { reactionMs: [420, 900], mistakeChance: 0.14, mistakeMs: [750, 1500] }
/** How Hank Bot plays with the difficulty slider at its lowest: slower hands and more fumbles. */
export const CLUMSY: Sloppiness = { reactionMs: [450, 950], mistakeChance: 0.15, mistakeMs: [800, 1600] }

/** Difficulty 1 plays with no delay at all; 0 is the full sloppiness given. */
export function scaleSloppiness(worst: Sloppiness, difficulty: number): Sloppiness {
  const k = 1 - Math.min(1, Math.max(0, difficulty))
  return {
    reactionMs: [worst.reactionMs[0] * k, worst.reactionMs[1] * k],
    mistakeChance: worst.mistakeChance * k,
    mistakeMs: [worst.mistakeMs[0] * k, worst.mistakeMs[1] * k],
  }
}

/** Plays the same priority list as the wrapped brain, but reacts late and now and then fumbles a press. */
export class SloppyBrain implements Brain {
  private pending: { ability: AbilityId; readyAt: number } | null = null
  private skill: Sloppiness

  constructor(
    private readonly inner: Brain,
    private readonly worst: Sloppiness = A_LITTLE_WORSE,
    difficulty = 0,
  ) {
    this.skill = scaleSloppiness(worst, difficulty)
  }

  setDifficulty(difficulty: number): void {
    this.skill = scaleSloppiness(this.worst, difficulty)
  }

  decide(fight: Fight, player: PlayerSim): AbilityId | null {
    const choice = this.inner.decide(fight, player)
    if (!choice) {
      this.pending = null
      return null
    }
    if (this.pending?.ability === choice) {
      if (fight.now < this.pending.readyAt) return null
      this.pending = null
      return choice
    }
    const between = ([lo, hi]: [number, number]) => lo + (hi - lo) * fight.rng()
    let delay = between(this.skill.reactionMs)
    if (fight.rng() < this.skill.mistakeChance) delay += between(this.skill.mistakeMs)
    if (delay < 1) return choice
    const readyAt = fight.now + delay
    this.pending = { ability: choice, readyAt }
    // the fight only re-decides when something happens, so make sure it looks again at that moment
    fight.at(readyAt, () => undefined)
    return null
  }
}
