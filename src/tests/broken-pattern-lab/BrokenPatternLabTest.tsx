import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../../components/Button'
import { GameInfo, InfoValue } from '../../components/game/GameInfo'
import { FullLayout } from '../../components/game/layouts'
import { feedbackRing, useAnswerFlash, useLater } from '../../lib/game'
import { useActionKey } from '../../lib/hooks'
import { fmtMs } from '../../lib/resultFormat'
import { TileView } from '../broken-pattern/TileView'
import { LEVELS, makePatternFor, quadrantPicker, valueAt, type Pattern, type Rule, type RuleDir, type Spec } from '../broken-pattern/scoring'
import type { TestComponentProps } from '../types'

/**
 * Broken Pattern Lab: Broken Pattern without a clock, to look at its boards. Pick a level (or build one); after a right
 * click the board stays, with the broken tile in green and the rules written out, until Next.
 */

const STORE = 'skill-lab:broken-pattern-lab'
interface Setup { level: number | 'custom'; custom: Spec; edges?: boolean }
const DEFAULT_CUSTOM: Spec = { size: 6, rules: [{ attr: 'rot', p: 4, dir: '1d' }, { attr: 'kind', p: 2, dir: 'other1d' }] }
const load = (): Setup => {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (d && (typeof d.level === 'number' || d.level === 'custom') && d.custom?.rules) return d
  } catch { /* storage off: defaults */ }
  return { level: 1, custom: DEFAULT_CUSTOM }
}
const save = (s: Setup) => { try { localStorage.setItem(STORE, JSON.stringify(s)) } catch { /* storage off */ } }

const DIR_NAMES: Record<RuleDir, string> = { row: 'Rows', col: 'Columns', '1d': 'Rows or columns', other1d: 'The other line', diag: 'Diagonals', knight: 'Knight steps' }
const ATTR_NAMES = { rot: 'Turn', kind: 'Kind' }
const KIND_NAMES = ['diagonal half', 'quarter circle', 'half']

/** A rule in words, as it came out on this board. */
function describe(r: Rule) {
  const p = r.vals.length
  const where = r.a === 0 ? 'along the rows' : r.b === 0 ? 'down the columns' : r.a === 1 && (r.b === 1 || r.b === p - 1) ? 'along the diagonals' : 'in knight steps (1 across, 2 down or 2 across, 1 down)'
  const what = r.attr === 'rot'
    ? (p === 4 ? `all 4 turns in order (${r.vals[1] === 1 ? 'clockwise' : 'anticlockwise'})` : '2 turns taking turns')
    : `${p} kinds taking turns: ${r.vals.map((v) => KIND_NAMES[v]).join(', ')}`
  return `${ATTR_NAMES[r.attr]}: ${what}, ${where} (step a = ${r.a}, b = ${r.b}, p = ${p})`
}
/** Which feature the broken tile breaks. */
function brokenFeature(p: Pattern) {
  const r = Math.floor(p.broken / p.size), c = p.broken % p.size
  return p.rules.filter((rule) => p.tiles[p.broken][rule.attr] !== valueAt(rule, r, c)).map((rule) => ATTR_NAMES[rule.attr]).join(' + ')
}

function Chip({ on, onPress, children }: { on: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); onPress() }}
      className={`rounded-md border px-1.5 py-0.5 text-[11px] ${on ? 'border-violet-400/70 bg-violet-500/20 text-zinc-100' : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'}`}
    >
      {children}
    </button>
  )
}

