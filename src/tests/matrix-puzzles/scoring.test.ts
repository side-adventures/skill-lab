import { describe, expect, it } from 'vitest'
import { LEVEL_PLAN, LEVELS, isUnique, key, makeLevelPuzzle, pickRecipe, recipes } from './puzzles'
import { MIN_PENALTY_MS, PENALTY_MS, levelOf, penaltyMs } from './scoring'

describe('matrix puzzles: levels', () => {
  it('level by solved puzzles: 1, 2, 3–4, 5–6, then 7 on', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 20].map(levelOf)).toEqual([1, 2, 3, 3, 4, 4, 5, 5, 5])
  })

  for (let level = 1; level <= 5; level++) {
    it(`level ${level}: the planned rule levels, one answer under every rule, distinct options`, () => {
      const plans = LEVEL_PLAN[level - 1].map((c) => [...c].sort().join())
      const n = level <= 2 ? 4 : 8
      for (let k = 0; k < 250; k++) {
        const p = makeLevelPuzzle(level)
        expect(p.level).toBe(level)
        expect(plans).toContain(p.rules.map((r) => LEVELS[r.id]).sort().join())
        expect(isUnique(p.cells)).toBe(true)
        expect(p.options).toHaveLength(n)
        expect(new Set(p.options.map(key)).size).toBe(n)
        expect(key(p.options[p.answer])).toBe(key(p.cells[8]))
        // No wrong option completes the grid under any rule.
        for (const [i, o] of p.options.entries()) if (i !== p.answer) expect(isUnique([...p.cells.slice(0, 8), o])).toBe(false)
      }
    })
  }

  it('level 1 is plain copies; the figure’s own part always changes', () => {
    for (let k = 0; k < 300; k++) expect(makeLevelPuzzle(1).kind).toBe('copies')
    const main: Record<string, string[]> = { copies: ['count', 'shape'], order: ['order'], nest: ['nest'], set: ['set'], quad: ['quad'] }
    for (let level = 1; level <= 5; level++) for (const r of recipes(level)) expect(r.ids.some((i) => main[r.kind].includes(i.split(':')[0]))).toBe(true)
  })

  it('every rule comes up, every recipe can be built', () => {
    const used = new Set<string>()
    for (let level = 1; level <= 5; level++) {
      for (const r of recipes(level)) {
        const p = makeLevelPuzzle(level, Math.random, r)
        // A recipe is swapped only after 60 failed tries; none should need it.
        expect(p.recipe).toEqual(r)
        r.ids.forEach((i) => used.add(i))
      }
    }
    expect([...used].sort()).toEqual(Object.keys(LEVELS).sort())
  })

  it('level 5 options: 2 × 2 × 2 for easy + medium + medium; hard × 4 with the easy rules mixed for easy + easy + hard', () => {
    let eeh = 0, emm = 0
    for (let k = 0; k < 600; k++) {
      const p = makeLevelPuzzle(5)
      if (p.rules.length !== 3) continue
      const counts = (pt: string) => [...p.options.reduce((m, o) => m.set(key(o[pt as 'set']), (m.get(key(o[pt as 'set'])) ?? 0) + 1), new Map<string, number>()).values()].sort().join()
      const byLevel = (l: string) => p.rules.filter((r) => LEVELS[r.id] === l)
      if (byLevel('hard').length === 1) {
        eeh++
        expect(counts(byLevel('hard')[0].part)).toBe('2,2,2,2')
        for (const r of byLevel('easy')) expect(counts(r.part)).toBe('4,4')
        // The easy rules alone leave 2 options; the hard rule alone leaves 2 that differ in one easy rule.
        const ans = p.options[p.answer]
        expect(p.options.filter((o) => byLevel('easy').every((r) => key(o[r.part]) === key(ans[r.part]))).length).toBe(2)
        const sameHard = p.options.filter((o) => key(o[byLevel('hard')[0].part]) === key(ans[byLevel('hard')[0].part]))
        expect(sameHard.length).toBe(2)
      } else {
        emm++
        for (const r of p.rules) expect(counts(r.part)).toBe('4,4')
      }
    }
    expect(eeh).toBeGreaterThan(30)
    expect(emm).toBeGreaterThan(30)
  })

  it('a quick miss replays the same rules with new values', () => {
    const r = pickRecipe(5, Math.random)
    const a = makeLevelPuzzle(5, Math.random, r), b = makeLevelPuzzle(5, Math.random, r)
    expect(a.rules.map((x) => x.id)).toEqual(r.ids)
    expect(b.rules.map((x) => x.id)).toEqual(r.ids)
  })
})

describe('matrix puzzles: penalty', () => {
  it('a wrong answer costs 15 s (+5 s per earlier wrong answer) minus the time spent, at least 5 s', () => {
    expect(penaltyMs(0)).toBe(PENALTY_MS)
    expect(penaltyMs(6000)).toBe(9000)
    expect(penaltyMs(60000)).toBe(MIN_PENALTY_MS)
    expect(penaltyMs(4000, 2)).toBe(21000)
    expect(penaltyMs(60000, 5)).toBe(MIN_PENALTY_MS)
  })
})
