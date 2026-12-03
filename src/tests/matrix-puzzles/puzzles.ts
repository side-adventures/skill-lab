/**
 * Matrix Lab: random puzzles from the new figure ideas, to try them out before any of them goes into Matrix Puzzles.
 * Not a scored test. Puzzles are built straight from their rules; there is no full "only one answer" check here
 * (the game has one), so a puzzle may now and then allow a second reading.
 */
import { randInt, shuffle, type Rand } from '../../lib/random'

// ---- parts: what a cell is made of -----------------------------------------------------------------------------------

/** Clearly different shapes (index = shape id). */
export const SHAPE_NAMES = ['triangle', 'square', 'circle', 'star', 'cross', 'heart', 'moon', 'arrow', 'bolt', 'hexagon']
/** The shapes in use for copies, shape order and sets (ids above): moon and bolt are out (2026-11-28), too thin to read
 * as small copies; the hexagon is only for shape in shape (it could pass for a circle when small). */
export const SHAPE_IDS = [0, 1, 2, 3, 4, 5, 7]
/** Shapes with room for a shape inside (shape in shape): triangle, square, circle, cross, heart, hexagon (2026-12-02). */
const ROOMY = [0, 1, 2, 4, 5, 9]

/** What the middle of the cells shows (the dots and stripes go round / behind it). */
export type Kind = 'copies' | 'order' | 'nest' | 'set' | 'quad'
export const KINDS: Kind[] = ['copies', 'order', 'nest', 'set', 'quad']
export const KIND_NAMES: Record<Kind, string> = {
  copies: 'Copies', order: 'Shape order', nest: 'Shape in shape', set: 'Shape sets', quad: '2 × 2 grid',
}

/**
 * The parts of a cell, each a number or a short list:
 * - shape (one of SHAPE_IDS), count 1–9 (no tripling: 1 3 9 is too easy), fill 0–2 (black, grey, white): the copies;
 * - order: 3 shape ids, drawn left to right;
 * - nest: [outer, inner] shape ids; ofill / ifill: their fills;
 * - set: 1–4 different shape ids in a row, in the order you read them: combining keeps the 1st cell's shapes first;
 * - quad: 4 colours (0 black, 1 grey, 2 white): top left, top right, bottom left, bottom right;
 * - dots: bit mask over the 8 edge spots (bit 0 top left, clockwise); stripe: −1 none, 0–3 direction.
 */
export type Part = 'shape' | 'count' | 'fill' | 'order' | 'nest' | 'ofill' | 'ifill' | 'set' | 'quad' | 'dots' | 'stripe'
export type Val = number | number[]
export type LabCell = Partial<Record<Part, Val>>

export const key = (v: unknown) => JSON.stringify(v)
const eq = (a: Val | undefined, b: Val | undefined) => key(a) === key(b)
const pick = <T,>(xs: T[], rand: Rand) => xs[randInt(0, xs.length - 1, rand)]
const bitsOf = (m: number, n: number) => Array.from({ length: n }, (_, i) => i).filter((i) => (m >> i) & 1)
export const bitCount = (m: number) => bitsOf(m, 9).length
const rot8 = (m: number, k: number) => { const s = ((k % 8) + 8) % 8; return ((m << s) | (m >> (8 - s))) & 255 }
const maskOf = (ids: number[]) => ids.reduce((m, i) => m | (1 << i), 0)

/** How each part can be misread: other ways to combine two cells, other moves, small changes. */
interface PartType {
  valid: (v: Val) => boolean
  ops?: ((a: Val, b: Val) => Val)[]
  moves?: ((v: Val) => Val)[]
  near: (v: Val, rand: Rand) => Val[]
}
const num = (lo: number, hi: number, cyc = 0): PartType => ({
  valid: (v) => typeof v === 'number' && (cyc ? true : v >= lo && v <= hi),
  near: (v) => [-1, 1, -2, 2].map((d) => (cyc ? ((((v as number) + d) % cyc) + cyc) % cyc : (v as number) + d)),
})
const maskOps = [(a: number, b: number) => a | b, (a: number, b: number) => a ^ b, (a: number, b: number) => a & b, (a: number, b: number) => a & ~b]
const swap = (xs: number[], i: number, j: number) => { const c = [...xs]; [c[i], c[j]] = [c[j], c[i]]; return c }
const turnQ = (q: number[]) => [q[2], q[0], q[3], q[1]]

