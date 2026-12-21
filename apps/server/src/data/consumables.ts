import type { ConsumableInfo, ConsumableKind, ConsumableSelection } from '@parse-quest/shared'
import consumablesJson from './generated/consumables.json'

export const CONSUMABLES = consumablesJson as ConsumableInfo[]
export const CONSUMABLES_BY_ID = new Map(CONSUMABLES.map((c) => [c.id, c]))

export function listConsumables(kind?: ConsumableKind): ConsumableInfo[] {
  return kind ? CONSUMABLES.filter((c) => c.kind === kind) : CONSUMABLES
}

/** Resolved consumables of a selection. Unknown ids are ignored. */
export interface ResolvedConsumables {
  /** Flask or elixirs (permanent for the fight). */
  elixirs: ConsumableInfo[]
  food: ConsumableInfo | null
  potion: ConsumableInfo | null
  prepot: ConsumableInfo | null
}

export function resolveConsumables(sel: ConsumableSelection): ResolvedConsumables {
  const find = (id: number | undefined, kind: ConsumableKind) => {
    const c = id === undefined ? undefined : CONSUMABLES_BY_ID.get(id)
    return c && c.kind === kind ? c : null
  }
  const flask = find(sel.flask, 'flask')
  const elixirs = flask ? [flask] : (sel.elixirs ?? []).map((id) => find(id, 'elixir')).filter((c): c is ConsumableInfo => !!c)
  return { elixirs, food: find(sel.food, 'food'), potion: find(sel.potion, 'potion'), prepot: find(sel.prepot, 'potion') }
}
