/**
 * Scoring review of the reworked Matrix Puzzles (2026-12-02; decisions 2026-12-03, docs/reviews/2026-12-03-matrix-
 * puzzles-v2.md). The tests that first demonstrated findings now check the decisions; the others print numbers (run
 * with --silent=false to see them).
 * Player model (an assumption, not data): see `puzzleCost` below.
 */
import { describe, expect, it } from 'vitest'
import type { Rand } from '../../lib/random'
import { bitCount, key, LEVELS, makeLevelPuzzle, makeLevelPuzzle as mk, predictions, type LabCell, type LabPuzzle, type Part, type Recipe, type Val } from './puzzles'
import { DURATION_MS, levelOf, penaltyMs } from './scoring'

// ---- helpers ------------------------------------------------------------------------------------------------------------
/** mulberry32, seeded */
export const seeded = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Parts whose value differs between the options. */
export const variedParts = (p: LabPuzzle) =>
  (Object.keys(p.options[0]) as Part[]).filter((pt) => new Set(p.options.map((o) => key(o[pt]))).size > 1)

/** How many of the 8 shown cells have this value in this part. */
export const seen = (cells: LabCell[], part: Part, v: Val) => cells.slice(0, 8).filter((c) => key(c[part]) === key(v)).length

/** A distance between two values of a part, for "middle of the options" bots. */
export function dist(part: Part, a: Val, b: Val): number {
  if (typeof a === 'number' && typeof b === 'number') {
    if (part === 'dots') return bitCount((a ^ b) & 255)
    if (part === 'stripe') { const d = Math.abs(a - b) % 4; return Math.min(d, 4 - d) }
    return Math.abs(a - b)
  }
  const x = a as number[], y = b as number[]
  const pos = Array.from({ length: Math.max(x.length, y.length) }, (_, i) => (x[i] === y[i] ? 0 : 1) as number).reduce((s, v) => s + v, 0)
  const sx = new Set(x), sy = new Set(y)
  const sym = [...sx].filter((v) => !sy.has(v)).length + [...sy].filter((v) => !sx.has(v)).length
  return pos + sym
}

/**
 * A bot picks, per varied part, the candidate values with the best score (ties split evenly); the expected chance
 * that the full pick is the answer is the product over parts of (answer among the best ? 1 / ties : 0).
 */
export type Feature = (p: LabPuzzle, part: Part, v: Val, cands: Val[]) => number
export function botHit(p: LabPuzzle, f: Feature) {
  let prob = 1
  const ans = p.options[p.answer]
  for (const pt of variedParts(p)) {
    const cands = [...new Map(p.options.map((o) => [key(o[pt]), o[pt]!])).values()]
    const s = cands.map((v) => f(p, pt, v, cands))
    const best = Math.max(...s)
    const top = cands.filter((_, i) => s[i] === best)
    prob *= top.some((v) => key(v) === key(ans[pt])) ? 1 / top.length : 0
  }
  return prob
}

// ---- a run through the real generator and scoring, with a player model -------------------------------------------------

const RANK = Object.fromEntries(Object.keys(LEVELS).map((id, i) => [id, i]))
const T = <X,>(xs: X[]) => xs.map((_, i) => xs[(i % 3) * 3 + Math.floor(i / 3)])
/** The part reads as an easy whole-figure pattern: 3 figures each once per line, or the last line copies an earlier one. */
export function easyLooking(xs: Val[]) {
  const k = xs.map((v) => key(v))
  for (const g of [k, T(k)]) {
    const s0 = new Set(g.slice(0, 3))
    if (s0.size === 3 && g.slice(3, 6).every((v) => s0.has(v)) && new Set(g.slice(3, 6)).size === 3 && g[6] !== g[7] && s0.has(g[6]) && s0.has(g[7])) return true
    for (const l of [0, 3]) if (g[l] === g[6] && g[l + 1] === g[7]) return true
  }
  return false
}
/**
 * Model (an assumption, not data): a rule costs 3 s + 0.9 s × its place in `LEVELS` (sorted by median time, so
 * easy ≈ 3–14 s, medium ≈ 15–26 s, hard ≈ 27–33 s); a rule that reads as an easy whole-figure pattern costs like
 * shape:three. A puzzle takes skill × (4 s + the rules' costs), with lognormal noise.
 */
export function puzzleCost(p: LabPuzzle, trivialDiscount = true) {
  return 4 + p.rules.reduce((s, r) => s + 3 + 0.9 * (trivialDiscount && LEVELS[r.id] !== 'easy' && easyLooking(p.cells.map((c) => c[r.part]!)) ? RANK['shape:three'] : RANK[r.id]), 0)
}
export const gauss = (rand: Rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())