export const PARTS: Record<Part, PartType> = {
  shape: { valid: (v) => typeof v === 'number' && SHAPE_IDS.includes(v), near: (_, rand) => shuffle(SHAPE_IDS, rand) },
  count: {
    ...num(1, 9),
    ops: [(a, b) => (a as number) + (b as number), (a, b) => Math.abs((a as number) - (b as number)), (a, b) => (a as number) * (b as number)],
    moves: [(v) => (v as number) + 1, (v) => (v as number) - 1, (v) => (v as number) * 2, (v) => (v as number) + 2],
  },
  fill: num(0, 2),
  ofill: num(0, 2),
  ifill: num(0, 2),
  stripe: num(0, 3, 4),
  dots: {
    valid: (v) => typeof v === 'number' && v > 0 && v < 256 && bitCount(v) <= 6,
    ops: maskOps.map((f) => (a: Val, b: Val) => f(a as number, b as number) & 255),
    moves: [1, -1, 2, -2].map((k) => (v: Val) => rot8(v as number, k)),
    near: (v) => bitsOf(v as number, 8).flatMap((i) => [-1, 1].map((d) => ((v as number) & ~(1 << i)) | (1 << ((i + d + 8) % 8)))),
  },
  set: {
    valid: (v) => Array.isArray(v) && v.length >= 1 && v.length <= 4 && new Set(v).size === v.length,
    // In reading order: what the 1st cell has comes first, then what only the 2nd has.
    ops: [
      (a, b) => [...(a as number[]), ...(b as number[]).filter((x) => !(a as number[]).includes(x))],
      (a, b) => [...(b as number[]), ...(a as number[]).filter((x) => !(b as number[]).includes(x))],
      (a, b) => [...(a as number[]).filter((x) => !(b as number[]).includes(x)), ...(b as number[]).filter((x) => !(a as number[]).includes(x))],
      (a, b) => [...(b as number[]).filter((x) => !(a as number[]).includes(x)), ...(a as number[]).filter((x) => !(b as number[]).includes(x))],
      (a, b) => (a as number[]).filter((x) => (b as number[]).includes(x)),
    ],
    near: (v) => { const xs = v as number[]; return [[...xs].reverse(), [...xs.slice(1), xs[0]], xs.slice(1), xs.slice(0, -1)] },
  },
  order: {
    valid: (v) => Array.isArray(v) && v.length === 3,
    moves: [(v) => [(v as number[])[2], (v as number[])[0], (v as number[])[1]], (v) => [(v as number[])[1], (v as number[])[2], (v as number[])[0]],
      (v) => swap(v as number[], 0, 1), (v) => swap(v as number[], 1, 2), (v) => swap(v as number[], 0, 2)],
    // Every other order of the same shapes, then one shape swapped for another.
    near: (v, rand) => {
      const [a, b, c] = v as number[]
      const perms = [[a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]
      const other = shuffle(SHAPE_IDS.filter((x) => ![a, b, c].includes(x)), rand)
      return [...perms, ...[0, 1, 2].map((i, k) => (v as number[]).map((x, j) => (j === i ? other[k % other.length] : x)))]
    },
  },
  nest: {
    valid: (v) => Array.isArray(v) && v.length === 2 && v[0] !== v[1],
    ops: [(a, b) => [(a as number[])[0], (b as number[])[1]], (a, b) => [(b as number[])[0], (a as number[])[1]], (a, b) => [(a as number[])[1], (b as number[])[0]]],
    moves: [(v) => [(v as number[])[1], (v as number[])[0]]],
    near: (v, rand) => { const [o, i] = v as number[]; const s = pick(ROOMY.filter((x) => x !== o && x !== i), rand); return [[i, o], [o, s], [s, i]] },
  },
  quad: {
    valid: (v) => Array.isArray(v) && v.length === 4,
    ops: [
      (a, b) => (a as number[]).map((x, i) => (x === (b as number[])[i] ? x : 1)),
      (a, b) => (a as number[]).map((x, i) => Math.min(x, (b as number[])[i])),
      (a, b) => (a as number[]).map((x, i) => Math.max(x, (b as number[])[i])),
    ],
    moves: [(v) => turnQ(v as number[]), (v) => turnQ(turnQ(turnQ(v as number[]))), (v) => [(v as number[])[1], (v as number[])[0], (v as number[])[3], (v as number[])[2]]],
    near: (v, rand) => { const q = v as number[]; const i = randInt(0, 3, rand); return [0, 1, 2].filter((c) => c !== q[i]).map((c) => q.map((x, j) => (j === i ? c : x))) },
  },
}

// ---- rules: 9 values for one part ------------------------------------------------------------------------------------

export type Dir = 'row' | 'col' | 'both'
export interface LabRule {
  part: Part
  /** A short name for the log, e.g. "count:double". */
  id: string
  /** Shown after the answer. */
  text: string
  dir: Dir
  /** Not an easy one (medium or hard): what the "no easy rules" mode and the options' 4-way split look for. */
  hard: boolean
  /** How hard the rule is (set from `LEVELS` by its id). */
  level: Level
  grid: Val[]
  /** For misreadings: how the rule builds the 3rd cell of a line from the first two, or each cell from the last. */
  op?: (a: Val, b: Val) => Val
  move?: (v: Val) => Val
  /** Extra misreadings of the missing cell, when the rule can't give them through `op` / `move`. */
  wrong?: Val[]
}

/**
 * Rule difficulty. Easy: seen by comparing neighbouring cells (the same, one step, each once). Medium: one clear
 * operation to apply (move, double, add, combine). Hard: several things at once or a twist (what disappears, row and
 * column together).
 */
export type Level = 'easy' | 'medium' | 'hard'
export const LEVEL_RANK: Record<Level, number> = { easy: 0, medium: 1, hard: 2 }
/**
 * Rule levels (2026-12-02): the 35 rules sorted by median puzzle time in the Matrix Data Lab, split by the user into
 * 13 easy, 14 medium and 8 hard (nest:parts reworked and set to medium).
 */
export const LEVELS: Record<string, Level> = {
  'count:same': 'easy', 'shape:same': 'easy', 'count:grid': 'easy', 'count:step': 'easy', 'shape:three': 'easy',
  'count:double': 'easy', 'count:plus': 'easy', 'ifill:three': 'easy', 'fill:same': 'easy', 'stripe:same': 'easy',
  'fill:step': 'easy', 'stripe:turn': 'easy',
  'nest:parts': 'medium', 'set:xor': 'medium', 'dots:same': 'medium', 'set:or': 'medium', 'ofill:three': 'medium',
  'quad:turn': 'medium', 'fill:three': 'medium', 'order:shift': 'medium', 'nest:combine-back': 'medium',
  'quad:lighter': 'medium', 'order:window': 'medium', 'dots:three': 'medium', 'order:swaps': 'medium',
  'quad:darker': 'medium', 'quad:mix': 'medium',
  'nest:chain': 'hard', 'dots:turn': 'hard', 'nest:chain-back': 'hard', 'dots:rowcol': 'hard', 'dots:xor': 'hard',
  'nest:combine': 'hard', 'dots:or': 'hard', 'quad:squares': 'hard',
}
/** Rules are built with a rough `hard` flag; the level table then decides. */
const leveled = (r: LabRule | undefined) => {
  if (!r) return r
  r.level = LEVELS[r.id] ?? (r.hard ? 'hard' : 'easy')
  r.hard = r.level !== 'easy'
  return r
}

const transpose = <T,>(xs: T[]) => xs.map((_, i) => xs[(i % 3) * 3 + Math.floor(i / 3)])
const lines = (f: (r: number) => Val[]) => [0, 1, 2].flatMap(f)
const along = (d: Dir) => (d === 'col' ? 'down the columns' : 'along the rows')
const each = (d: Dir) => (d === 'col' ? 'each column' : 'each row')
const orient = (g: Val[], d: Dir) => (d === 'col' ? transpose(g) : g)

/**
 * The two complete lines must teach the rule: no other way to combine or move (the misreadings in `PARTS`) may fit both
 * of them and still give another answer in the last line. Example: "shared shapes disappear" needs a shown line where
 * a shape is shared, or "all shapes of the first two" fits just as well.
 */
export function teaches(r: LabRule) {
  if (r.dir === 'both') return true
  const g = r.dir === 'col' ? transpose(r.grid) : r.grid
  const L = [0, 1, 2].map((i) => g.slice(i * 3, i * 3 + 3))
  const t = PARTS[r.part]
  if (r.op) return !(t.ops ?? []).some((f) => L.slice(0, 2).every(([a, b, c]) => eq(f(a, b), c)) && !eq(f(L[2][0], L[2][1]), L[2][2]))
  if (r.move) return !(t.moves ?? []).some((f) => L.slice(0, 2).every(([a, b, c]) => eq(f(a), b) && eq(f(b), c)) && !eq(f(L[2][1]), L[2][2]))
  return true
}

function sameRule(part: Part, vals: Val[], dir: Dir, name: string): LabRule {
  return { part, id: `${part}:same`, text: `${name}: the same within ${each(dir)}`, dir, hard: false, level: 'easy', grid: orient(lines((r) => [vals[r], vals[r], vals[r]]), dir) }
}
function threeRule(part: Part, vals: Val[], dir: Dir, name: string, rand: Rand): LabRule {
  const s = pick([1, 2], rand)
  return { part, id: `${part}:three`, text: `${name}: 3 values, each once in ${each(dir)}`, dir, hard: false, level: 'easy', grid: orient(lines((r) => [0, 1, 2].map((c) => vals[(c + r * s) % 3])), dir) }
}
function moveRule(part: Part, starts: Val[], steps: ((v: Val) => Val)[], dir: Dir, id: string, text: string, hard: boolean): LabRule {
  const g = lines((r) => { const a = starts[r]; const b = steps[0](a); return [a, b, steps[1](b)] })
  return { part, id, text, dir, hard, level: hard ? 'hard' : 'easy', grid: orient(g, dir), move: steps[0] === steps[1] ? steps[0] : undefined }
}
function combineRule(part: Part, pair: () => [Val, Val], op: (a: Val, b: Val) => Val, dir: Dir, id: string, text: string): LabRule | undefined {
  const t = PARTS[part]
  const g = lines(() => {
    for (let n = 0; n < 200; n++) {
      const [a, b] = pair()
      const c = op(a, b)
      if (t.valid(c) && !eq(a, b) && !eq(c, a) && !eq(c, b)) return [a, b, c]
    }
    return []
  })
  return g.length === 9 ? { part, id, text, dir, hard: true, level: 'hard', grid: orient(g, dir), op } : undefined
}

const distinct = (n: number, make: () => Val) => { const out = new Map<string, Val>(); for (let i = 0; out.size < n && i < 500; i++) { const v = make(); out.set(key(v), v) } return [...out.values()] }
const sparse = (lo: number, hi: number, n: number, rand: Rand) => maskOf(shuffle(Array.from({ length: n }, (_, i) => i), rand).slice(0, randInt(lo, hi, rand)))
const dirFor = (cols: boolean, rand: Rand): Dir => (cols && rand() < 0.4 ? 'col' : 'row')

/** The rules a part can get. `hard` false: only easy ones; true: only medium and hard ones. */
function ruleFor(part: Part, opts: LabOptions, hard: boolean, rand: Rand) {
  // Asked for a rule that is not easy: draw again when the level table says this one is easy.
  for (let n = 0; ; n++) {
    const r = leveled(baseRule(part, opts, hard, rand))
    if (!hard || !r || r.level !== 'easy' || n >= 30) return r
  }
}
function baseRule(part: Part, opts: LabOptions, hard: boolean, rand: Rand): LabRule | undefined {
  const dir = dirFor(opts.cols, rand)
  const three3 = (xs: number[]) => shuffle(xs, rand).slice(0, 3)
  switch (part) {
    case 'shape': return pick([sameRule, threeRule], rand)(part, three3(SHAPE_IDS), dir, 'Shape', rand)
    case 'fill': case 'ofill': case 'ifill': {
      const name = { fill: 'Fill', ofill: 'Outer fill', ifill: 'Inner fill' }[part]
      if (part !== 'fill') return threeRule(part, three3([0, 1, 2]), dir, name, rand)
      const k = randInt(0, 2, rand)
      if (k === 0) return sameRule(part, three3([0, 1, 2]), dir, name)
      if (k === 1) return threeRule(part, three3([0, 1, 2]), dir, name, rand)
      const up = rand() < 0.5
      return moveRule(part, [0, 1, 2].map(() => (up ? 0 : 2)), [0, 1].map(() => (v: Val) => (v as number) + (up ? 1 : -1)), dir, `${part}:step`, `${name}: ${up ? 'black → grey → white' : 'white → grey → black'} ${along(dir)}`, false)
    }
    case 'stripe': {
      if (rand() < 0.5) return sameRule(part, three3([0, 1, 2, 3]), dir, 'Stripes')
      const k = pick([1, -1], rand)
      return moveRule(part, three3([0, 1, 2, 3]), [0, 1].map(() => (v: Val) => ((((v as number) + k) % 4) + 4) % 4), dir, 'stripe:turn', `Stripes: turn 45° ${k > 0 ? 'clockwise' : 'anticlockwise'} per cell, ${along(dir)}`, false)
    }
    case 'count': {
      const hardNums = opts.numbers.filter((k) => k !== 'step')
      const kinds = hard ? (opts.mode !== 'mixed' ? (hardNums.length ? hardNums : ['double', 'grid', 'plus']) : opts.numbers) : ['step', 'same']
      const k = pick(kinds.length ? kinds : ['step'], rand)
      if (k === 'same') return sameRule(part, three3([1, 2, 3, 4, 5, 6]), dir, 'Number')
      if (k === 'step') {
        const d = pick([1, -1], rand)
        const starts = [0, 1, 2].map(() => (d > 0 ? randInt(1, 7, rand) : randInt(3, 9, rand)))
        return moveRule(part, starts, [0, 1].map(() => (v: Val) => (v as number) + d), dir, 'count:step', `Number: one ${d > 0 ? 'more' : 'fewer'} per cell, ${along(dir)}`, false)
      }
      if (k === 'double') {
        const down = rand() < 0.4
        const starts = [0, 1, 2].map(() => (down ? pick([4, 8], rand) : pick([1, 2], rand)))
        return moveRule(part, starts, [0, 1].map(() => (v: Val) => (down ? (v as number) / 2 : (v as number) * 2)), dir, 'count:double', `Number: ${down ? 'halves' : 'doubles'} per cell, ${along(dir)}`, true)
      }
      if (k === 'grid') {
        // cell = row factor × column factor (1 2 4 / 1 2 4 / 2 4 8)
        const colF = rand() < 0.7 ? [1, 2, 4] : [4, 2, 1]
        const rowF = pick([[1, 1, 2], [1, 2, 1], [2, 1, 1], [1, 2, 2], [2, 2, 1]], rand)
        return { part, id: 'count:grid', text: `Number: doubles ${colF[0] === 1 ? 'left to right' : 'right to left'} in every row; rows with a 2 at the start are doubled too (row × column)`, dir: 'both', hard: true, level: 'hard', grid: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => rowF[r] * colF[c])) }
      }
      // Never a line that also reads as a step: B = 2 × A gives 1 2 3, 2 4 6, 3 6 9.
      const plusPair = (): [Val, Val] => { for (;;) { const a = randInt(1, 5, rand), b = randInt(1, 5, rand); if (b !== 2 * a) return [a, b] } }
      return combineRule(part, plusPair, (a, b) => (a as number) + (b as number), dir, 'count:plus', `Number: A + B = C ${along(dir)}`)
    }
    case 'dots': {
      if (!hard) return rand() < 0.5
        ? sameRule(part, distinct(3, () => sparse(1, 2, 8, rand)), dir, 'Dots')
        : threeRule(part, distinct(3, () => sparse(1, 2, 8, rand)), dir, 'Dots', rand)
      const k = pick(['turn', 'or', 'xor', 'rowcol'], rand)
      if (k === 'turn') {
        const s = pick([1, 2, -1, -2], rand)
        return moveRule(part, distinct(3, () => sparse(1, 3, 8, rand)), [0, 1].map(() => (v: Val) => rot8(v as number, s)), dir, 'dots:turn', `Dots: move ${Math.abs(s)} spot${Math.abs(s) > 1 ? 's' : ''} ${s > 0 ? 'clockwise' : 'anticlockwise'} per cell, ${along(dir)}`, true)
      }
      if (k === 'rowcol') {
        const s = shuffle([0, 1, 2, 3, 4, 5, 6, 7], rand)
        return { part, id: 'dots:rowcol', text: 'Dots: every cell has its row’s dot plus its column’s dot', dir: 'both', hard: true, level: 'hard', grid: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (1 << s[r]) | (1 << s[3 + c]))) }
      }
      const or = k === 'or'
      return combineRule(part, () => [sparse(1, 3, 8, rand), sparse(1, 3, 8, rand)], or ? (a, b) => (a as number) | (b as number) : (a, b) => (a as number) ^ (b as number), dir,
        `dots:${k}`, or ? `Dots: A + B = C ${along(dir)}: the 3rd cell has all dots of the first two` : `Dots: shared dots disappear ${along(dir)}`)
    }
    case 'order': {
      const sets = rand() < 0.5 ? [0, 1, 2].map(() => three3(SHAPE_IDS)) : (() => { const t = three3(SHAPE_IDS); return [t, swap(t, 0, 1), [t[2], t[0], t[1]]] })()
      const k = pick([0, 1, 2, 4], rand)
      const M = PARTS.order.moves!
      if (k === 4) {
        // 4 shapes go round, 3 show at a time: 1 2 3 → 2 3 4 → 3 4 1 (or the other way).
        const d = pick([1, -1], rand)
        const four = () => shuffle(SHAPE_IDS, rand).slice(0, 4)
        const t0 = four()
        const cyc = rand() < 0.5 ? [0, 1, 2].map(four) : [t0, t0, t0]
        const st = [0, 1, 2].map(() => randInt(0, 3, rand))
        const win = (t: number[], s0: number) => [0, 1, 2].map((i) => t[(((s0 + i) % 4) + 4) % 4])
        const g = lines((rr) => [0, 1, 2].map((c) => win(cyc[rr], st[rr] + c * d)))
        const t = cyc[2], s8 = st[2] + 2 * d
        const ans = win(t, s8)
        return {
          part, id: 'order:window', dir, hard: true, level: 'hard', grid: orient(g, dir),
          text: `Shape order: 4 shapes go round and 3 show at a time; per cell ${along(dir)} they move one place ${d > 0 ? 'left (a new one comes in on the right)' : 'right (a new one comes in on the left)'}`,
          wrong: [win(t, s8 + d), win(t, s8 - 2 * d), [...ans].reverse(), [ans[0], t[(((s8 + 3) % 4) + 4) % 4], ans[2]]],
        }
      }
      if (k === 0) return moveRule(part, sets, [M[0], M[0]], dir, 'order:shift', `Shape order: the last shape jumps to the front, per cell ${along(dir)}`, true)
      if (k === 1) return moveRule(part, sets, [M[1], M[1]], dir, 'order:shift', `Shape order: the first shape jumps to the back, per cell ${along(dir)}`, true)
      return moveRule(part, sets, [M[2], M[3]], dir, 'order:swaps', `Shape order: swap the first two, then the last two, ${along(dir)}`, true)
    }
    case 'nest': {
      const all = ROOMY
      if (!hard) {
        // Outer and inner read apart, each with its own 3 shapes (6 roomy shapes, so never a shape inside itself): each
        // part is either "each once in every row and column" or "the same along each row / down each column". Never just
        // 3 different pairs (both the same along the same lines, or both "each once" shifted alike): those read like 3
        // plain shapes.
        const s6 = shuffle(all, rand)
        const make = (vals: number[]) => {
          if (rand() < 0.5) return { grid: threeRule('shape', vals, 'row', '', rand).grid, d: undefined as Dir | undefined }
          const d: Dir = opts.cols && rand() < 0.5 ? 'col' : 'row'
          return { grid: sameRule('shape', vals, d, '').grid, d }
        }
        for (let n = 0; n < 60; n++) {
          const o = make(s6.slice(0, 3)), i = make(s6.slice(3, 6))
          const grid = o.grid.map((v, k) => [v as number, i.grid[k] as number])
          if (new Set(grid.map(key)).size <= 3) continue
          const say = (name: string, x: { d?: Dir }) => (x.d ? `the ${name} shape stays the same ${x.d === 'col' ? 'down each column' : 'along each row'}` : `the ${name} shapes are each once in every row and column`)
          const dirs = [o.d, i.d].filter(Boolean) as Dir[]
          return {
            part, id: 'nest:parts', hard: false, level: 'easy', grid,
            dir: (dirs.length === 2 && dirs[0] !== dirs[1] ? 'both' : dirs[0] ?? 'row') as Dir,
            text: `Shape in shape: ${say('outer', o)}; ${say('inner', i)}`,
          }
        }
        return undefined
      }
      const pair = () => { const s = shuffle(all, rand); return [[s[0], s[1]], [s[2], s[3]]] as [Val, Val] }
      const k = rand()
      if (k < 0.5) {
        // A chain: each shape shows twice in a line, once outside and once inside.
        // Forward: each cell's inner shape is the next cell's outer one; backward: its outer shape is the next one's inner.
        const fwd = rand() < 0.5
        // Each line its own 3 shapes (turned copies of one line read like 3 figures, each once per line).
        const rowsT = [0, 1, 2].map(() => three3(all))
        const g = lines((r) => { const t = rowsT[r]; const cells = [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]; return fwd ? cells : cells.map(([o, i]) => [i, o]) })
        return {
          part, id: fwd ? 'nest:chain' : 'nest:chain-back', dir, hard: true, level: 'hard', grid: orient(g, dir),
          text: fwd
            ? `Shape in shape: each cell's inner shape is the next cell's outer shape, so every shape shows twice ${along(dir)} (once outside, once inside)`
            : `Shape in shape: each cell's outer shape is the next cell's inner shape, so every shape shows twice ${along(dir)} (once outside, once inside)`,
        }
      }
      return rand() < 0.5
        ? combineRule(part, pair, PARTS.nest.ops![0], dir, 'nest:combine', `Shape in shape: the 3rd cell has the outer shape of the 1st and the inner shape of the 2nd, ${along(dir)}`)
        : combineRule(part, pair, PARTS.nest.ops![1], dir, 'nest:combine-back', `Shape in shape: the 3rd cell has the inner shape of the 1st and the outer shape of the 2nd, ${along(dir)}`)
    }
    case 'set': {
      const or = rand() < 0.5
      const pool = shuffle(SHAPE_IDS, rand).slice(0, 4)
      const sub = () => shuffle(pool, rand).slice(0, randInt(1, 2, rand))
      const first = dir === 'col' ? 'top' : 'left'
      return combineRule(part, () => [sub(), sub()], PARTS.set.ops![or ? 0 : 2], dir, `set:${or ? 'or' : 'xor'}`, or
        ? `Shape sets: A + B = C ${along(dir)}: the 3rd cell has all shapes of the first two, the ${first} cell's first, in their order`
        : `Shape sets: shapes in both of the first two disappear, ${along(dir)}; the rest keep their order, the ${first} cell's first`)
    }
    case 'quad': {
      const rq = () => [0, 1, 2, 3].map(() => randInt(0, 2, rand))
      // Hard: mix, darker / lighter; easy: turn, each square its own rule.
      const k = hard ? randInt(1, 2, rand) : pick([0, 3], rand)
      if (k === 0) {
        const cw = rand() < 0.6
        const M = PARTS.quad.moves!
        const starts = distinct(3, () => { const q = rq(); return new Set(q).size > 1 && !eq(q, turnQ(turnQ(q))) ? q : [0, 1, 2, 2] })
        return moveRule(part, starts, [0, 1].map(() => M[cw ? 0 : 1]), dir, 'quad:turn', `2 × 2: the pattern turns a quarter ${cw ? 'clockwise' : 'anticlockwise'} per cell, ${along(dir)}`, false)
      }
      if (k === 1) {
        const bw = () => [0, 1, 2, 3].map(() => pick([0, 2], rand))
        return combineRule(part, () => [bw(), bw()], PARTS.quad.ops![0], dir, 'quad:mix', `2 × 2: mix ${along(dir)}: the same colour stays, black + white turns grey`)
      }
      if (k === 2) {
        const dark = rand() < 0.6
        return combineRule(part, () => [rq(), rq()], PARTS.quad.ops![dark ? 1 : 2], dir, `quad:${dark ? 'darker' : 'lighter'}`, `2 × 2: each square takes the ${dark ? 'darker' : 'lighter'} of the first two, ${along(dir)}`)
      }
      // Each square its own simple rule: one constant, the rest "3 colours once per line".
      const fixedSq = randInt(0, 3, rand)
      const col = randInt(0, 2, rand)
      const per = [0, 1, 2, 3].map((sq) => (sq === fixedSq ? Array(9).fill(col) : threeRule('fill', shuffle([0, 1, 2], rand), dir, '', rand).grid))
      return { part, id: 'quad:squares', text: `2 × 2: one square is always the same colour; each other square has black, grey and white once in ${each(dir)}`, dir, hard: false, level: 'easy', grid: Array.from({ length: 9 }, (_, n) => per.map((g) => g[n] as number)) }
    }
  }
}

