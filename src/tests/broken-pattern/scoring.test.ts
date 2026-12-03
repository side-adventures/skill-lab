import { describe, expect, it } from 'vitest'
import { LEVELS, fitsExcept, isAmbiguous, levelOf, levelSpec, makePattern, makePatternFor, quadrantBag, quadrantCells, tilesChanged, type Spec } from './scoring'

describe('broken pattern: generation', () => {
  for (let level = 1; level <= 7; level++) {
    it(`level ${level}: exactly one tile breaks the rule, inside the board, in the asked quadrant`, () => {
      for (let n = 0; n < 300; n++) {
        const q = n % 4
        const p = makePattern(level, q)
        const { size } = levelSpec(level)
        expect(p.tiles).toHaveLength(size * size)
        expect(quadrantCells(size, q)).toContain(p.broken)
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
      }
    })
  }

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

  it('quadrant cells: interior only, 4 quadrants of equal size', () => {
    for (const size of [4, 5, 6]) {
      const all = [0, 1, 2, 3].map((q) => quadrantCells(size, q))
      expect(new Set(all.map((x) => x.length)).size).toBe(1)
      for (const i of all.flat()) {
        const r = Math.floor(i / size), c = i % size
        expect(r > 0 && c > 0 && r < size - 1 && c < size - 1).toBe(true)
      }
    }
  })

  it('the quadrant bag gives each quadrant once per 4 patterns', () => {
    const next = quadrantBag()
    for (let k = 0; k < 5; k++) expect([next(), next(), next(), next()].sort().join()).toBe('0,1,2,3')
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
