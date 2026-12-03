# Matrix Puzzles v2 review (2026-12-03)

Review of the reworked generator (lab figures, the user's rule levels, recipe picking, new "only one answer"
check) on branch `feat/matrix-puzzles-v2`. Scoring-reviewer only; the play-tester could not run (Browser pane
hidden) and is still to do. Proof tests: `src/tests/matrix-puzzles/matrix.review.test.ts` (4 fail on purpose).
The honest-player model is the reviewer's assumption (rule cost by its `LEVELS` place, lognormal noise): weak
≈ 5.1–5.5, average ≈ 6.9–7.6, strong ≈ 9.7–10.3 puzzles.

## 1. High: counting finds the answer, and quick guessing pays

- "Pick the value seen exactly twice in the grid" finds the answer in 29–31 % of level 3–5 puzzles (chance
  12.5 %) and 63 % on level 1.
  - 2-way side (fill, dots, shape, stripe): the wrong value always shows 3 times in the grid, the answer 2.
  - Focus side: nest:chain 64–72 %, quad:squares 50 %, count:double 62 %; order:shift: "the option most like
    the others" is right 84–89 % (chance 25 %), because the wrong orders come from `near(answer)`.
- Whole runs: a 4 s counting bot scores 8.3 (best of 10: 13.3), a tuned one 10.4 (= strong player); a weak
  honest player 5.5 (best of 10: 7.2). "Read the easy 2-way part, guess the rest" 6.7 (10.3). Random clicker
  4.0 (best of 10: 7.3, above the weak player's 6.8).
- Suggested fixes:
  - (a) rising penalty: each wrong answer costs 5 s more than the one before. Counting bot → 4.1, "easy part +
    guess" → 2.7; honest players barely move (weak 5.06 → 4.82, strong 9.65 → 9.68).
  - (b) wrong values that don't all circle the answer (a 2 × 2 of two separate changes, as I-RAVEN), and where
    possible no fill on the 2-way side.

## 2. Medium: some hard rules often look easy

- nest:chain / chain-back read as "3 figures, each once per line" in 56 % / 54 % of puzzles (the `rowsT` branch
  with turned copies of one row); quad:squares 34 % (all squares shift alike); order:window 22 %.
- So a level-5 "hard" chain can play like level 3. Mostly affects what a level means; spread barely changes
  (SD 1.01 → 1.09).
- Suggested fix: nest:chain without the turned-rows variant; quad:squares with different shifts per square.

## 3. Low: the retry rule only partly blocks skipping

- Waiting to 15 s, then guessing: no gain (6.86 → 6.87). A quick random guess on long puzzles (> 40 s): small
  gain (weak 5.06 → 5.47, average 6.86 → 7.38); with counting instead of a random guess, large (weak 5.4 →
  9.95). Covered by 1a. The rules don't mention the same-puzzle retry.

## 4. Low: readings the check doesn't try

- Tested extra readings (order / quad pieces on their own, steps per piece, wrap diagonals, constant row sum,
  growing steps): none made a wrong option fully right (0 of 3000).
- Counting dots or set shapes as a number does, in about 1 % of puzzles (e.g. set:xor with 2 2 2 / 2 2 2 / 1 1
  shapes: "same number per row" says 1). Optional fix: a count reading for set length and number of dots.

## Battery and passed checks

- Spread: average player SD ≈ 1.26, 0.27 of the weak–strong gap; p10–p90 5–9.
- Early vs late mistakes: 2 forced misses cost 0.8 puzzles at puzzles 1–2, 1.7–1.9 at 3–8, 0.3 late (normal for
  a timed test).
- Answering style: bold 10.1, normal 9.65, careful 8.66; speed pays a little.
- Passed: answer position even over the 8 slots; `failed` only without answers; `formatScore` and score line
  match; `LEVEL_AT` matches the spec; penalty computed in one place; retry used once; `onPointerDown` +
  `performance.now()`, rAF cancelled, answers ignored after the end and on the mistake screen, 0.4 s lock.
- Score-changing vs `main` (for a later `scoreVersion` bump, not while in development): new generator, figures,
  rule levels, level steps, 4 × 2 options, same-puzzle retry.

## Decisions (user, 2026-12-03)

- **Penalty (instead of 1a): the user's growing window.** A wrong answer costs max(5 s, 15 s + 5 s × earlier
  wrong answers − time spent). Against bots it equals 1a; a long honest try still costs only 5 s, so slow and
  careful players lose nothing (reviewer's comparison, 300 runs: careful average 6.47 under both the current
  rule and the window). Rules line: "The 15 s grows by 5 s with each mistake."
- **1b, shape order:** the 4 order values are a square of two separate changes (answer, a misreading, both with
  the same shape swapped in where they agree). "Middle of the options" on order:shift: 85–89 % → 25 % (chance).
- **1b, "seen exactly twice": accepted** at 24–31 % on levels 3–5 (chance 12.5 %). Most of it is the "same" / "each
  once" rules, where the missing value is the rule itself; the growing window keeps counting below honest play.
  Guarded by a ceiling of 35 % in the review test.
- **2: fixed in general.** A medium or hard rule may never read, as a whole, like "the same" / "each once" per line
  or the last line copying an earlier one; nest:chain lost its turned-rows variant. nest:chain 56 % → 2 %.
- **4: fixed.** The "only one answer" check also reads the number of set shapes and dots (and the last line copying
  an earlier one): 0 of 1200 puzzles now.
- **3:** covered by the window.

Numbers after the fixes (200 runs, the reviewer's models; mean / best of 10):

| Player | before (flat penalty) | now (window) |
|---|---|---|
| weak honest | 4.85 / 6.5 | 4.85 / 6.5 |
| average honest | 6.59 / 8.3 | 6.59 / 8.3 |
| strong honest | 9.15 / 11.1 | 9.15 / 11.1 |
| careful average | 6.23 / 7.8 | 6.23 / 7.8 |
| seen-twice bot, 4 s | 6.84 / 11.3 | 3.97 / 7.0 |
| tuned counting bot, 3 s | 9.37 / 14.7 | 5.02 / 9.1 |
| easy part + guess, 4 s | 5.73 / 9.7 | 2.83 / 6.4 |
| random clicker | 3.93 / 6.8 | 2.21 / 4.0 |
| average + quick counting guess on puzzles > 40 s | 8.38 / 12.6 | 7.33 / 10.7 |

Left open: the tuned counting bot is about level with a weak honest player (5.0 vs 4.9), and a quick counting
guess on long puzzles still adds about 0.7 for an average player. The models are assumptions; judge by real runs.

## Play-tester (2026-12-03)

No bugs, no console errors (port 5182, front tab, 1100 × 780). Checked: rules screen fits, Start by mouse and Enter;
levels 1, 2, 3, 3, 4, 4, 5…; 4 options in the middle rows on levels 1–2, then 8; all five figures, dots and stripes
draw inside their cells; the mistake screen (pick red, answer green and filled in, clock paused, click / Space go on);
penalties 15, 20, 25, 30 s minus the time spent, and 5 s after a 40 s try; the 0.4 s input lock; a full 5-minute run
to the result screen (score, wrong answers with time lost, average time, highest level; R restarts); a run without
answers ends without a score. Not checked: a wrong answer as the clock runs out, the N key.
Notes (no change): an answer in the first 0.4 s is ignored without feedback; the time lost is rounded per answer
(total can differ by 1 s from the shown costs); the "?" overlay doesn't pause the clock (as on other timed tests).