/**
 * Outer and inner fill: each colour once per line, each picked on its own, so inside and outside may share a colour
 * (white shapes get a black outline, so white in white still reads).
 */
function nestFills(opts: LabOptions, rand: Rand): LabRule[] {
  const o = leveled(threeRule('ofill', shuffle([0, 1, 2], rand), dirFor(opts.cols, rand), 'Outer fill', rand))!
  const i = leveled(threeRule('ifill', shuffle([0, 1, 2], rand), dirFor(opts.cols, rand), 'Inner fill', rand))!
  return [o, i]
}

// ---- puzzles ---------------------------------------------------------------------------------------------------------

export type NumberRule = 'double' | 'grid' | 'plus' | 'step'
export interface LabOptions {
  kinds: Kind[]
  /** Hard rules for the number of copies. */
  numbers: NumberRule[]
  dots: 'off' | 'easy' | 'hard' | 'mixed'
  stripes: boolean
  /** Rules may also run down the columns. */
  cols: boolean
  /**
   * levels: the changes follow the level plan (`LEVEL_PLAN`, by the puzzle's number in the visit);
   * random2: 2 random rules (on different parts, at least one on the figure), every rule about equally often, so
   * every rule comes with many partners (for difficulty data); twoHard: one figure rule and one dot rule, neither easy;
   * mixed: the older loose mix.
   */
  mode: 'levels' | 'random2' | 'twoHard' | 'mixed'
  /** Levels mode: always this level (1–5), or null for the level by puzzle number. */
  fixedLevel: number | null
}
export const DEFAULT_OPTIONS: LabOptions = { kinds: [...KINDS], numbers: ['double', 'grid', 'plus'], dots: 'mixed', stripes: true, cols: true, mode: 'levels', fixedLevel: null }

