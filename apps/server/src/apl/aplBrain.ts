import type { AbilityId } from '@parse-quest/shared'
import type { Brain, Fight } from '../engine/fight'
import type { PlayerSim } from '../engine/playerSim'
import { resolveIdentifier } from './aplContext'
import { evaluateExpression } from './expression'
import type { AplAction } from './aplParser'

/** Walks the priority list; the first spell that can be cast now or queued (400ms window) with a true condition wins. */
export class AplBrain implements Brain {
  constructor(readonly actions: AplAction[]) {}

  decide(fight: Fight, player: PlayerSim): AbilityId | null {
    for (const action of this.actions) {
      if (!fight.canCastOrQueue(player, action.ability)) continue
      if (action.condition) {
        const value = evaluateExpression(action.condition, (name) =>
          resolveIdentifier(fight, player, action.ability, name),
        )
        if (!value) continue
      }
      return action.ability
    }
    return null
  }
}