/** What a player does with a puzzle: how long, and whether right. */
export type Play = (p: LabPuzzle, rand: Rand, ctx: { index: number; isRetry: boolean }) => { ms: number; right: boolean }
export interface RunResult { solved: number; wrong: number; wrongAt: number[] }
export function runGame(play: Play, rand: Rand, penalty: (spentMs: number, nthWrong: number) => number = (ms) => penaltyMs(ms)): RunResult {
  let used = 0, solved = 0, wrong = 0, keep: Recipe | undefined, index = 0
  const wrongAt: number[] = []
  for (;;) {
    const level = levelOf(solved)
    const isRetry = !!keep
    const p = mk(level, rand, keep)
    const { ms, right } = play(p, rand, { index: index++, isRetry })
    const spent = Math.max(400, ms)
    if (used + spent >= DURATION_MS) break
    used += spent
    if (right) { solved++; keep = undefined; continue }
    wrong++; wrongAt.push(solved)
    used += penalty(spent, wrong)
    keep = spent < 15_000 && !isRetry ? p.recipe : undefined
    if (used >= DURATION_MS) break
  }
  return { solved, wrong, wrongAt }
}
/** An honest player: skill scales time (1 = model base), slip = chance of a wrong pick per rule. */
export const honest = (skill: number, slip = 0.04, opts: { trivialDiscount?: boolean } = {}): Play => (p, rand) => {
  const ms = 1000 * skill * puzzleCost(p, opts.trivialDiscount ?? true) * Math.exp(0.35 * gauss(rand))
  return { ms, right: rand() >= 1 - (1 - slip) ** p.rules.length }
}
export const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)
  return { mean: m, sd, p10: s[Math.floor(0.1 * s.length)], p90: s[Math.floor(0.9 * s.length)] }
}
export const bestOf = (xs: number[], k: number) => { const out: number[] = []; for (let i = 0; i + k <= xs.length; i += k) out.push(Math.max(...xs.slice(i, i + k))); return out.reduce((a, b) => a + b, 0) / out.length }

const hitPart = (p: LabPuzzle, pt: Part, f: Feature) => {
  const c = [...new Map(p.options.map((o) => [key(o[pt]), o[pt]!])).values()]
  const s = c.map((v) => f(p, pt, v, c)); const b = Math.max(...s); const top = c.filter((_, i) => s[i] === b)
  return top.some((v) => key(v) === key(p.cells[8][pt])) ? 1 / top.length : 0
}
const BOTS: Record<string, Feature> = {
  'most seen in grid': (p, pt, v) => seen(p.cells, pt, v),
  'least seen in grid': (p, pt, v) => -seen(p.cells, pt, v),
  'seen exactly twice': (p, pt, v) => (seen(p.cells, pt, v) === 2 ? 1 : 0),
  'not in grid': (p, pt, v) => (seen(p.cells, pt, v) === 0 ? 1 : 0),
  'middle of the options': (_p, pt, v, c) => -c.reduce<number>((s, w) => s + dist(pt, v, w), 0),
  'odd one out of the options': (_p, pt, v, c) => c.reduce<number>((s, w) => s + dist(pt, v, w), 0),
}
const puzzlesAt = (L: number, n: number, seed: number) => { const r = seeded(seed); return Array.from({ length: n }, () => makeLevelPuzzle(L, r)) }
const pct = (x: number) => `${(100 * x).toFixed(0)}%`

// ---- 1. option shortcuts --------------------------------------------------------------------------------------------------
describe('matrix review: options can be read without the rules', () => {
  const byLevel = [1, 2, 3, 4, 5].map((L) => puzzlesAt(L, 250, 100 + L))

  it('bots per level (printed; chance 25 25 12.5 12.5 12.5 %)', () => {
    for (const [name, f] of Object.entries(BOTS))
      console.log(`${name.padEnd(28)} ${byLevel.map((ps) => pct(ps.reduce((s, p) => s + botHit(p, f), 0) / ps.length).padStart(4)).join(' ')}`)
  })

  it('"seen exactly twice in the grid" stays at its accepted level on levels 3–5', () => {
    // Accepted (2026-12-03): most of it is the "same" / "each once" rules, where the missing value is the rule itself;
    // the growing penalty window keeps counting instead of solving below a weak honest player (see "runs").
    const ps = byLevel.slice(2).flat()
    const hit = ps.reduce((s, p) => s + botHit(p, BOTS['seen exactly twice']), 0) / ps.length
    console.log('seen-twice bot, levels 3–5:', pct(hit))
    expect(hit).toBeLessThan(0.35) // chance 12.5 %; 27–31 % at the review
  })

  it('shape order: the answer is not the option most like the others (fixed: a square of two changes)', () => {
    const ps = byLevel.flat().filter((p) => p.rules.find((r) => r.part === p.focus)?.id === 'order:shift')
    const hit = ps.reduce((s, p) => s + hitPart(p, 'order', BOTS['middle of the options']), 0) / ps.length
    console.log(`order:shift focus, "middle of the options": ${pct(hit)} of ${ps.length} (chance 25 %)`)
    expect(hit).toBeLessThan(0.4)
  })

  it('answer position is even over the 8 slots', () => {
    const counts = Array(8).fill(0)
    for (const p of byLevel.slice(2).flat()) counts[p.answer]++
    for (const c of counts) expect(c).toBeGreaterThan(750 / 8 * 0.6)
  })
})