export default function BrokenPatternLabTest({ onFinish }: TestComponentProps) {
  const [setup, setSetup] = useState(load)
  useEffect(() => save(setup), [setup])
  const specOf = (s: Setup): Spec => ({ ...(s.level === 'custom' ? s.custom : LEVELS[s.level - 1]), edges: s.edges !== false })
  const [nextQuadrant] = useState(() => quadrantPicker())
  const make = (s: Setup, prev?: Pattern) => makePatternFor(specOf(s), s.level === 'custom' ? 0 : s.level, nextQuadrant(), prev)
  const [pattern, setPattern] = useState<Pattern | undefined>(() => make(setup))
  const [shownAt, setShownAt] = useState(() => performance.now())
  const [found, setFound] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [wrongAt, setWrongAt] = useState<number | null>(null)
  const [stats, setStats] = useState({ found: 0, wrong: 0 })
  const [flash, signal] = useAnswerFlash()
  const { later } = useLater()
  const done = found !== null || revealed

  const next = () => {
    setFound(null)
    setRevealed(false)
    setWrongAt(null)
    setPattern(make(setup, pattern))
    setShownAt(performance.now())
  }
  useActionKey(next, done)
  const change = (f: (s: Setup) => Setup) => setSetup((s) => f(s))

  const click = (i: number) => {
    if (!pattern || done) return
    if (i !== pattern.broken) {
      setStats((s) => ({ ...s, wrong: s.wrong + 1 }))
      setWrongAt(i)
      signal(false)
      later(350, () => setWrongAt((w) => (w === i ? null : w)))
      return
    }
    setFound(performance.now() - shownAt)
    setStats((s) => ({ ...s, found: s.found + 1 }))
    signal(true)
  }

  const c = setup.custom
  const setCustom = (f: (s: Spec) => Spec) => change((s) => ({ ...s, level: 'custom', custom: f(s.custom) }))
  const rot = c.rules.find((r) => r.attr === 'rot')!
  const kind = c.rules.find((r) => r.attr === 'kind')
  const setRule = (attr: 'rot' | 'kind', v: { p: number; dir: RuleDir } | null) =>
    setCustom((s) => ({ ...s, rules: [...s.rules.filter((r) => r.attr !== attr), ...(v ? [{ attr, ...v }] : [])].sort((a) => (a.attr === 'rot' ? -1 : 1)) }))
  const n = pattern?.size ?? 4

  return (
    <>
      <GameInfo
        left={<InfoValue label="Level" value={setup.level === 'custom' ? 'custom' : setup.level} />}
        middle={found !== null ? `Found in ${fmtMs(found)}` : revealed ? 'Shown, not counted' : 'Click the tile that breaks the pattern'}
        right={<InfoValue label="Found" value={`${stats.found} · ${stats.wrong} wrong`} />}
      />
      <FullLayout className="grid grid-cols-[minmax(0,1fr)_17rem] items-center gap-4 border border-zinc-800 bg-zinc-900/85 p-3">
        <div className={`mx-auto aspect-square h-full max-h-full max-w-full rounded-2xl bg-zinc-950/70 p-3 ${feedbackRing(flash)}`}>
          {pattern ? (
            <div className="grid size-full gap-1.5" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
              {pattern.tiles.map((t, i) => (
                <button
                  key={`${pattern.tiles.length}-${i}`}
                  type="button"
                  aria-label={`Tile ${i + 1}`}
                  onPointerDown={(e) => e.button === 0 && click(i)}
                  className={`cursor-pointer overflow-hidden rounded-[3px] bg-zinc-700/70 outline-2 -outline-offset-2 ${
                    i === wrongAt ? 'outline-rose-400' : done && i === pattern.broken ? 'outline-emerald-400' : 'outline-transparent'
                  }`}
                >
                  <TileView tile={t} />
                </button>
              ))}
            </div>
          ) : (
            <p className="grid size-full place-items-center p-6 text-center text-sm text-rose-300">No valid board for this setup (every try had a second tile that could be the break). Change it and press Skip.</p>
          )}
        </div>

        <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto text-xs text-zinc-400">
          <p className="text-zinc-500">Changes apply from the next pattern.</p>
          <div>
            <p className="mb-1 text-zinc-400">Level</p>
            <div className="flex flex-wrap gap-1">
              {LEVELS.map((_, k) => <Chip key={k} on={setup.level === k + 1} onPress={() => change((s) => ({ ...s, level: k + 1 }))}>{k + 1}</Chip>)}
              <Chip on={setup.level === 'custom'} onPress={() => change((s) => ({ ...s, level: 'custom' }))}>Custom</Chip>
            </div>
          </div>
          <div>
            <p className="mb-1 text-zinc-400">Where the break can be</p>
            <div className="flex flex-wrap gap-1">
              <Chip on={setup.edges !== false} onPress={() => change((s) => ({ ...s, edges: true }))}>Edges allowed (as the game)</Chip>
              <Chip on={setup.edges === false} onPress={() => change((s) => ({ ...s, edges: false }))}>Inside only</Chip>
            </div>
          </div>
          {setup.level === 'custom' && (
            <div className="space-y-1.5 rounded-lg border border-zinc-800 p-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-12">Size</span>
                {[4, 5, 6, 7, 8].map((k) => <Chip key={k} on={c.size === k} onPress={() => setCustom((s) => ({ ...s, size: k }))}>{k}</Chip>)}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-12">Turn</span>
                {[2, 4].map((p) => <Chip key={p} on={rot.p === p} onPress={() => setRule('rot', { ...rot, p })}>{p}</Chip>)}
              </div>
              <div className="flex flex-wrap gap-1 pl-12">
                {(['row', 'col', '1d', 'diag', 'knight'] as RuleDir[]).map((d) => <Chip key={d} on={rot.dir === d} onPress={() => setRule('rot', { ...rot, dir: d })}>{DIR_NAMES[d]}</Chip>)}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-12">Kind</span>
                <Chip on={!kind} onPress={() => setRule('kind', null)}>Same</Chip>
                {[2, 3].map((p) => <Chip key={p} on={kind?.p === p} onPress={() => setRule('kind', { dir: kind?.dir ?? 'other1d', p })}>{p}</Chip>)}
              </div>
              {kind && (
                <div className="flex flex-wrap gap-1 pl-12">
                  {(['row', 'col', '1d', 'other1d', 'diag', 'knight'] as RuleDir[]).map((d) => <Chip key={d} on={kind.dir === d} onPress={() => setRule('kind', { ...kind, dir: d })}>{DIR_NAMES[d]}</Chip>)}
                </div>
              )}
              <p className="text-[11px] text-zinc-600">"Rows or columns" picks one per board; "The other line" is the one the turn doesn't use.</p>
            </div>
          )}

          {pattern && done && (
            <div className="space-y-1 rounded-lg border border-zinc-800 p-2">
              <p className="text-zinc-300">The rules</p>
              {pattern.rules.map((r) => <p key={r.attr}>{describe(r)}</p>)}
              {!pattern.rules.some((r) => r.attr === 'kind') && <p className="text-zinc-600">Kind: the same everywhere.</p>}
              <p className="text-zinc-300">The break: {brokenFeature(pattern)} (row {Math.floor(pattern.broken / n) + 1}, column {(pattern.broken % n) + 1})</p>
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-2">
            {done ? (
              <Button size="sm" onClick={next}>Next</Button>
            ) : (
              <>
                <Chip on={false} onPress={next}>Skip</Chip>
                <Chip on={false} onPress={() => pattern && setRevealed(true)}>Show break</Chip>
              </>
            )}
            <span className="ml-auto" />
            <Chip on={false} onPress={() => onFinish({ score: stats.found, ...(stats.found + stats.wrong === 0 && { failed: 'No clicks — try a few boards!' }) })}>Finish</Chip>
          </div>
        </div>
      </FullLayout>
    </>
  )
}