/**
 * The Matrix Data Lab: one fixed setup, no settings, its own log. For timing every rule: each puzzle has 2 random rules
 * (any level), so every rule meets many partners. Change it only together with `TAG` in MatrixDataLabTest.tsx, so downloads from
 * different setups never mix.
 */
export const DATA_OPTIONS: LabOptions = {
  ...DEFAULT_OPTIONS,
  kinds: [...KINDS],
  numbers: ['double', 'grid', 'plus'],
  dots: 'mixed',
  stripes: true,
  cols: true,
  mode: 'random2',
  fixedLevel: null,
}

/** Which puzzle of the visit gets which level: 1, 2, 3–4, 5–6, then 7 on. */
export const levelOfRound = (round: number) => (round <= 1 ? 1 : round === 2 ? 2 : round <= 4 ? 3 : round <= 6 ? 4 : 5)
/** The changes a level may have (one combination picked at random), as rule levels. */
export const LEVEL_PLAN: Level[][][] = [
  [['easy']],
  [['medium']],
  [['easy', 'medium']],
  [['easy', 'hard'], ['medium', 'medium']],
  [['easy', 'easy', 'hard'], ['easy', 'medium', 'medium'], ['medium', 'hard']],
]
export interface LabPuzzle {
  kind: Kind
  /** In "levels" mode: the level this puzzle was made for. */
  level?: number
  rules: LabRule[]
  cells: LabCell[]
  options: LabCell[]
  answer: number
  /** The rule the options split on (4 ways, or all of them when nothing else changes). */
  focus: Part
  /** Levels (the game): the recipe it was made from, to make the same rules again with new values. */
  recipe?: Recipe
}

