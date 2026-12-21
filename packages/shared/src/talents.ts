export type TalentTree = 'arms' | 'fury' | 'protection' | 'arcane' | 'fire' | 'frost'

export interface TalentDef {
  id: string
  name: string
  tree: TalentTree
  row: number
  column: number
  maxRank: number
  /** Wowhead icon name, e.g. 'ability_warrior_unrelentingassault'. */
  icon?: string
  /** Tooltip text for each rank (index 0 = rank 1). */
  ranks?: string[]
  /** Talent (row/column in the same tree) that must be maxed first. */
  prerequisite?: { row: number; column: number }
}

/** Talent id -> spent rank. */
export type TalentAllocation = Record<string, number>

export const TOTAL_TALENT_POINTS = 41
export const POINTS_PER_ROW = 5
/** First 31 points have to be spent in a single tree; at most 10 can go elsewhere. */
export const PRIMARY_TREE_POINTS = 31

