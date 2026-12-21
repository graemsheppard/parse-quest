import { POINTS_PER_ROW, PRIMARY_TREE_POINTS, TOTAL_TALENT_POINTS, type TalentAllocation, type TalentDef } from '@parse-quest/shared'

export function pointsSpent(allocation: TalentAllocation): number {
  return Object.values(allocation).reduce((sum, rank) => sum + rank, 0)
}

export function pointsInTree(allocation: TalentAllocation, talents: TalentDef[]): number {
  return talents.reduce((sum, t) => sum + (allocation[t.id] ?? 0), 0)
}

/** Mirrors the server's validateTalents; returns an error message, or null when the allocation is legal. */
export function allocationError(allocation: TalentAllocation, all: TalentDef[]): string | null {
  const spent = pointsSpent(allocation)
  if (spent > TOTAL_TALENT_POINTS) return `Only ${TOTAL_TALENT_POINTS} points available`

  const perTree = new Map<string, number>()
  for (const t of all) perTree.set(t.tree, (perTree.get(t.tree) ?? 0) + (allocation[t.id] ?? 0))
  const primary = Math.max(...perTree.values())
  if (spent > primary && primary < PRIMARY_TREE_POINTS) {
    return `Spend ${PRIMARY_TREE_POINTS} points in your main tree before taking talents from another`
  }
  if (spent - primary > TOTAL_TALENT_POINTS - PRIMARY_TREE_POINTS) {
    return `At most ${TOTAL_TALENT_POINTS - PRIMARY_TREE_POINTS} points outside your main tree`
  }

  for (const t of all) {
    if (!(allocation[t.id] > 0)) continue
    const above = all.filter((o) => o.tree === t.tree && o.row < t.row).reduce((s, o) => s + (allocation[o.id] ?? 0), 0)
    if (above < t.row * POINTS_PER_ROW) return `${t.name} needs ${t.row * POINTS_PER_ROW} points in the tree above it`
    if (t.prerequisite) {
      const pre = all.find((o) => o.tree === t.tree && o.row === t.prerequisite!.row && o.column === t.prerequisite!.column)
      if (pre && (allocation[pre.id] ?? 0) < pre.maxRank) return `${t.name} needs ${pre.name} maxed`
    }
  }
  return null
}

/** Returns the allocation with one rank added/removed, or null if that would be illegal. */
export function adjustRank(allocation: TalentAllocation, talent: TalentDef, delta: 1 | -1, all: TalentDef[]): TalentAllocation | null {
  const rank = (allocation[talent.id] ?? 0) + delta
  if (rank < 0 || rank > talent.maxRank) return null
  const next = { ...allocation, [talent.id]: rank }
  if (rank === 0) delete next[talent.id]
  return allocationError(next, all) === null ? next : null
}

/** Whether a talent can currently take another point (used for styling). */
export function canAdd(allocation: TalentAllocation, talent: TalentDef, all: TalentDef[]): boolean {
  return adjustRank(allocation, talent, 1, all) !== null
}