/** The parts each kind of figure has, besides dots and stripes. */
const KIND_PARTS: Record<Kind, Part[]> = {
  copies: ['shape', 'count', 'fill'], order: ['order', 'fill'], nest: ['nest', 'ofill', 'ifill'], set: ['set', 'fill'], quad: ['quad'],
}
const randomValue = (part: Part, rand: Rand): Val => {
  const s9 = shuffle(SHAPE_IDS, rand)
  switch (part) {
    case 'shape': return s9[0]
    case 'count': return randInt(1, 4, rand)
    case 'fill': case 'ofill': return randInt(0, 2, rand)
    case 'ifill': return randInt(0, 2, rand)
    case 'stripe': return randInt(0, 3, rand)
    case 'dots': return sparse(0, 2, 8, rand)
    case 'order': return s9.slice(0, 3)
    case 'nest': return shuffle(ROOMY, rand).slice(0, 2)
    case 'set': return s9.slice(0, 2)
    case 'quad': return [0, 1, 2, 3].map(() => randInt(0, 2, rand))
  }
}

/** Wrong values for a part: misreadings of its rule, then small changes; ones seen in the grid as often as the answer first. */
function wrongValues(rule: LabRule | undefined, part: Part, cells: LabCell[], n: number, rand: Rand): Val[] | undefined {
  const ranked = rankedWrong(rule, part, cells, rand)
  if (!ranked) return undefined
  // Shape order, 4 ways: a square of two separate changes (I-RAVEN): the answer, a misreading, and both with the same
  // shape swapped in. Each option is then as far from the others as any other, so "the option most like the others"
  // finds nothing (it found the answer 85 % of the time when all 3 wrong orders were edits of it; 2026-12-03 review).
  if (part === 'order' && n === 3) {
    const a = cells[8].order as number[]
    // The swapped-in shape goes where answer and misreading agree, so the two pairs differ the same way.
    for (const m of ranked as number[][]) for (const pos of shuffle([0, 1, 2], rand).filter((i) => a[i] === m[i]))
      for (const x of shuffle(SHAPE_IDS.filter((y) => !a.includes(y) && !m.includes(y)), rand)) {
        const sa = a.map((v, i) => (i === pos ? x : v)), sm = m.map((v, i) => (i === pos ? x : v))
        if (new Set([a, m, sa, sm].map(key)).size === 4) return [m, sa, sm]
      }
  }
  return ranked.length >= n ? ranked.slice(0, n) : undefined
}
/** All wrong values for a part, the likeliest misreadings first. */
function rankedWrong(rule: LabRule | undefined, part: Part, cells: LabCell[], rand: Rand): Val[] | undefined {
  const t = PARTS[part]
  const a = cells[8][part]!
  const v = (i: number) => cells[i][part]!
  const [x, y] = rule?.dir === 'col' ? [v(2), v(5)] : [v(6), v(7)]
  const [p, q] = rule?.dir === 'col' ? [v(6), v(7)] : [v(2), v(5)]
  const cands: Val[] = []
  for (const op of t.ops ?? []) cands.push(op(x, y), op(p, q), op(y, x))
  for (const mv of t.moves ?? []) cands.push(mv(y), mv(q), mv(a))
  if (rule?.wrong) cands.unshift(...rule.wrong)
  if (rule?.move) cands.push(rule.move(rule.move(y)), rule.move(x))
  cands.push(...t.near(a, rand), ...t.near(y, rand), v(2), v(5), v(6), v(7))
  const seen = (w: Val) => cells.slice(0, 8).filter((c) => eq(c[part], w)).length
  const out = new Map<string, Val>()
  for (const w of cands) if (t.valid(w) && !eq(w, a) && !out.has(key(w))) out.set(key(w), w)
  const ok = [...out.values()]
  if (!ok.length) return undefined
  const sa = seen(a)
  return ok.map((w, i) => ({ w, k: Math.abs(seen(w) - sa) * 100 + (i / ok.length) * 10 + rand() * 6 }))
    .sort((m, o) => m.k - o.k).map((m) => m.w)
}

/** Every rule the switches allow (ids from `LEVELS`). */
function ruleIds(opts: LabOptions) {
  return Object.keys(LEVELS).filter((id) => {
    const [part, k] = id.split(':') as [Part, string]
    if (part === 'dots') return opts.dots !== 'off'
    if (part === 'stripe') return opts.stripes
    if (part === 'count' && ['double', 'grid', 'plus'].includes(k)) return (opts.numbers as string[]).includes(k)
    return true
  })
}
const partOf = (id: string) => id.split(':')[0] as Part
const ON_ALL = ['dots', 'stripe'] as Part[]
/** The figures two rules can share: different parts, at least one on the figure itself. */
function kindsFor(a: string, b: string, kinds: Kind[]) {
  const [p, q] = [partOf(a), partOf(b)]
  if (p === q || (ON_ALL.includes(p) && ON_ALL.includes(q))) return []
  return kinds.filter((k) => [p, q].every((x) => ON_ALL.includes(x) || KIND_PARTS[k].includes(x)))
}
/**
 * "2 random rules": pairs drawn with weights so that every rule comes up about equally often, whatever figure it
 * belongs to (picking 2 parts of a random figure gave dots and stripes in half the puzzles, and some rules never).
 * Weights by iterative scaling: a pair's chance ∝ weight × weight; each step scales a weight toward an even share.
 * Fully even is impossible (number, order, nest, set and 2 × 2 rules can only pair with shape, fill, dot and stripe
 * rules, which are fewer), and scaling on would run off to extremes; 20 steps give every rule 0.86–1.19 × the average.
 */
