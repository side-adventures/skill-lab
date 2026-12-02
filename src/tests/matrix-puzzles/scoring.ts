/** A run lasts 5 minutes: solve as many puzzles as you can. */
export const DURATION_MS = 300_000
/**
 * Solved puzzles at which each level starts: level 1 and 2 one puzzle each (an intro), level 3 and 4 two each, then
 * level 5 to the end. The puzzles themselves come from `makeLevelPuzzle` in puzzles.ts.
 */
export const LEVEL_AT = [0, 1, 2, 4, 6]
export const levelOf = (solved: number) => LEVEL_AT.filter((n) => solved >= n).length
/**
 * A wrong answer costs the rest of a window on that puzzle: the time already spent counts towards it, but the clock
 * always loses at least MIN_PENALTY_MS. The window is PENALTY_MS and grows by PENALTY_STEP_MS with each earlier wrong
 * answer in the run (2026-12-03, user's rule): quick guesses get dearer every time, so guessing or counting instead of
 * solving doesn't pay, while a long honest try that ends wrong still costs only the minimum.
 */
export const PENALTY_MS = 15_000
export const PENALTY_STEP_MS = 5_000
export const MIN_PENALTY_MS = 5_000
export const penaltyMs = (spentMs: number, earlierWrong = 0) =>
  Math.max(MIN_PENALTY_MS, PENALTY_MS + PENALTY_STEP_MS * earlierWrong - spentMs)
