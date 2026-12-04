/**
 * Scoring review of Broken Pattern (2026-12-04). All numbers in the review report come from these cases (seeded).
 * Demonstrating cases log their numbers and assert the finding; none fail on purpose.
 */
import { describe, expect, it } from 'vitest'
import type { Rand } from '../../lib/random'
import { DURATION_MS, LEVELS, PENALTY_MS, levelOf, makePattern, quadrantCells, quadrantPicker, type Pattern } from './scoring'

function mulberry32(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pct = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))]
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const sd = (xs: number[]) => Math.sqrt(avg(xs.map((x) => (x - avg(xs)) ** 2)))
const r2 = (x: number) => Math.round(x * 100) / 100

/** A pool of boards per level, made the way a run makes them (quadrant picker, previous board). */
function boards(level: number, n: number, seed: number) {
  const rand = mulberry32(seed)
  const next = quadrantPicker(rand)
  const out: Pattern[] = []
  let prev: Pattern | undefined
  for (let k = 0; k < n; k++) out.push((prev = makePattern(level, next(), prev, rand)))
  return out
}
const POOL = LEVELS.map((_, i) => boards(i + 1, 150, 100 + i))

/**
 * Wider repeating rules than the generator checks: value = f((a·r + b·c) mod p) for every p up to `maxP`, so also
 * "every column is uniform" (p ≥ size) or "every diagonal is uniform" (p ≥ 2·size − 1) with free values per line.
 * Returns the tiles whose removal makes the feature fit some such rule ('all' = it fits with no tile removed), and
 * for each tile the smallest p that does it.
 */
function wideSkips(xs: number[], size: number, maxP: number) {
  const best = new Map<number, number>()
  let all = Infinity
  for (let p = 1; p <= maxP; p++)
    for (let a = 0; a < p; a++)
      for (let b = 0; b < p; b++) {
        const cls = new Map<number, number[]>()
        xs.forEach((_, i) => {
          const k = (a * Math.floor(i / size) + b * (i % size)) % p
          const l = cls.get(k)
          if (l) l.push(i)
          else cls.set(k, [i])
        })
        const mixed = [...cls.values()].filter((l) => new Set(l.map((i) => xs[i])).size > 1)
        if (mixed.length === 0) { all = Math.min(all, p); continue }
        if (mixed.length > 1) continue
        const l = mixed[0]
        const count = new Map<number, number>()
        for (const i of l) count.set(xs[i], (count.get(xs[i]) ?? 0) + 1)
        if (count.size !== 2) continue
        for (const i of l) if (count.get(xs[i]) === 1 && !best.has(i)) best.set(i, p)
      }
  return { all, best }
}
/** Smallest p under which a tile other than the break could be the broken one (Infinity: none). */
function wideAmbiguity(pt: Pattern, maxP: number) {
  const fs = (['kind', 'rot'] as const).map((a) => wideSkips(pt.tiles.map((t) => t[a]), pt.size, maxP))
  let min = Infinity
  for (let i = 0; i < pt.tiles.length; i++) {
    if (i === pt.broken) continue
    const ps = fs.map((f) => Math.min(f.all, f.best.get(i) ?? Infinity))
    min = Math.min(min, Math.max(...ps))
  }
  return min
}

/**
 * Readable rules beyond the generator's: a free value per row, column, diagonal or anti-diagonal ("every column is
 * uniform"), on top of the p 1–4 repeats. Could another tile be the break under such a reading?
 */
function lineAmbiguous(pt: Pattern) {
  const n = pt.size
  const fns: ((r: number, c: number) => number)[] = [(r) => r, (_, c) => c, (r, c) => r + c, (r, c) => r - c]
  for (let p = 1; p <= 4; p++) for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) fns.push((r, c) => (a * r + b * c) % p)
  const fits = (xs: number[], skip: number) => fns.some((f) => {
    const cls = new Map<number, number>()
    return xs.every((v, i) => {
      if (i === skip) return true
      const k = f(Math.floor(i / n), i % n)
      const s = cls.get(k)
      if (s === undefined) cls.set(k, v)
      return s === undefined || s === v
    })
  })
  const feats = (['kind', 'rot'] as const).map((a) => pt.tiles.map((t) => t[a]))
  return pt.tiles.some((_, i) => i !== pt.broken && feats.every((xs) => fits(xs, i)))
}