function pairWeights(ids: string[], kinds: Kind[]) {
  const ok = ids.map((a) => ids.map((b) => (kindsFor(a, b, kinds).length ? 1 : 0)))
  const w = ids.map(() => 1)
  for (let it = 0; it < 20; it++) {
    const m = ids.map((_, i) => w[i] * ok[i].reduce((sum: number, c, j) => sum + c * w[j], 0))
    const mean = m.reduce((x, y) => x + y, 0) / m.length
    m.forEach((mi, i) => { if (mi > 0) w[i] *= Math.sqrt(mean / mi) })
  }
  return w
}
const weightCache = new Map<string, { ids: string[]; w: number[] }>()
/**
 * Extra weight per rule from how many puzzles it already has (Data Lab): a rule's weight is how many puzzles it is short
 * of `NEED_TARGET`, but never below `NEED_FLOOR`. So rules short of data come up far more, and no rule ever drops out:
 * well-covered ones (hard ones too) keep coming up now and then, as partners for the others.
 */
export const NEED_TARGET = 12
export const NEED_FLOOR = 1.5
export function needBoost(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.keys(LEVELS).map((id) => [id, Math.max(NEED_FLOOR, NEED_TARGET - (counts[id] ?? 0))]))
}
function pickPair(opts: LabOptions, kinds: Kind[], rand: Rand, boost?: Record<string, number>) {
  const ck = key([ruleIds(opts), kinds])
  let c = weightCache.get(ck)
  if (!c) { const ids = ruleIds(opts); c = { ids, w: pairWeights(ids, kinds) }; weightCache.set(ck, c) }
  const { ids } = c
  const w = c.w.map((x, i) => x * (boost?.[ids[i]] ?? 1))
  const total = w.reduce((x, y) => x + y, 0)
  const draw = () => { let r = rand() * total; for (let i = 0; i < ids.length; i++) { r -= w[i]; if (r <= 0) return ids[i] } return ids[ids.length - 1] }
  for (;;) {
    const a = draw(), b = draw()
    const ks = kindsFor(a, b, kinds)
    if (ks.length) return { ids: [a, b], kind: pick(ks, rand) }
  }
}
/** A rule with exactly this id. */
function ruleById(id: string, opts: LabOptions, rand: Rand) {
  for (let n = 0; n < 400; n++) {
    const r = ruleFor(partOf(id), opts, rand() < 0.5, rand)
    if (r?.id === id) return r
  }
  return undefined
}

/** `round`: the puzzle's number in the visit (sets the level in "levels" mode); `boost`: extra weight per rule id
 * ("2 random rules" only, see `needBoost`). */
export function makeLabPuzzle(opts: LabOptions, rand: Rand = Math.random, round = 1, boost?: Record<string, number>): LabPuzzle {
  const kinds = opts.kinds.length ? opts.kinds : KINDS
  const twoHard = opts.mode === 'twoHard'
  // Levels: the game's own generator (the lab's switches don't apply).
  if (opts.mode === 'levels') return makeLevelPuzzle(opts.fixedLevel ?? levelOfRound(round), rand)
  // "2 random rules": a pair keeps its rules through redraws of the grid, so pairs that are hard to build aren't
  // dropped (that would make their rules rarer); only a pair that keeps failing is drawn again.
  let pair = opts.mode === 'random2' ? pickPair(opts, kinds, rand, boost) : undefined
  for (let tries = 0; ; tries++) {
    if (pair && tries > 0 && tries % 60 === 0) pair = pickPair(opts, kinds, rand, boost)
    const kind = pair ? pair.kind : pick(kinds, rand)
    const rules: LabRule[] = []
    const add = (r: LabRule | undefined) => { if (r) rules.push(r) }
    if (opts.mode === 'random2') {
      for (const id of pair!.ids) add(ruleById(id, opts, rand))
      if (rules.length < 2) continue
    } else if (twoHard) {
      // Copies have no number rule above easy any more (2026-12-02 levels).
      if (kind === 'copies' && kinds.length > 1) continue
      add(ruleFor(kind === 'copies' ? 'count' : kind, opts, true, rand))
      add(ruleFor('dots', opts, true, rand))
      if (rules.length < 2) continue
    } else if (kind === 'copies') {
      add(ruleFor('count', opts, opts.numbers.length > 0, rand))
      add(ruleFor(pick(['shape', 'fill'] as Part[], rand), opts, false, rand))
    } else if (kind === 'nest') {
      add(ruleFor('nest', opts, rand() < 0.5, rand))
      if (rand() < 0.5) rules.push(...nestFills(opts, rand))
    } else {
      add(ruleFor(kind, opts, kind !== 'quad' || rand() < 0.5, rand))
      if (kind !== 'quad' && rand() < 0.4) add(ruleFor('fill', opts, false, rand))
    }
    if (rules.length === 0) continue
    if (opts.dots !== 'off' && opts.mode === 'mixed') {
      const hard = opts.dots === 'hard' || (opts.dots === 'mixed' && rand() < 0.4)
      if (opts.dots !== 'mixed' || rand() < 0.75) add(ruleFor('dots', opts, hard, rand))
    }
    if (opts.stripes && opts.mode === 'mixed' && rand() < 0.6) add(ruleFor('stripe', opts, false, rand))

    const p = build(kind, rules, rand, 8, false)
    if (p) return p
  }
}

/**
 * A puzzle of `kind` from its rules: what doesn't change stays plain, then the checks, then `n` options (8, or 4 on
 * levels 1–2). `unique`: also check that every part has only one answer whatever rule a player sees in it (the game).
 */
