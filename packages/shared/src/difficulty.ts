export interface Difficulty {
  id: string
  name: string
  color: string
  /** How sharp the AI plays, 0 (reacts about 30% slower than perfect) to 1 (perfect). */
  sharpness: number
  /** Killing a boss here drops heroic loot; the lower levels drop the normal versions. */
  heroicLoot: boolean
  /** Bonus items on top of the one boss drop. */
  bonusItems: number
}

/** The five skulls, easiest first. */
export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'beginner', name: 'Beginner', color: '#9a9aa3', sharpness: 0, heroicLoot: false, bonusItems: 0 },
  { id: 'easy', name: 'Easy', color: '#4cc45a', sharpness: 0.2, heroicLoot: false, bonusItems: 1 },
  { id: 'normal', name: 'Normal', color: '#3b8dff', sharpness: 0.4, heroicLoot: true, bonusItems: 1 },
  { id: 'veteran', name: 'Veteran', color: '#a855f7', sharpness: 0.6, heroicLoot: true, bonusItems: 2 },
  { id: 'impossible', name: 'Impossible', color: '#ff8a1f', sharpness: 1, heroicLoot: true, bonusItems: 3 },
]
export const DEFAULT_DIFFICULTY = 2

export function difficultyAt(level: number): Difficulty {
  return DIFFICULTIES[Math.min(DIFFICULTIES.length - 1, Math.max(0, Math.round(level) || 0))]!
}
