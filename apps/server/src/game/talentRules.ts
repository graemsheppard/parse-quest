import { POINTS_PER_ROW, PRIMARY_TREE_POINTS, TOTAL_TALENT_POINTS, type TalentAllocation, type TalentTree, type WowClass } from '@parse-quest/shared'
import { TALENTS_BY_ID, TALENT_TREES_BY_CLASS } from '../data/catalog'
import { HttpError } from '../http/httpError'

export function totalPoints(allocation: TalentAllocation): number {
  return Object.values(allocation).reduce((sum, rank) => sum + rank, 0)
}

/**
 * Cataclysm talent rules: 41 points (level 85), the specialization tree must get 31 points before any other tree gets one, leaving at most 10 for the others,
 * each row needs 5 points per row above it in the same tree, and prerequisite talents must be maxed.
 */
export function validateTalents(input: TalentAllocation, wowClass: WowClass = 'warrior'): TalentAllocation {
  const allocation: TalentAllocation = {}

  for (const [id, rank] of Object.entries(input)) {
    const talent = TALENTS_BY_ID.get(id)
    if (!talent || !TALENT_TREES_BY_CLASS[wowClass].some((tree) => tree.talents.some((x) => x.id === id))) throw new HttpError(400, `Unknown talent '${id}'`)
    if (!Number.isInteger(rank) || rank < 0 || rank > talent.maxRank) {
      throw new HttpError(400, `Talent '${id}' rank must be between 0 and ${talent.maxRank}`)
    }
    if (rank > 0) allocation[id] = rank
  }

  if (totalPoints(allocation) > TOTAL_TALENT_POINTS) {
    throw new HttpError(400, `At most ${TOTAL_TALENT_POINTS} talent points can be spent`)
  }

  const perTree: Record<TalentTree, number> = { arms: 0, fury: 0, protection: 0, arcane: 0, fire: 0, frost: 0 }
  for (const [id, rank] of Object.entries(allocation)) perTree[TALENTS_BY_ID.get(id)!.tree] += rank
  const primary = Math.max(...Object.values(perTree))
  const others = totalPoints(allocation) - primary
  if (others > 0 && primary < PRIMARY_TREE_POINTS) {
    throw new HttpError(400, `Spend ${PRIMARY_TREE_POINTS} points in your main tree before taking talents from another tree`)
  }
  if (others > TOTAL_TALENT_POINTS - PRIMARY_TREE_POINTS) {
    throw new HttpError(400, `At most ${TOTAL_TALENT_POINTS - PRIMARY_TREE_POINTS} points can be spent outside your main tree`)
  }

  for (const [id, rank] of Object.entries(allocation)) {
    const talent = TALENTS_BY_ID.get(id)!
    const pointsAbove = Object.entries(allocation)
      .filter(([otherId]) => {
        const other = TALENTS_BY_ID.get(otherId)!
        return other.tree === talent.tree && other.row < talent.row
      })
      .reduce((sum, [, otherRank]) => sum + otherRank, 0)
    if (rank > 0 && pointsAbove < talent.row * POINTS_PER_ROW) {
      throw new HttpError(400, `'${talent.name}' requires ${talent.row * POINTS_PER_ROW} points in the ${talent.tree} tree above it`)
    }
    if (rank > 0 && talent.prerequisite) {
      const prereq = [...TALENTS_BY_ID.values()].find(
        (t) => t.tree === talent.tree && t.row === talent.prerequisite!.row && t.column === talent.prerequisite!.column,
      )
      if (prereq && (allocation[prereq.id] ?? 0) < prereq.maxRank) {
        throw new HttpError(400, `'${talent.name}' requires ${prereq.maxRank} points in '${prereq.name}'`)
      }
    }
  }

  return allocation
}
