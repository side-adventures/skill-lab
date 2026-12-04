import { randInt, shuffle, type Rand } from '../../lib/random'

export const DURATION_MS = 120_000
/** A wrong click takes this much time off the clock. */
export const PENALTY_MS = 5_000
/** Correct answers per level: every 3 make the pattern harder. */
export const PER_LEVEL = 3

/**
 * A tile: one of 3 kinds (0 triangle = half the tile cut diagonally, 1 quarter circle, 2 half tile), turned to one of
 * 4 corners / sides (`rot`, clockwise). Every kind looks different in each of its 4 turns.
 */
export interface Tile { kind: number; rot: number }
export type Attr = keyof Tile

/**
 * A repeating rule for one feature: the value at (row, col) is `vals[(a·row + b·col + off) mod vals.length]`.
 * (a, b) = (0, 1) repeats along a row, (1, 0) down a column, (1, 1) along the diagonals.
 */
export interface Rule { attr: Attr; vals: number[]; a: number; b: number; off: number }

export interface Pattern {
  level: number
  size: number
  rules: Rule[]
  tiles: Tile[]
  /** The tile that breaks the rule (row * size + col). */
  broken: number
}

export const levelOf = (correct: number) => 1 + Math.floor(correct / PER_LEVEL)

const pick = <T,>(xs: T[], rand: Rand) => xs[randInt(0, xs.length - 1, rand)]
const dir1D = (rand: Rand): [number, number] => pick([[0, 1], [1, 0]], rand)

/** Rotation values for a cycle of p: all 4 turns in order (either way round), or 2 different turns. */
function rotVals(p: number, rand: Rand) {
  if (p === 4) return pick([[0, 1, 2, 3], [0, 3, 2, 1]], rand)
  return shuffle([0, 1, 2, 3], rand).slice(0, 2)
}
const kindVals = (p: number, rand: Rand) => shuffle([0, 1, 2], rand).slice(0, p)

/** Where a rule repeats: along rows, down columns, either line (picked per board), the other line, diagonals, knight steps. */
export type RuleDir = 'row' | 'col' | '1d' | 'other1d' | 'diag' | 'knight'
/**
 * `edges`: the broken tile may be on any cell, the outer edge too (the game since 2026-12-04); off = interior cells
 * only (the Broken Pattern Lab's "Inside only").
 */
export interface Spec { size: number; rules: { attr: Attr; p: number; dir: RuleDir }[]; edges?: boolean }
export const LEVELS: Spec[] = [
  { size: 4, rules: [{ attr: 'rot', p: 2, dir: '1d' }], edges: true },
  { size: 5, rules: [{ attr: 'rot', p: 4, dir: '1d' }], edges: true },
  { size: 5, rules: [{ attr: 'rot', p: 4, dir: 'diag' }], edges: true },
  { size: 6, rules: [{ attr: 'rot', p: 4, dir: '1d' }, { attr: 'kind', p: 2, dir: 'other1d' }], edges: true },
  { size: 6, rules: [{ attr: 'rot', p: 4, dir: 'diag' }, { attr: 'kind', p: 3, dir: '1d' }], edges: true },
  { size: 6, rules: [{ attr: 'rot', p: 4, dir: 'knight' }, { attr: 'kind', p: 3, dir: 'diag' }], edges: true },
]
export const levelSpec = (level: number) => LEVELS[Math.min(level, LEVELS.length) - 1]

/**
 * The cells of one quadrant the broken tile may be on. Default: interior cells only (never on the outer edge; the middle
 * row / column of an odd board is left out). `edges`: every cell, the middle row / column of an odd board shared out
 * pinwheel-style (and the centre to the top left), so the 4 quadrants stay about the same size.
 */