// ---- 2. readings the "only one answer" check does not try ---------------------------------------------------------------
describe('matrix review: other readings', () => {
  it('a count reading (number of dots / shapes in a set) sometimes points at a wrong option (~1 %)', () => {
    let total = 0, picks = 0
    for (let L = 3; L <= 5; L++) for (const p of puzzlesAt(L, 400, 80 + L)) {
      total++
      for (const pt of ['dots', 'set'] as Part[]) {
        if (!(pt in p.cells[0]) || p.cells.every((c) => key(c[pt]) === key(p.cells[0][pt]))) continue
        const n = (v: unknown) => (pt === 'dots' ? bitCount(v as number) : (v as number[]).length)
        const pr = [...predictions('count', p.cells.map((c) => ({ count: n(c[pt]) }) as LabCell)).values()] as number[]
        if (pr.length && !pr.includes(n(p.cells[8][pt])) && p.options.some((o, i) => i !== p.answer && pr.includes(n(o[pt])))) picks++
      }
    }
    console.log(`count reading picks a wrong option: ${picks} of ${total} (e.g. set:xor with 2 2 2 / 2 2 2 / 1 1 shapes: "same number per row" says 1, the answer has 2)`)
    expect(picks / total).toBeLessThan(0.03)
  })
})

// ---- 3. fairness of what a level holds ---------------------------------------------------------------------------------
describe('matrix review: hard rules that look easy', () => {
  it('nest:chain and quad:squares no longer read as "3 figures, each once per line" (fixed)', () => {
    const by: Record<string, { n: number; e: number }> = {}
    for (let L = 3; L <= 5; L++) for (const p of puzzlesAt(L, 300, 300 + L))
      for (const r of p.rules) if (LEVELS[r.id] !== 'easy') {
        by[r.id] ??= { n: 0, e: 0 }; by[r.id].n++
        if (easyLooking(p.cells.map((c) => c[r.part]!))) by[r.id].e++
      }
    const share = (id: string) => by[id].e / by[id].n
    console.log(Object.entries(by).filter(([id]) => !/fill|dots:(same|three)/.test(id)).sort((a, b) => b[1].e / b[1].n - a[1].e / a[1].n).slice(0, 5)
      .map(([id, v]) => `${id} (${LEVELS[id]}) ${pct(v.e / v.n)} of ${v.n}`).join('\n'))
    expect(Math.max(share('nest:chain'), share('nest:chain-back'), share('quad:squares'))).toBeLessThan(0.1)
  })
})

// ---- 4. whole runs -------------------------------------------------------------------------------------------------------
describe('matrix review: runs', () => {
  const N = 40
  const run = (play: Play, seed: number, pen?: (ms: number, k: number) => number) => {
    const r = seeded(seed); const xs = Array.from({ length: N }, () => runGame(play, r, pen).solved); return { ...stats(xs), best10: bestOf(xs, 10) }
  }
  const sTwice = BOTS['seen exactly twice']
  const counting: Play = (p, r) => ({ ms: 4000, right: r() < botHit(p, sTwice) })
  // reads the easy 2-way part (legit), guesses the 4-way focus
  const halfGuess: Play = (p, r) => ({ ms: 4000, right: r() < (variedParts(p).length > 1 ? 1 / 4 : 1 / p.options.length) })
  const weak = honest(1.5, 0.08)
  const rising = (ms: number, k: number) => penaltyMs(ms) + 5000 * (k - 1)
  /** The game's penalty (user's rule, 2026-12-03): the 15 s window grows by 5 s per earlier wrong answer. */
  const game = (ms: number, k: number) => penaltyMs(ms, k - 1)

  it('with the game\'s penalty, a 4 s "seen twice" bot and "read the easy part, guess the rest" stay under a weak honest player', () => {
    const w = run(weak, 4, game), c = run(counting, 4, game), h = run(halfGuess, 4, game)
    const f = (n: string, s: ReturnType<typeof run>) => `${n}: mean ${s.mean.toFixed(1)} sd ${s.sd.toFixed(1)} best of 10 ${s.best10.toFixed(1)}`
    console.log([f('weak honest', w), f('seen-twice bot 4 s', c), f('easy part + guess 4 s', h)].join('\n'))
    expect(Math.max(c.mean, h.mean)).toBeLessThan(w.mean)
  })

  it('a rising penalty (+5 s per earlier wrong answer) puts both under the weak honest player', () => {
    const w = run(weak, 5, rising), c = run(counting, 5, rising), h = run(halfGuess, 5, rising)
    console.log(`rising: weak ${w.mean.toFixed(1)}, seen-twice bot ${c.mean.toFixed(1)}, easy part + guess ${h.mean.toFixed(1)}`)
    expect(Math.max(c.mean, h.mean)).toBeLessThan(w.mean)
  })
})