describe('broken pattern review: unique answer', () => {
  it('readable wider rules (a free value per row / column / diagonal): never a second answer', () => {
    for (let l = 0; l < LEVELS.length; l++) expect(POOL[l].filter(lineAmbiguous).length).toBe(0)
  })

  it('any lattice rule up to p = 2·size − 1: second answers only under unreadable rules (p 5–9)', () => {
    const rows: string[] = []
    for (let l = 0; l < LEVELS.length; l++) {
      const ps = POOL[l].slice(0, 60).map((pt) => wideAmbiguity(pt, 2 * pt.size - 1))
      const upTo = (P: number) => ps.filter((p) => p <= P).length
      rows.push(`L${l + 1}: p≤4 ${upTo(4)}, p≤6 ${upTo(6)}, p≤${2 * LEVELS[l].size - 1} ${upTo(99)} of ${ps.length}`)
      expect(upTo(4)).toBe(0) // the generator's own check holds
    }
    // e.g. L1: rows alternate 3333 / 2222 with the break in row 2 (3233); under "value by row parity and column mod 3"
    // (p 6, a 3, b 2) row 0 could hold the break instead. No player reads that rule.
    console.log('second answer under any lattice rule\n' + rows.join('\n'))
  })
})

describe('broken pattern review: shortcuts', () => {
  it('quadrants (fixed 2026-12-04): the last 3 boards no longer tell where the next break is', () => {
    // Was a shuffled bag of 4: the 4th board's quadrant was the one not used in the last 3. Now random, never the same
    // twice in a row: given the last 3 quadrants, the next one is spread over every quadrant but the last.
    const rand = mulberry32(7)
    const next = quadrantPicker(rand)
    const qs = Array.from({ length: 20000 }, () => next())
    let missing = 0, cases = 0
    for (let k = 3; k < qs.length; k++) {
      const seen = new Set(qs.slice(k - 3, k))
      if (seen.size !== 3) continue
      cases++
      if (!seen.has(qs[k])) missing++
    }
    // Under the bag this was 1 (always the missing one); now about 1/3 (one of the 3 allowed quadrants).
    expect(missing / cases).toBeLessThan(0.4)
    expect(qs.every((q, k) => k === 0 || q !== qs[k - 1])).toBe(true)
  })

  it('position: edge and corner shares vs their share of the tiles, and the most frequent tile', () => {
    const rows: string[] = []
    for (let l = 0; l < LEVELS.length; l++) {
      const { size } = LEVELS[l]
      const pool = boards(l + 1, 400, 200 + l)
      const cnt = new Array(size * size).fill(0)
      let edge = 0, corner = 0
      for (const p of pool) {
        cnt[p.broken]++
        const r = Math.floor(p.broken / size), c = p.broken % size
        const er = r === 0 || r === size - 1, ec = c === 0 || c === size - 1
        if (er || ec) edge++
        if (er && ec) corner++
      }
      const edgeArea = (4 * size - 4) / (size * size), cornerArea = 4 / (size * size)
      const sorted = [...cnt].sort((a, b) => b - a)
      const top = sorted.slice(0, Math.ceil(size * size / 4)).reduce((a, b) => a + b, 0) / pool.length
      rows.push(`L${l + 1}: edge ${r2(edge / pool.length)} (area ${r2(edgeArea)}), corner ${r2(corner / pool.length)} (area ${r2(cornerArea)}), `
        + `busiest quarter of the tiles holds ${r2(top)} of breaks, never-used tiles ${cnt.filter((x) => x === 0).length}`)
    }
    console.log('break position\n' + rows.join('\n'))
  })

  it('value frequency: clicking the tile with the rarest kind + turn finds the break how often?', () => {
    const rows: string[] = []
    for (let l = 0; l < LEVELS.length; l++) {
      let hit = 0
      for (const p of POOL[l]) {
        const key = (i: number) => p.tiles[i].kind * 4 + p.tiles[i].rot
        const cnt = new Map<number, number>()
        p.tiles.forEach((_, i) => cnt.set(key(i), (cnt.get(key(i)) ?? 0) + 1))
        const min = Math.min(...cnt.values())
        const rare = p.tiles.map((_, i) => i).filter((i) => cnt.get(key(i)) === min)
        if (rare.includes(p.broken)) hit += 1 / rare.length
      }
      rows.push(`L${l + 1}: ${r2(hit / POOL[l].length)} (chance ${r2(1 / LEVELS[l].size ** 2)})`)
    }
    console.log('rarest kind + turn finds the break\n' + rows.join('\n'))
  })

  it('previous board: is the broken tile more often a changed tile than the others?', () => {
    const rows: string[] = []
    for (let l = 0; l < LEVELS.length; l++) {
      const pool = POOL[l]
      let brokenChanged = 0, changedShare = 0
      for (let k = 1; k < pool.length; k++) {
        const a = pool[k], b = pool[k - 1]
        const ch = a.tiles.map((t, i) => t.kind !== b.tiles[i].kind || t.rot !== b.tiles[i].rot)
        if (ch[a.broken]) brokenChanged++
        changedShare += ch.filter(Boolean).length / ch.length
      }
      rows.push(`L${l + 1}: break on a changed tile ${r2(brokenChanged / (pool.length - 1))}, tiles changed ${r2(changedShare / (pool.length - 1))}`)
    }
    console.log('previous board\n' + rows.join('\n'))
  })
})