function build(kind: Kind, rules: LabRule[], rand: Rand, n: 4 | 8, unique: boolean): LabPuzzle | undefined {
  const parts = [...KIND_PARTS[kind], 'dots', 'stripe'] as Part[]
  const fixed = Object.fromEntries(parts.map((pt) => [pt, randomValue(pt, rand)])) as LabCell
  // What doesn't change stays plain: no stripes, no dots, white shapes.
  fixed.stripe = -1
  fixed.dots = 0
  for (const f of ['fill', 'ofill', 'ifill'] as Part[]) if (f in fixed) fixed[f] = 2
  const cells: LabCell[] = Array.from({ length: 9 }, (_, i) => {
    const c: LabCell = { ...fixed }
    for (const r of rules) c[r.part] = r.grid[i]
    return c
  })
  // The inner shape always stands out from the outer one.
  if (kind === 'nest' && cells.some((c) => !PARTS.nest.valid(c.nest!))) return undefined
  // A line rule must not leave the grid looking constant.
  if (rules.some((r) => new Set(r.grid.map(key)).size < 2)) return undefined
  // Every rule is taught by the lines shown in full.
  if (rules.some((r) => !teaches(r))) return undefined
  // A harder rule must not read, as a whole, like "the same" or "each once" per line: it would play like an easy rule
  // (chains, 2 × 2 squares all shifting alike, a shape-order window; 2026-12-03 review).
  if (rules.some((r) => r.level !== 'easy' && !/:(same|three)$/.test(r.id) && readsPlain(r.grid))) return undefined
  // The game: whatever rule a player sees in a part, it gives the same answer.
  if (unique && !isUnique(cells)) return undefined

  // Options: 4 values of the rule to work out (answer + 3 misreadings) × 2 of another changing part; with only one
  // changing part, all options differ in it. With 4 options (levels 1–2: one change), just the 4 values. The game's
  // 3-rule puzzles are laid out below.
  const ruleOf = (pt: Part) => rules.find((r) => r.part === pt)
  // The options split 4 ways on the hardest rule with enough values (fills have only 3 colours: they split 2 ways).
  const splits = rules.filter((r) => !['fill', 'ofill', 'ifill'].includes(r.part))
  const from = splits.length ? splits : rules
  const top = Math.max(...from.map((r) => LEVEL_RANK[r.level]))
  const focusRule = pick(from.filter((r) => LEVEL_RANK[r.level] === top), rand)
  const others = shuffle(rules.filter((r) => r !== focusRule).map((r) => r.part), rand)
  // Only parts that change in the grid vary, so a glance at a part that never changes rules nothing out.
  const answerCell = cells[8]
  const done = (all: LabCell[]) => {
    const options = shuffle(all, rand)
    return { kind, rules, cells, options, answer: options.findIndex((o) => key(o) === key(answerCell)), focus: focusRule.part }
  }
  // The game, 3 rules (level 5): every rule counts.
  if (unique && n === 8 && rules.length === 3) {
    const one = (r: LabRule) => wrongValues(r, r.part, cells, 1, rand)?.[0]
    const easy = rules.filter((r) => r.level === 'easy')
    if (focusRule.level === 'hard' && easy.length === 2) {
      // Easy + easy + hard: 4 values of the hard rule, each in 2 options that differ in one easy rule, for two hard
      // values the one, for the other two the other (each easy value in half the options). So it takes the hard rule
      // and one easy rule, and you don't know in advance which one; the easy rules alone leave 2 options.
      const wh = wrongValues(focusRule, focusRule.part, cells, 3, rand)
      const [x, y] = shuffle(easy, rand)
      const wx = one(x), wy = one(y)
      if (!wh || wx === undefined || wy === undefined) return undefined
      const [h0, h1, h2, h3] = [answerCell[focusRule.part]!, ...shuffle(wh, rand)]
      const [xa, ya] = [answerCell[x.part]!, answerCell[y.part]!]
      const cell = (h: Val, xv: Val, yv: Val): LabCell => ({ ...answerCell, [focusRule.part]: h, [x.part]: xv, [y.part]: yv })
      return done([cell(h0, xa, ya), cell(h0, wx, ya), cell(h1, xa, wy), cell(h1, wx, wy), cell(h2, xa, ya), cell(h2, xa, wy), cell(h3, wx, ya), cell(h3, wx, wy)])
    }
    // Otherwise (easy + medium + medium) 2 × 2 × 2: the answer and its likeliest misreading for each rule.
    const pairs = rules.map((r) => [r.part, answerCell[r.part]!, one(r)] as const)
    if (pairs.some((q) => q[2] === undefined)) return undefined
    let all: LabCell[] = [{ ...answerCell }]
    for (const [pt, a, w] of pairs) all = all.flatMap((c) => [{ ...c, [pt]: a }, { ...c, [pt]: w! }])
    return done(all)
  }
  let w2: { part: Part; w: Val } | undefined
  if (n === 8) for (const pt of others) { const w = wrongValues(ruleOf(pt), pt, cells, 1, rand); if (w) { w2 = { part: pt, w: w[0] }; break } }
  const wf = wrongValues(focusRule, focusRule.part, cells, w2 ? n / 2 - 1 : n - 1, rand)
  if (!wf) return undefined
  const all = [answerCell[focusRule.part]!, ...wf].flatMap((f) =>
    (w2 ? [answerCell[w2.part]!, w2.w] : [undefined]).map((s) => ({ ...answerCell, [focusRule.part]: f, ...(w2 && { [w2.part]: s }) })))
  return done(all)
}

// ---- the game: levels from recipes -------------------------------------------------------------------------------------

/** The game's setup: every figure and rule. */
export const GAME_OPTIONS: LabOptions = { ...DEFAULT_OPTIONS, kinds: [...KINDS], numbers: ['double', 'grid', 'plus'], dots: 'mixed', stripes: true, cols: true }
/** The figure's own main part: from it, at least one rule (fills, dots and stripes are extras on top). */
const MAIN: Record<Kind, Part[]> = { copies: ['count', 'shape'], order: ['order'], nest: ['nest'], set: ['set'], quad: ['quad'] }
/** A figure and the rules (by id) of one puzzle; `combo`: their levels, e.g. "easy + hard". */
export interface Recipe { kind: Kind; ids: string[]; combo: string }

const comboOf = (ids: string[]) => ids.map((i) => LEVELS[i]).sort((a, b) => LEVEL_RANK[a] - LEVEL_RANK[b]).join(' + ')
/**
 * Every recipe a level can have: a figure and rules on different parts whose levels match one of the level's
 * combinations, at least one on the figure's main part. A single change (levels 1–2, 4 options) can't be a fill
 * (only 3 colours).
 */
export function recipes(level: number): Recipe[] {
  const out: Recipe[] = []
  const ids = Object.keys(LEVELS)
  for (const kind of KINDS) {
    const pool = ids.filter((i) => [...KIND_PARTS[kind], 'dots', 'stripe'].includes(partOf(i)))
    for (const need of LEVEL_PLAN[level - 1]) {
      const want = [...need].sort().join()
      const pickN = (from: number, left: number, acc: string[]) => {
        if (left === 0) {
          if (acc.map((i) => LEVELS[i]).sort().join() !== want) return
          if (new Set(acc.map(partOf)).size < acc.length || !acc.some((i) => MAIN[kind].includes(partOf(i)))) return
          if (acc.length === 1 && ['fill', 'ofill', 'ifill'].includes(partOf(acc[0]))) return
          out.push({ kind, ids: [...acc], combo: comboOf(acc) })
          return
        }
        for (let k = from; k < pool.length; k++) pickN(k + 1, left - 1, [...acc, pool[k]])
      }
      pickN(0, need.length, [])
    }
  }
  return out
}

/**
 * How the game picks a recipe: the level's combination evenly, then a figure evenly among those that can make it,
 * then one of its recipes, weighted so that each rule comes up about equally, the figure's own rule carries the
 * hardest change (× 3) and dots fill in only where nothing else fits (× 0.25). Figures with more ways to make a hard
 * combination come up more on the harder levels.
 */
const recipeCache = new Map<number, { combos: Map<string, Map<Kind, { r: Recipe; w: number }[]>> }>()
function recipeTable(level: number) {
  let t = recipeCache.get(level)
  if (t) return t
  const combos = new Map<string, Map<Kind, { r: Recipe; w: number }[]>>()
  for (const r of recipes(level)) {
    if (!combos.has(r.combo)) combos.set(r.combo, new Map())
    const byKind = combos.get(r.combo)!
    if (!byKind.has(r.kind)) byKind.set(r.kind, [])
    byKind.get(r.kind)!.push({ r, w: 1 })
  }
  for (const byKind of combos.values()) for (const list of byKind.values()) {
    const use = new Map<string, number>()
    for (const { r } of list) for (const i of r.ids) use.set(i, (use.get(i) ?? 0) + 1)
    for (const e of list) {
      const top = Math.max(...e.r.ids.map((i) => LEVEL_RANK[LEVELS[i]]))
      e.w = e.r.ids.length / e.r.ids.reduce((sum, i) => sum + use.get(i)!, 0)
      if (e.r.ids.some((i) => partOf(i) === 'dots')) e.w *= 0.25
      if (e.r.ids.some((i) => LEVEL_RANK[LEVELS[i]] === top && MAIN[e.r.kind].includes(partOf(i)))) e.w *= 3
    }
  }
  t = { combos }
  recipeCache.set(level, t)
  return t
}
export function pickRecipe(level: number, rand: Rand): Recipe {
  const { combos } = recipeTable(level)
  const byKind = pick([...combos.values()], rand)
  const list = pick([...byKind.values()], rand)
  let x = rand() * list.reduce((sum, e) => sum + e.w, 0)
  for (const e of list) { x -= e.w; if (x <= 0) return e.r }
  return list[list.length - 1].r
}

/**
 * A puzzle for `level` (1–5) of the game. With `keep` (the recipe of a puzzle just answered wrong), the same figure
 * and rules with new values, so a quick wrong guess can't swap a hard puzzle for an easier one. A recipe that keeps
 * failing its checks is drawn again.
 */