export function quadrantCells(size: number, q: number, edges = false) {
  const half = (size - 1) / 2
  const out: number[] = []
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      let qq: number
      if (!edges) {
        if (r === 0 || c === 0 || r === size - 1 || c === size - 1 || r === half || c === half) continue
        qq = (r > half ? 2 : 0) + (c > half ? 1 : 0)
      } else {
        const top = r < half || (r === half && c < half) || (r === half && c === half)
        const left = c < half || (c === half && r > half) || (r === half && c === half)
        qq = (top ? 0 : 2) + (left ? 0 : 1)
      }
      if (qq === q) out.push(r * size + c)
    }
  return out
}

export const valueAt = (rule: Rule, r: number, c: number) => {
  const p = rule.vals.length
  return rule.vals[(((rule.a * r + rule.b * c + rule.off) % p) + p) % p]
}

/** Could `xs` (one feature, row by row) be a repeating rule with only the cell `skip` out of line? */
export function fitsExcept(xs: number[], size: number, skip: number) {
  for (const p of [1, 2, 3, 4])
    for (let a = 0; a < p; a++)
      for (let b = 0; b < p; b++) {
        const cls = new Map<number, number>()
        let ok = true
        for (let i = 0; i < xs.length && ok; i++) {
          if (i === skip) continue
          const k = (a * Math.floor(i / size) + b * (i % size)) % p
          const seen = cls.get(k)
          if (seen === undefined) cls.set(k, xs[i])
          else if (seen !== xs[i]) ok = false
        }
        if (ok) return true
      }
  return false
}

/** Do the values `xs` at the cells `cells` (row, col) fit one repeating rule (p 1–4, any direction), all of them? */
function fitsCells(cells: [number, number][], xs: number[]) {
  for (const p of [1, 2, 3, 4])
    for (let a = 0; a < p; a++)
      for (let b = 0; b < p; b++) {
        const cls = new Map<number, number>()
        if (cells.every(([r, c], i) => {
          const k = (a * r + b * c) % p
          const seen = cls.get(k)
          if (seen === undefined) cls.set(k, xs[i])
          return seen === undefined || seen === xs[i]
        })) return true
      }
  return false
}

/** How far around the broken tile the break must show: the 5 × 5 area (cut off at the board's edge). */
export const LOCAL_REACH = 2

/**
 * True when the tiles around the break (the 5 × 5 area, cut off at the edge) all still fit some repeating rule, the
 * broken tile included: looking near it, nothing would be wrong. Such a board is never used (2026-12-04).
 */
export function hiddenLocally(p: Pattern) {
  const br = Math.floor(p.broken / p.size), bc = p.broken % p.size
  const cells: [number, number][] = []
  for (let r = Math.max(0, br - LOCAL_REACH); r <= Math.min(p.size - 1, br + LOCAL_REACH); r++)
    for (let c = Math.max(0, bc - LOCAL_REACH); c <= Math.min(p.size - 1, bc + LOCAL_REACH); c++) cells.push([r, c])
  return (['kind', 'rot'] as Attr[]).every((a) => fitsCells(cells, cells.map(([r, c]) => p.tiles[r * p.size + c][a])))
}

/**
 * The longest straight line of neighbouring tiles through the broken tile along which the broken rule keeps the same
 * value (a row, column or diagonal; 0 when the rule has none, as with knight steps).
 */
export function brokenLineLength(p: Pattern, rule: Rule) {
  const pp = rule.vals.length
  const br = Math.floor(p.broken / p.size), bc = p.broken % p.size
  const on = (r: number, c: number) => r >= 0 && c >= 0 && r < p.size && c < p.size
  let best = 0
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    if ((((rule.a * dr + rule.b * dc) % pp) + pp) % pp !== 0) continue
    let n = 1
    for (const s of [1, -1]) for (let k = 1; on(br + s * k * dr, bc + s * k * dc); k++) n++
    best = Math.max(best, n)
  }
  return best
}