/** Smallest square area around the break (radius 1 = 3 × 3, 2 = 5 × 5) in which it no longer fits a rule. */
function radiusNeeded(p: Pattern) {
  const br = Math.floor(p.broken / p.size), bc = p.broken % p.size
  for (const reach of [1, 2]) {
    const cells: number[] = []
    for (let r = Math.max(0, br - reach); r <= Math.min(p.size - 1, br + reach); r++)
      for (let c = Math.max(0, bc - reach); c <= Math.min(p.size - 1, bc + reach); c++) cells.push(r * p.size + c)
    if (!fitsRect(p, cells)) return reach
  }
  return 3
}
function fitsRect(p: Pattern, cells: number[]) {
  return (['kind', 'rot'] as const).every((attr) => {
    for (const P of [1, 2, 3, 4]) for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) {
      const cls = new Map<number, number>()
      if (cells.every((i) => {
        const k = (a * Math.floor(i / p.size) + b * (i % p.size)) % P
        const s = cls.get(k)
        if (s === undefined) cls.set(k, p.tiles[i][attr])
        return s === undefined || s === p.tiles[i][attr]
      })) return true
    }
    return false
  })
}

describe('broken pattern review: luck', () => {
  it('board difficulty within a level: edge / corner, area needed to see the break, which feature breaks', () => {
    const rows: string[] = []
    for (let l = 0; l < LEVELS.length; l++) {
      const pool = POOL[l]
      const rad = pool.map(radiusNeeded)
      const kindBreak = pool.filter((p) => p.rules.some((r) => r.attr === 'kind' && p.tiles[p.broken].kind !== valueOf(r, p))).length
      rows.push(`L${l + 1}: visible in 3×3 ${r2(rad.filter((x) => x === 1).length / pool.length)}, needs 5×5 ${r2(rad.filter((x) => x === 2).length / pool.length)}`
        + (LEVELS[l].rules.length > 1 ? `, kind broken ${r2(kindBreak / pool.length)}` : ''))
    }
    console.log('board difficulty\n' + rows.join('\n'))
  })
})
function valueOf(rule: Pattern['rules'][number], p: Pattern) {
  const r = Math.floor(p.broken / p.size), c = p.broken % p.size, n = rule.vals.length
  return rule.vals[(((rule.a * r + rule.b * c + rule.off) % n) + n) % n]
}

// ---- run simulation -------------------------------------------------------------------------------------------------
/**
 * A player model (assumed, no play data): time to find a board = `base` × level factor × board factor × lognormal
 * noise, plus a slip (a wrong click) with probability `slip`. Level factor 1, 1.3, 1.6, 2.2, 2.6, 3 (bigger boards and two
 * features); board factor 1.4 when the break needs the 5 × 5 area, 1.2 on the edge. Click + 0.3 s found pause each.
 */