export function makeLevelPuzzle(level: number, rand: Rand = Math.random, keep?: Recipe): LabPuzzle {
  let recipe = keep ?? pickRecipe(level, rand)
  for (let tries = 1; ; tries++) {
    const rules = recipe.ids.map((id) => ruleById(id, GAME_OPTIONS, rand))
    if (rules.every(Boolean)) {
      const p = build(recipe.kind, rules as LabRule[], rand, level <= 2 ? 4 : 8, true)
      if (p) return { ...p, level, recipe }
    }
    if (tries % 60 === 0) recipe = pickRecipe(level, rand)
  }
}

// ---- only one answer --------------------------------------------------------------------------------------------------

const ORDER_WINDOW = [(a: Val, b: Val) => [(b as number[])[1], (b as number[])[2], (a as number[])[0]], (a: Val, b: Val) => [(a as number[])[2], (b as number[])[0], (b as number[])[1]]]
const NUMERIC: Part[] = ['count', 'fill', 'ofill', 'ifill', 'stripe']

/** True when a rule's 9 values, read as whole values, follow "the same" or "each once" per line, or the last line
 * copies an earlier one (either way). */
function readsPlain(grid: Val[]) {
  const m = new Map<string, Val>()
  lineReadings(grid, m)
  return m.has(key(grid[8]))
}

/** The values a single value-part can take by "the same in each line" or "each once in each line", both ways. */
function lineReadings(xs: Val[], out: Map<string, Val>) {
  const add = (v: Val) => out.set(key(v), v)
  for (const g of [xs, transpose(xs)]) {
    const L = [g.slice(0, 3), g.slice(3, 6), g.slice(6, 8)]
    if ([L[0], L[1]].every((l) => eq(l[0], l[1]) && eq(l[1], l[2])) && eq(L[2][0], L[2][1])) add(L[2][0])
    const set0 = new Set(L[0].map(key))
    if (set0.size === 3 && new Set(L[1].map(key)).size === 3 && L[1].every((v) => set0.has(key(v))) && !eq(L[2][0], L[2][1]) && L[2].every((v) => set0.has(key(v))))
      add(L[0].find((v) => !L[2].some((w) => eq(v, w)))!)
    // The last line starts like an earlier one, so it may copy it.
    for (const l of [L[0], L[1]]) if (eq(l[0], L[2][0]) && eq(l[1], L[2][1])) add(l[2])
  }
}

/**
 * Every value the missing cell's `part` can have by some rule a player may see in the 8 cells: the same or each once
 * per line, every move, step and way of combining two cells the lab knows (also ones not used for this part), each
 * part of a shape-in-shape or 2 × 2 on its own, row + column patterns; along the rows and down the columns.
 */
export function predictions(part: Part, cells: LabCell[]): Map<string, Val> {
  const xs = cells.map((c) => c[part]!)
  const out = new Map<string, Val>()
  const add = (v: Val | undefined) => { if (v !== undefined && !(typeof v === 'number' && Number.isNaN(v))) out.set(key(v), v) }
  const t = PARTS[part]
  lineReadings(xs, out)
  const cyc = part === 'stripe' ? 4 : 0
  const wrap = (v: number) => (cyc ? ((v % cyc) + cyc) % cyc : v)
  for (const g of [xs, transpose(xs)]) {
    const L = [g.slice(0, 3), g.slice(3, 6)], [a, b] = [g[6], g[7]]
    const fits = (f: (l: Val[]) => boolean) => L.every(f)
    for (const f of t.moves ?? []) for (const h of t.moves ?? [])
      if (fits((l) => eq(f(l[0]), l[1]) && eq(h(l[1]), l[2])) && eq(f(a), b)) add(h(b))
    for (const op of [...(t.ops ?? []), ...(part === 'order' ? ORDER_WINDOW : [])])
      if (fits((l) => eq(op(l[0], l[1]), l[2]))) add(op(a, b))
    if (NUMERIC.includes(part)) {
      const d = (x: Val, y: Val) => wrap((y as number) - (x as number))
      const k = d(L[0][0], L[0][1])
      if (fits((l) => d(l[0], l[1]) === k && d(l[1], l[2]) === k) && d(a, b) === k) add(wrap((b as number) + k))
      if (part === 'count') {
        const q = (L[0][1] as number) / (L[0][0] as number)
        if (fits((l) => (l[1] as number) / (l[0] as number) === q && (l[2] as number) / (l[1] as number) === q) && (b as number) / (a as number) === q) add((b as number) * q)
      }
    }
    if (part === 'dots') for (let k = 1; k < 8; k++)
      if (fits((l) => l[1] === rot8(l[0] as number, k) && l[2] === rot8(l[1] as number, k)) && b === rot8(a as number, k)) add(rot8(b as number, k))
    if (part === 'nest') {
      const o = (v: Val) => (v as number[])[0], i = (v: Val) => (v as number[])[1]
      // A chain: each inner shape is the next cell's outer (or each outer the next one's inner).
      if (fits((l) => o(l[1]) === i(l[0]) && o(l[2]) === i(l[1]) && o(l[0]) === i(l[2])) && o(b) === i(a)) add([i(b), o(a)])
      if (fits((l) => i(l[1]) === o(l[0]) && i(l[2]) === o(l[1]) && i(l[0]) === o(l[2])) && i(b) === o(a)) add([i(a), o(b)])
    }
  }
  // Each part of a shape in shape or a 2 × 2 on its own (the same / each once per line, both ways).
  if (part === 'nest' || part === 'quad') {
    const n = (xs[0] as number[]).length
    const per = Array.from({ length: n }, (_, j) => { const m = new Map<string, Val>(); lineReadings(xs.map((v) => (v as number[])[j]), m); return [...m.values()] as number[] })
    if (per.every((v) => v.length)) {
      let combos: number[][] = [[]]
      for (const vals of per) combos = combos.flatMap((c) => vals.map((v) => [...c, v]))
      combos.forEach(add)
    }
  }
  // Row and column patterns: every cell is its row's part plus its column's (dots), or row × column (numbers).
  if (part === 'dots') {
    const R = [0, 1, 2].map((r) => (xs[r * 3] as number) & (xs[r * 3 + 1] as number))
    const C = [0, 1, 2].map((c) => (xs[c] as number) & (xs[3 + c] as number))
    if (xs.slice(0, 8).every((v, k) => v === (R[Math.floor(k / 3)] | C[k % 3]))) add(R[2] | C[2])
  }
  if (part === 'count') {
    const x = (r: number, c: number) => xs[r * 3 + c] as number
    const ok = [0, 1, 2].every((r) => [0, 1, 2].every((c) => (r === 2 && c === 2) || x(r, c) * x(0, 0) === x(r, 0) * x(0, c)))
    if (ok && x(0, 0)) add((x(2, 0) * x(0, 2)) / x(0, 0))
  }
  return out
}

/** Parts a player may also read as a number: how many shapes in a set, how many dots. */
const COUNTED: Partial<Record<Part, (v: Val) => number>> = { set: (v) => (v as number[]).length, dots: (v) => bitCount(v as number) }

/** True when every part of the figure has exactly one answer, whatever rule a player sees in it. */
export function isUnique(cells: LabCell[]) {
  return (Object.keys(cells[0]) as Part[]).every((part) => {
    if (cells.every((c) => eq(c[part], cells[0][part]))) return true
    const p = predictions(part, cells)
    if (p.size !== 1 || !p.has(key(cells[8][part]))) return false
    // Read as a number (e.g. "1 shape in each cell of the last row"), it must not point elsewhere either.
    const n = COUNTED[part]
    if (!n) return true
    const counts = cells.map((c) => ({ count: n(c[part]!) }))
    return [...predictions('count', counts).values()].every((v) => v === counts[8].count)
  })
}