/** True when some other tile could be the broken one under a different repeating rule. */
export function isAmbiguous(p: Pattern) {
  const feats = (['kind', 'rot'] as Attr[]).map((a) => p.tiles.map((t) => t[a]))
  return p.tiles.some((_, i) => i !== p.broken && feats.every((xs) => fitsExcept(xs, p.size, i)))
}

/** Tiles that differ between two boards of the same size (all of them when the sizes differ). */
export function tilesChanged(a: Pattern, b: Pattern) {
  if (a.size !== b.size) return a.tiles.length
  return a.tiles.filter((t, i) => t.kind !== b.tiles[i].kind || t.rot !== b.tiles[i].rot).length
}

/**
 * A pattern for a level, with the broken tile in quadrant `q` (spread evenly over a run by the caller).
 * Retries until no other tile could be read as the broken one, the break shows in the 5 × 5 area around it and on a
 * line of at least 3 equal tiles of its rule (where the rule has such lines), and at least half the tiles differ from
 * the previous board `prev` (otherwise the break could be found by comparing the two boards).
 */
export function makePattern(level: number, q: number, prev?: Pattern, rand: Rand = Math.random): Pattern {
  return makePatternFor(levelSpec(level), level, q, prev, rand, Infinity)!
}

/** A pattern for any spec (the Broken Pattern Lab); undefined when `maxTries` boards found no valid one. */
export function makePatternFor(spec: Spec, level: number, q: number, prev?: Pattern, rand: Rand = Math.random, maxTries = 3000): Pattern | undefined {
  for (let tries = 0; tries < maxTries; tries++) {
    const [d1a, d1b] = dir1D(rand)
    const rules: Rule[] = spec.rules.map(({ attr, p, dir }) => {
      const [a, b] =
        dir === 'row' ? [0, 1] : dir === 'col' ? [1, 0]
        : dir === '1d' ? [d1a, d1b] : dir === 'other1d' ? [d1b, d1a] : dir === 'diag' ? pick([[1, 1], [1, p - 1]], rand) : pick([[1, 2], [2, 1]], rand)
      return { attr, a, b, off: randInt(0, p - 1, rand), vals: attr === 'rot' ? rotVals(p, rand) : kindVals(p, rand) }
    })
    const fixedKind = randInt(0, 2, rand)
    const tiles: Tile[] = Array.from({ length: spec.size * spec.size }, (_, i) => {
      const r = Math.floor(i / spec.size), c = i % spec.size
      const rot = rules.find((x) => x.attr === 'rot')!
      const kind = rules.find((x) => x.attr === 'kind')
      return { rot: valueAt(rot, r, c), kind: kind ? valueAt(kind, r, c) : fixedKind }
    })
    const broken = pick(quadrantCells(spec.size, q, spec.edges), rand)
    // Break one changing feature: another value from its own cycle, so the tile itself looks like all the others.
    const rule = pick(rules, rand)
    tiles[broken] = { ...tiles[broken], [rule.attr]: pick(rule.vals.filter((v) => v !== tiles[broken][rule.attr]), rand) }
    const pattern = { level, size: spec.size, rules, tiles, broken }
    if (prev && tilesChanged(pattern, prev) * 2 < pattern.tiles.length) continue
    // The break must show near it, and (when its rule has lines of equal tiles) sit on such a line of 3 or more.
    const line = brokenLineLength(pattern, rule)
    if (line > 0 && line < 3) continue
    if (hiddenLocally(pattern)) continue
    if (!isAmbiguous(pattern)) return pattern
  }
  return undefined
}

/**
 * Quadrants for the broken tile over a run: random, only never the same one twice in a row. (Was a shuffled bag of 4,
 * which gave the 4th board's quadrant away: review 2026-12-04.)
 */
export function quadrantPicker(rand: Rand = Math.random) {
  let last = -1
  return () => {
    const q = pick([0, 1, 2, 3].filter((x) => x !== last), rand)
    last = q
    return q
  }
}