interface Player { base: number; noise: number; slip: number }
const LEVEL_FACTOR = [1, 1.3, 1.6, 2.2, 2.6, 3]
function gauss(rand: Rand) { return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) }
const DIFF = POOL.map((pool) => pool.map((p) => {
  const r = Math.floor(p.broken / p.size), c = p.broken % p.size
  const edge = r === 0 || c === 0 || r === p.size - 1 || c === p.size - 1
  return (radiusNeeded(p) === 2 ? 1.4 : 1) * (edge ? 1.2 : 1)
}))
function honestRun(pl: Player, rand: Rand, boardLuck = true) {
  let t = 0, found = 0
  for (;;) {
    const l = Math.min(levelOf(found), 6) - 1
    const pool = DIFF[l]
    const f = boardLuck ? pool[Math.floor(rand() * pool.length)] : avg(pool)
    const need = pl.base * LEVEL_FACTOR[l] * f * Math.exp(pl.noise * gauss(rand)) + (rand() < pl.slip ? PENALTY_MS / 1000 : 0)
    if (t + need > DURATION_MS / 1000) return found
    t += need + 0.3
    found++
  }
}
/** Clicking tiles without looking: `memory` = never the same tile twice on a board; `clickS` per click. */
function clickerRun(rand: Rand, memory: boolean, clickS = 0.25, quadrantAware = false) {
  let t = 0, found = 0, k = 0
  for (;;) {
    const l = Math.min(levelOf(found), 6) - 1
    const n = LEVELS[l].size ** 2
    // with quadrant tracking: skip the last break's quadrant (since 2026-12-04 the only thing tracking tells)
    const tiles = quadrantAware && k > 0 ? Math.round(n * 3 / 4) : n
    const pos = memory ? Math.floor(rand() * tiles) : (() => { let m = 0; while (rand() >= 1 / tiles) m++; return m })()
    t += (pos + 1) * clickS + pos * PENALTY_MS / 1000
    if (t > DURATION_MS / 1000) return found
    t += 0.3
    found++
    k++
  }
}
const runs = (f: (r: Rand) => number, n: number, seed: number) => { const rand = mulberry32(seed); return Array.from({ length: n }, () => f(rand)) }
const summary = (xs: number[]) => `mean ${r2(avg(xs))}, p10–p90 ${pct(xs, 0.1)}–${pct(xs, 0.9)}, sd ${r2(sd(xs))}`

describe('broken pattern review: strategies and score scale', () => {
  const weak: Player = { base: 12, noise: 0.5, slip: 0.15 }
  const mid: Player = { base: 7, noise: 0.45, slip: 0.1 }
  const strong: Player = { base: 3.5, noise: 0.4, slip: 0.05 }
  const W = runs((r) => honestRun(weak, r), 400, 1)
  const M = runs((r) => honestRun(mid, r), 400, 2)
  const S = runs((r) => honestRun(strong, r), 400, 3)

  it('blind clicking scores below a weak honest player, with or without quadrant tracking', () => {
    const random = runs((r) => clickerRun(r, false), 400, 4)
    const sys = runs((r) => clickerRun(r, true), 400, 5)
    const sysQ = runs((r) => clickerRun(r, true, 0.25, true), 400, 6)
    console.log(`clicking blindly: random ${summary(random)}\n  each tile once ${summary(sys)}\n  each tile once + quadrant tracking ${summary(sysQ)}\n`
      + `honest (model): weak ${summary(W)}\n  mid ${summary(M)}\n  strong ${summary(S)}`)
    // Clicking each tile once costs (n − 1) / 2 wrong clicks per board on average: 37.5 s on 4 × 4, 60 s on 5 × 5.
    expect(avg(random)).toBeLessThan(avg(sys))
    expect(avg(sys)).toBeLessThan(avg(W))
    // Skipping the last quadrant helps a little but stays below a weak honest player (the bag lifted it by half).
    expect(avg(sysQ)).toBeLessThan(avg(W))
  })

  it('same player, many runs: spread vs the weak–strong gap; the share that comes from board draws', () => {
    const gap = avg(S) - avg(W)
    const noLuck = runs((r) => honestRun(mid, r, false), 400, 8)
    console.log(`mid player: ${summary(M)}; sd / gap ${r2(sd(M) / gap)}, p10–p90 / gap ${r2((pct(M, 0.9) - pct(M, 0.1)) / gap)}; `
      + `without board-difficulty draws sd ${r2(sd(noLuck))}`)
    expect(sd(M) / gap).toBeLessThan(0.3)
  })

  it('ceiling: a very fast player keeps scoring more (no cap at level 6)', () => {
    const elite = runs((r) => honestRun({ base: 2, noise: 0.3, slip: 0.03 }, r), 300, 9)
    console.log(`elite (2 s base): ${summary(elite)}`)
    expect(avg(elite)).toBeGreaterThan(avg(S))
  })

  it('board generation is fast enough for the 0.3 s found pause', () => {
    const rand = mulberry32(11)
    const times: number[] = []
    for (let l = 1; l <= 6; l++) {
      let prev: Pattern | undefined
      const t0 = performance.now()
      for (let k = 0; k < 40; k++) prev = makePattern(l, k % 4, prev, rand)
      times.push((performance.now() - t0) / 40)
    }
    console.log(`ms per board by level: ${times.map(r2).join(', ')}`)
    expect(Math.max(...times)).toBeLessThan(50)
  })
})

it('quadrantCells with edges covers all tiles (sanity for the position numbers)', () => {
  for (const { size } of LEVELS) expect([0, 1, 2, 3].flatMap((q) => quadrantCells(size, q, true)).length).toBe(size * size)
})