// ---- 5. penalty variants (coordinator request 2026-12-03) ----------------------------------------------------------------
// Runs per player: 10 in the suite; set MATRIX_REVIEW_N=300 for the report numbers.
const envN = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATRIX_REVIEW_N)
describe('matrix review: penalty variants', () => {
  const N = envN > 0 ? envN : 10
  const PEN: Record<string, (ms: number, nth: number) => number> = {
    current: (ms) => penaltyMs(ms),
    '1a rising': (ms, nth) => penaltyMs(ms) + 5000 * (nth - 1),
    'window grows': (ms, nth) => Math.max(5000, 15000 + 5000 * (nth - 1) - ms),
  }
  // honest players whose wrong answers grow with difficulty (the battery's model)
  const errProne = (skill: number, err: number, tf = 1): Play => (p, r) => {
    const c = puzzleCost(p); return { ms: 1000 * tf * skill * c * Math.exp(0.35 * gauss(r)), right: r() >= Math.min(0.6, err * c / 30) }
  }
  // tuned counting bot: best feature per part and role, fitted on separate puzzles
  const role = (p: LabPuzzle, pt: Part) => `${pt}/${pt === p.focus ? 'focus' : '2way'}/${p.options.length}`
  const fit: Record<string, Record<string, number>> = {}
  for (let L = 1; L <= 5; L++) for (const p of puzzlesAt(L, 150, 900 + L))
    for (const pt of variedParts(p)) { const k = role(p, pt); fit[k] ??= {}; for (const [n, f] of Object.entries(BOTS)) fit[k][n] = (fit[k][n] ?? 0) + hitPart(p, pt, f) }
  const choice = Object.fromEntries(Object.entries(fit).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]]))
  const tunedHit = (p: LabPuzzle) => variedParts(p).reduce((s, pt) => s * hitPart(p, pt, BOTS[choice[role(p, pt)] ?? 'seen exactly twice']), 1)
  const twiceHit = (p: LabPuzzle) => botHit(p, BOTS['seen exactly twice'])
  const avg = errProne(1.0, 0.18)
  const quick = (hit: (p: LabPuzzle) => number): Play => (p, r, c) => (puzzleCost(p) > 40 ? { ms: 1000, right: r() < hit(p) } : avg(p, r, c))
  const players: [string, Play][] = [
    ['weak honest', errProne(1.5, 0.25)],
    ['average honest', avg],
    ['strong honest', errProne(0.7, 0.1)],
    ['careful average (1.25x time, half errors)', errProne(1.0, 0.09, 1.25)],
    ['careful weak', errProne(1.5, 0.125, 1.25)],
    ['seen-twice bot 4 s', (p, r) => ({ ms: 4000, right: r() < twiceHit(p) })],
    ['tuned counting bot 3 s', (p, r) => ({ ms: 3000, right: r() < tunedHit(p) })],
    ['easy part + guess 4 s', (p, r) => ({ ms: 4000, right: r() < (variedParts(p).length > 1 ? 1 / 4 : 1 / p.options.length) })],
    ['random clicker 0.5 s', (p, r) => ({ ms: 500, right: r() < 1 / p.options.length })],
    ['average, quick random guess if > 40 s', quick((p) => 1 / p.options.length)],
    ['average, quick counting guess if > 40 s', quick(tunedHit)],
  ]
  it('prints mean / best of 10 per player and penalty', () => {
    const rows = players.map(([name, play], i) => `${name.padEnd(42)} ${Object.values(PEN).map((pen) => {
      const r = seeded(500 + i); const xs = Array.from({ length: N }, () => runGame(play, r, pen).solved)
      return `${stats(xs).mean.toFixed(2).padStart(6)} / ${bestOf(xs, 10).toFixed(1).padStart(4)}`
    }).join('   ')}`)
    console.log(`${''.padEnd(42)} ${Object.keys(PEN).map((k) => k.padEnd(16)).join('')}\n${rows.join('\n')}`)
  }, 60_000)
})
