import { describe, expect, it } from 'vitest'
import { LEVELS, brokenLineLength, fitsExcept, hiddenLocally, isAmbiguous, levelOf, levelSpec, makePattern, makePatternFor, quadrantPicker, quadrantCells, tilesChanged, type Attr, type Spec } from './scoring'

describe('broken pattern: generation', () => {
  for (let level = 1; level <= 7; level++) {
    it(`level ${level}: exactly one tile breaks the rule, in the asked quadrant, visible near it`, () => {
      for (let n = 0; n < 300; n++) {
        const q = n % 4
        const p = makePattern(level, q)
        const { size } = levelSpec(level)
        expect(p.tiles).toHaveLength(size * size)
        expect(quadrantCells(size, q, true)).toContain(p.broken)
        // The board follows its rules everywhere but at the broken tile, and breaks them there.
        for (const rule of p.rules) {
          const xs = p.tiles.map((t) => t[rule.attr])
          expect(fitsExcept(xs, size, p.broken)).toBe(true)
        }
        expect(p.rules.some((rule) => !fitsExcept(p.tiles.map((t) => t[rule.attr]), size, -1))).toBe(true)
        // The broken tile is an ordinary tile: its kind and turn appear elsewhere on the board too.
        const b = p.tiles[p.broken]
        expect(p.tiles.some((t, i) => i !== p.broken && t.kind === b.kind && t.rot === b.rot)).toBe(true)
        expect(isAmbiguous(p)).toBe(false)
        expect(hiddenLocally(p)).toBe(false)
        // The broken rule: where it has lines of equal tiles, the break sits on one of at least 3.
        const broke = p.rules.find((rule) => !fitsExcept(p.tiles.map((t) => t[rule.attr]), size, -1))!
        const line = brokenLineLength(p, broke)
        expect(line === 0 || line >= 3).toBe(true)
      }
    })
  }

  it('breaks land on the edge and in the corners too', () => {
    for (let level = 1; level <= 6; level++) {
      let edge = 0, corner = 0
      for (let n = 0; n < 300; n++) {
        const p = makePattern(level, n % 4)
        const r = Math.floor(p.broken / p.size), c = p.broken % p.size
        const er = r === 0 || r === p.size - 1, ec = c === 0 || c === p.size - 1
        if (er || ec) edge++
        if (er && ec) corner++
      }
      expect(edge).toBeGreaterThan(60)
      expect(corner).toBeGreaterThan(0)
    }
  })

  it('a break that still fits the tiles around it, or sits alone at the end of a short line, is caught', () => {
    // 5 × 5, turns cycle along the diagonals (value = r + c): the anti-diagonals hold equal tiles.
    const size = 5
    const rule = { attr: 'rot' as Attr, vals: [0, 1, 2, 3], a: 1, b: 1, off: 0 }
    const tiles = Array.from({ length: size * size }, (_, i) => ({ kind: 0, rot: (Math.floor(i / size) + (i % size)) % 4 }))
    // The bottom-right corner sits alone on its anti-diagonal; the top-right one on a line of 5.
    expect(brokenLineLength({ level: 0, size, rules: [rule], tiles, broken: 24 }, rule)).toBe(1)
    expect(brokenLineLength({ level: 0, size, rules: [rule], tiles, broken: 4 }, rule)).toBe(5)
    // Knight steps have no line of equal neighbours.
    expect(brokenLineLength({ level: 0, size, rules: [rule], tiles, broken: 12 }, { ...rule, a: 1, b: 2 })).toBe(0)
    // Unbroken: everything fits. Broken in the middle: the area around it no longer fits any rule.
    expect(hiddenLocally({ level: 0, size, rules: [rule], tiles, broken: 12 })).toBe(true)
    const broken = tiles.map((t, i) => (i === 12 ? { ...t, rot: (t.rot + 2) % 4 } : t))
    expect(hiddenLocally({ level: 0, size, rules: [rule], tiles: broken, broken: 12 })).toBe(false)
  })

  it('a new board never looks like the previous one (at least half the tiles differ)', () => {
    for (let level = 1; level <= 6; level++) {
      let prev = makePattern(level, 0)
      for (let n = 0; n < 200; n++) {
        const p = makePattern(level, n % 4, prev)
        expect(tilesChanged(p, prev) * 2).toBeGreaterThanOrEqual(p.tiles.length)
        prev = p
      }
    }
  })

  it('inside only (the lab): interior cells, 4 quadrants of equal size', () => {
    for (const size of [4, 5, 6]) {
      const all = [0, 1, 2, 3].map((q) => quadrantCells(size, q))
      expect(new Set(all.map((x) => x.length)).size).toBe(1)
      for (const i of all.flat()) {
        const r = Math.floor(i / size), c = i % size
        expect(r > 0 && c > 0 && r < size - 1 && c < size - 1).toBe(true)
      }
    }
  })

  it('quadrants: never the same twice in a row, each about equally often', () => {
    const next = quadrantPicker()
    const counts = [0, 0, 0, 0]
    let last = -1
    for (let k = 0; k < 4000; k++) {
      const q = next()
      expect(q).not.toBe(last)
      counts[q]++
      last = q
    }
    for (const c of counts) expect(c).toBeGreaterThan(900)
  })

  it('levels go up every 3 correct answers', () => {
    expect([0, 2, 3, 6, 50].map(levelOf)).toEqual([1, 1, 2, 3, 17])
  })
})

describe('broken pattern: any spec (the lab)', () => {
  it('every level and a few custom specs give a valid board, or none within the tries (never hangs)', () => {
    const specs: Spec[] = [
      ...LEVELS,
      { size: 8, rules: [{ attr: 'rot', p: 4, dir: 'knight' }, { attr: 'kind', p: 3, dir: 'diag' }] },
      { size: 4, rules: [{ attr: 'rot', p: 4, dir: 'row' }, { attr: 'kind', p: 3, dir: 'row' }] },
      { size: 7, rules: [{ attr: 'rot', p: 2, dir: 'col' }] },
    ]
    for (const spec of specs) for (let q = 0; q < 4; q++) {
      const p = makePatternFor(spec, 0, q, undefined, Math.random, 500)
      if (!p) continue
      expect(p.tiles).toHaveLength(spec.size * spec.size)
      expect(isAmbiguous(p)).toBe(false)
    }
    for (const spec of LEVELS) expect(makePatternFor(spec, 1, 0)).toBeDefined()
  })
})

describe('broken pattern: edges allowed (the lab)', () => {
  it('the 4 quadrants cover every cell once, about equally', () => {
    for (const size of [4, 5, 6, 7, 8]) {
      const all = [0, 1, 2, 3].map((q) => quadrantCells(size, q, true))
      expect(all.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: size * size }, (_, i) => i))
      const lens = all.map((x) => x.length)
      expect(Math.max(...lens) - Math.min(...lens)).toBeLessThanOrEqual(1)
    }
  })
  it('breaks land on the edge too', () => {
    let edge = 0
    for (let n = 0; n < 200; n++) {
      const p = makePatternFor({ ...LEVELS[n % 6], edges: true }, 1, n % 4)!
      const r = Math.floor(p.broken / p.size), c = p.broken % p.size
      if (r === 0 || c === 0 || r === p.size - 1 || c === p.size - 1) edge++
      expect(isAmbiguous(p)).toBe(false)
    }
    expect(edge).toBeGreaterThan(50)
  })
})
