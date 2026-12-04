# Broken Pattern review (2026-12-04, step 6)

Reviewers: scoring-reviewer (evidence: `src/tests/broken-pattern/broken-pattern.review.test.ts`, 12 seeded cases) and
test-auditor (code + web, no browser). State reviewed: breaks on any tile with the local 5 × 5 and 3-tile line checks,
levels hidden, −5 s per wrong click, generic rules text ("tiles that repeat in a pattern"), icon A.

Decided before the review, not reopened: breaks may be harder on edges but must be 100 % identifiable; levels hidden;
−5 s per wrong click; mouse only; rules stay generic about the pattern (no list of directions).

## Scoring review

1. **Medium — the quadrant bag gives the break's quadrant away.** The bag of 4 starts full, so on boards 4, 8, 12 … the
   break is in the one quadrant not used in the last 3 boards (2 left on boards 3, 7, 11 …). A tracking player searches
   63 % of the board on average; blind once-per-tile clicking goes from 2.59 to 3.87. Suggested: a random quadrant, only
   never the same as the last one (or fully random).
2. **Low — a second click on the same wrong tile costs another 5 s** (a double click = −10 s). Suggested: ignore a click
   on the tile still flashing red.
3. **Info — on diagonal levels breaks sit inside a bit more often** (L3: edge 50 % vs 64 % of tiles, corner 10 % vs
   16 %), because of the 3-tile line rule. Every tile is still used; no action.

Passed: every board uniquely solvable (also against "a free value per row / column / diagonal"; only made-up rules with
p 5–9 give second answers on L1–L2); no shortcut via rarest kind + turn or the previous board; random clicking scores
~1.6 and once-per-tile ~2.6, below a weak honest player (~4.7); model scale weak 4.7 · mid 8 · strong 13 · elite 19, no
ceiling; same-player SD 1.2 (0.14 of the weak–strong gap); boards in 0.07–0.15 ms; edge cases (input during the found
pause / after the end, penalty to 0) fine. Level balance (L3 → L4 likely the biggest step) needs play data.

## Test audit

1. **Skill line overlaps Matrix Puzzles** ("seeing rules in a pattern" vs "pattern recognition and reasoning").
   Suggested: "spotting where a visual pattern breaks".
2. **"Every 3 found, the pattern gets bigger or harder"** stops being true after 18 found, and the 3 no longer matters
   with hidden levels. Suggested: "The pattern gets bigger and harder as you go."
3. **"Turned or shaped against the pattern"** reads awkwardly. Suggested: "One tile is turned the wrong way or has the
   wrong shape. Click it."
4. Low: "Patterns found" vs "Breaks found" — keeping it is fine.
5. Optional trivia line: "Fun fact: these tiles go back to Sébastien Truchet, who studied their patterns in 1704."

Research: a mix of Raven Set A (perceptual pattern continuation, turned around: detect the violation) and slow visual
search for a target defined by its arrangement (no pop-out). The score is a rate of perceptual rule-spotting, not
reasoning in the Matrix Puzzles sense; the two complement each other. No norms for a timed version; placeholder guess
8–12 typical, 18+ very good. Name, icon, tagline, emoji, category (Thinking), result stats and SPEC row all fit.

Sources: [Raven's Progressive Matrices](https://en.wikipedia.org/wiki/Raven%27s_Progressive_Matrices) ·
[Set A visuoperceptual (PMC7699540)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7699540) ·
[Nordfang & Wolfe 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4286444/figure/F10) ·
[Wolfe & Horowitz 2017](https://search.bwh.harvard.edu/new/pubs/FiveFactors_Wolfe-Horowitz_2017.pdf) ·
[Truchet tile](https://en.wikipedia.org/wiki/Truchet_tile)

## Decisions

User's picks (2026-12-04): scoring 1 and 2, audit 1–3; done the same day.
- Quadrant: random, only never the same as the last one (`quadrantPicker`, replaces `quadrantBag`); the review test now
  checks the last 3 boards no longer give the next quadrant away, and that blind clicking with tracking stays below a
  weak player.
- A second click on the wrong tile that still flashes red is ignored (no second −5 s).
- Skill "spotting where a visual pattern breaks"; "One tile is turned the wrong way or has the wrong shape. Click it.";
  "The pattern gets bigger and harder as you go."
- Scoring 3 (break position on diagonal levels) and audit 4 ("Patterns found"): kept as they are.
- No fun fact (audit 5). Matrix Puzzles' skill line is now "abstract reasoning" (was "pattern recognition and
  reasoning"), so the two Thinking tests read apart.
