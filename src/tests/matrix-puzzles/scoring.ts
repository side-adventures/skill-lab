/** A run lasts 5 minutes: solve as many puzzles as you can. */
export const DURATION_MS = 300_000
/**
 * Solved puzzles at which each level starts: level 1 and 2 one puzzle each (an intro), level 3 and 4 two each, then
 * level 5 to the end. The puzzles themselves come from `makeLevelPuzzle` in puzzles.ts.
 */
export const LEVEL_AT = [0, 1, 2, 4, 6]
export const levelOf = (solved: number) => LEVEL_AT.filter((n) => solved >= n).length
/**
 * A wrong answer costs at least PENALTY_MS on that puzzle: the time already spent counts towards it, but the clock
 * always loses at least MIN_PENALTY_MS. A quick guess costs the whole PENALTY_MS, so random guessing doesn't pay.
 */
export const PENALTY_MS = 15_000
export const MIN_PENALTY_MS = 5_000
export const penaltyMs = (spentMs: number) => Math.max(MIN_PENALTY_MS, PENALTY_MS - spentMs)
