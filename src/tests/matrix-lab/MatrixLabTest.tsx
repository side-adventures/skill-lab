import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GameInfo, InfoValue } from '../../components/game/GameInfo'
import { FullLayout } from '../../components/game/layouts'
import { feedbackRing, useAnswerFlash } from '../../lib/game'
import { useActionKey } from '../../lib/hooks'
import type { TestComponentProps } from '../types'
import {
  DEFAULT_OPTIONS, KINDS, KIND_NAMES, LEVELS, LEVEL_RANK, makeLabPuzzle, type Level, type Part, type LabOptions, type NumberRule,
} from '../matrix-puzzles/puzzles'
import { CellView } from '../matrix-puzzles/CellView'

// ---- settings and log (kept in this browser) -------------------------------------------------------------------------

/** One answer. Older rows have only ids, kind, ms and right. */
export interface LogRow {
  ids: string[]
  kind: string
  ms: number
  right: boolean
  /** When it was answered (ISO). */
  at?: string
  mode?: string
  level?: number
  /** The rule levels, sorted, e.g. "easy+medium+medium". */
  combo?: string
  /** Each rule's direction, in the order of `ids`. */
  dirs?: string[]
  /** The part the options split on. */
  focus?: string
  /** The parts the wrong pick got wrong (its value differed from the answer). */
  missed?: string[]
  /** Which lab and setup the answer came from, e.g. "data-1" (the Matrix Data Lab, first setup). */
  lab?: string
}
const comboOf = (levels: string[]) => [...levels].sort((a, b) => LEVEL_RANK[a as Level] - LEVEL_RANK[b as Level]).join(' + ')
/** Settings and log, kept in this browser under `store`. With a `fixed` setup the stored settings are ignored. */
function load(store: string, fixed?: LabOptions): { opts: LabOptions; log: LogRow[] } {
  try {
    const d = JSON.parse(localStorage.getItem(store) ?? 'null')
    if (Array.isArray(d?.log)) return { opts: fixed ?? { ...DEFAULT_OPTIONS, ...d.opts }, log: d.log }
  } catch { /* fall through */ }
  return { opts: fixed ?? DEFAULT_OPTIONS, log: [] }
}
function save(store: string, opts: LabOptions, log: LogRow[]) {
  try { localStorage.setItem(store, JSON.stringify({ opts, log: log.slice(-3000) })) } catch { /* not saved */ }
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
const NUMBER_NAMES: Record<NumberRule, string> = { double: 'Doubling', grid: 'Row × column', plus: 'A + B', step: '±1' }
const DOTS = ['off', 'easy', 'hard', 'mixed'] as const

const LEVEL_CLASS: Record<Level, string> = { easy: 'text-emerald-300', medium: 'text-amber-300', hard: 'text-rose-300' }
const LevelTag = ({ level }: { level?: Level }) => (level ? <span className={`ml-1 text-[10px] uppercase tracking-wide ${LEVEL_CLASS[level]}`}>{level}</span> : null)

function median(xs: number[]) { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }

type Group = 'rule' | 'combo' | 'level' | 'figure'
const GROUPS: [Group, string][] = [['rule', 'Rule'], ['combo', 'Combination'], ['level', 'Level'], ['figure', 'Figure + combination']]
const keysOf = (r: LogRow, g: Group): string[] =>
  g === 'rule' ? [`figure:${r.kind}`, ...r.ids]
  : g === 'level' ? [r.level ? `level ${r.level}` : 'no level']
  : g === 'combo' ? [r.combo ?? '(old row)']
  : [`${r.kind} · ${r.combo ?? '?'}`]

/** Saves the log as a JSON file, for a closer look later. */
function download(log: LogRow[], name: string) {
  const blob = new Blob([JSON.stringify({ lab: name, exportedAt: new Date().toISOString(), log }, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** `levels`: show the Level view and the level filter (not in the Data Lab, whose puzzles have no level). */
function LogTable({ log, onClear, name, levels = true }: { log: LogRow[]; onClear: () => void; name: string; levels?: boolean }) {
  // Clearing asks once more: the log can't be brought back (download it first to keep it).
  const [confirm, setConfirm] = useState(false)
  const [group, setGroup] = useState<Group>('combo')
  const [onlyLevel, setOnlyLevel] = useState<number | null>(null)
  const rowsIn = onlyLevel ? log.filter((r) => r.level === onlyLevel) : log
  const by = new Map<string, LogRow[]>()
  for (const r of rowsIn) for (const k of keysOf(r, group)) by.set(k, [...(by.get(k) ?? []), r])
  const rows = [...by].sort(([a], [b]) => a.localeCompare(b))
  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 text-xs">
      <div className="flex flex-wrap gap-1">{GROUPS.filter(([g]) => levels || g !== 'level').map(([g, t]) => <Chip key={g} on={group === g} onPress={() => setGroup(g)}>{t}</Chip>)}</div>
      {levels && (
        <div className="flex flex-wrap gap-1">
          <Chip on={onlyLevel === null} onPress={() => setOnlyLevel(null)}>All levels</Chip>
          {[1, 2, 3, 4, 5].map((l) => <Chip key={l} on={onlyLevel === l} onPress={() => setOnlyLevel(l)}>{l}</Chip>)}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full tabular-nums">
          <thead className="text-zinc-500"><tr><th className="text-left font-normal">{GROUPS.find(([g]) => g === group)![1]}</th>{group === 'rule' && <th className="font-normal">Level</th>}<th className="font-normal">Tried</th><th className="font-normal">Right</th><th className="font-normal">Median</th></tr></thead>
          <tbody>
            {rows.map(([id, rs]) => (
              <tr key={id} className="border-t border-zinc-800">
                <td className="py-0.5 text-zinc-300">{id}</td>
                {group === 'rule' && <td className="text-center"><LevelTag level={LEVELS[id]} /></td>}
                <td className="text-center">{rs.length}</td>
                <td className="text-center">{Math.round((100 * rs.filter((r) => r.right).length) / rs.length)} %</td>
                <td className="text-center">{(median(rs.map((r) => r.ms)) / 1000).toFixed(1)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="mt-4 text-zinc-500">Nothing answered yet.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Chip on={false} onPress={() => download(log, name)}>Download data ({log.length})</Chip>
        {!confirm && log.length > 0 && <Chip on={false} onPress={() => setConfirm(true)}>Clear log</Chip>}
        {confirm && (
          <>
            <span className="text-[11px] text-rose-300">Delete all {log.length} answers?</span>
            <Chip on={false} onPress={() => { onClear(); setConfirm(false) }}>Yes, clear</Chip>
            <Chip on={false} onPress={() => setConfirm(false)}>Keep</Chip>
          </>
        )}
      </div>
    </div>
  )
}

// ---- the lab ---------------------------------------------------------------------------------------------------------

export default function MatrixLabTest(props: TestComponentProps) {
  return <MatrixLab {...props} store="skill-lab:matrix-lab" name="matrix-lab" />
}

/**
 * The lab page. `fixed`: one setup, no settings panel (the Matrix Data Lab); `store`: where its log lives;
 * `tag`: written into every log row, so downloads say which lab and setup they came from.
 */
export function MatrixLab({ onFinish, fixed, store, name, tag, about, boost }: TestComponentProps & {
  fixed?: LabOptions; store: string; name: string; tag?: string; about?: ReactNode
  /** Extra weight per rule id from the log so far (the Data Lab: rules short of data come up more). */
  boost?: (log: LogRow[]) => Record<string, number>
}) {
  const [{ opts, log }, setData] = useState(() => load(store, fixed))
  const [puzzle, setPuzzle] = useState(() => makeLabPuzzle(opts, Math.random, 1, boost?.(log)))
  const [picked, setPicked] = useState<number | null>(null)
  const [showLog, setShowLog] = useState(false)
  const [session, setSession] = useState({ tried: 0, right: 0 })
  const [flash, signal] = useAnswerFlash()
  const shownAt = useRef(0)
  useEffect(() => { shownAt.current = performance.now() }, [puzzle])
  useEffect(() => save(store, opts, log), [store, opts, log])

  const setOpts = (f: (o: LabOptions) => LabOptions) => setData((d) => ({ ...d, opts: f(d.opts) }))
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])

  const answer = (i: number) => {
    if (picked !== null || performance.now() - shownAt.current < 400) return
    const right = i === puzzle.answer
    setPicked(i)
    signal(right)
    setSession((s) => ({ tried: s.tried + 1, right: s.right + +right }))
    const pick = puzzle.options[i]
    const row: LogRow = {
      ids: puzzle.rules.map((r) => r.id), kind: puzzle.kind, ms: Math.round(performance.now() - shownAt.current), right,
      at: new Date().toISOString(), mode: opts.mode, level: puzzle.level, combo: comboOf(puzzle.rules.map((r) => r.level)),
      dirs: puzzle.rules.map((r) => r.dir), focus: puzzle.focus, ...(tag && { lab: tag }),
      ...(!right && { missed: (Object.keys(pick) as Part[]).filter((pt) => JSON.stringify(pick[pt]) !== JSON.stringify(puzzle.cells[8][pt])) }),
    }
    setData((d) => ({ ...d, log: [...d.log, row] }))
  }
  // An answer taken back with "Don't count" (a guess, a distraction): out of the log and the counts.
  const [uncounted, setUncounted] = useState(false)
  const next = () => {
    setPicked(null)
    setUncounted(false)
    setPuzzle(makeLabPuzzle(opts, Math.random, session.tried + 1, boost?.(log)))
  }
  const dontCount = () => {
    if (picked === null || uncounted) return
    setUncounted(true)
    setData((d) => ({ ...d, log: d.log.slice(0, -1) }))
    setSession((s) => ({ tried: s.tried - 1, right: s.right - +(picked === puzzle.answer) }))
  }
  useActionKey(next, picked !== null && !showLog)
  const finish = () => onFinish({ score: session.right, ...(session.tried === 0 && { failed: 'No answers — try a few puzzles!' }) })

  const done = picked !== null
  return (
    <>
      <GameInfo
        left={<><InfoValue label="Tried" value={session.tried} />{puzzle.level && <InfoValue label="Level" value={puzzle.level} />}</>}
        middle={done ? (picked === puzzle.answer ? <span className="text-emerald-300">Right</span> : <span className="text-rose-300">Not this one</span>) : `${KIND_NAMES[puzzle.kind]} · which figure completes the grid?`}
        right={<InfoValue label="Right" value={session.right} />}
      />
      <FullLayout className="grid grid-cols-[minmax(0,22rem)_10.5rem_minmax(0,1fr)] items-center gap-3 border border-zinc-800 bg-zinc-900/85 p-3">
        <div className={`grid aspect-square w-full grid-cols-3 gap-1.5 rounded-xl bg-zinc-950/70 p-2 ${feedbackRing(flash)}`}>
          {puzzle.cells.map((c, i) => i < 8 || done
            ? <CellView key={i} kind={puzzle.kind} c={c} className={i === 8 ? 'border-2 border-emerald-400' : 'border-zinc-800'} />
            : <div key={i} className="grid place-items-center rounded-lg border-2 border-dashed border-zinc-700 text-3xl font-bold text-zinc-600">?</div>)}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {puzzle.options.map((c, i) => (
            <button key={i} type="button" className="play-area aspect-square cursor-pointer" onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); answer(i) }}>
              <CellView kind={puzzle.kind} c={c} className={`size-full ${done && i === puzzle.answer ? 'border-2 border-emerald-400' : done && i === picked ? 'border-2 border-rose-400' : 'border-zinc-700 hover:border-zinc-500'}`} />
            </button>
          ))}
        </div>
        <div className="flex h-full min-h-0 flex-col gap-2 self-stretch text-xs">
          {showLog ? <LogTable log={log} name={name} levels={!fixed} onClear={() => setData((d) => ({ ...d, log: [] }))} /> : done ? (
            <div className="min-h-0 flex-1 overflow-auto">
              <p className="mb-1 font-medium text-zinc-300">The rules</p>
              <ul className="list-disc space-y-1 pl-4 text-zinc-400">
                {puzzle.rules.map((r, i) => <li key={i} className={r.part === puzzle.focus ? 'text-zinc-200' : ''}>{r.text}<LevelTag level={r.level} /></li>)}
                <li className="text-zinc-600">Everything else stays the same.</li>
              </ul>
              <button type="button" onPointerDown={(e) => { e.preventDefault(); next() }} className="mt-3 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-500">Next puzzle</button>
              <p className="mt-1 text-[11px] text-zinc-600">or Enter / Space</p>
            </div>
          ) : fixed ? (
            <div className="min-h-0 flex-1 overflow-auto text-zinc-400">{about}</div>
          ) : (
            <div className="min-h-0 flex-1 space-y-2 overflow-auto">
              <p className="text-zinc-500">Changes apply from the next puzzle.</p>
              <div>
                <p className="mb-1 text-zinc-400">Figures</p>
                <div className="flex flex-wrap gap-1">{KINDS.map((k) => <Chip key={k} on={opts.kinds.includes(k)} onPress={() => setOpts((o) => ({ ...o, kinds: toggle(o.kinds, k) }))}>{KIND_NAMES[k]}</Chip>)}</div>
              </div>
              <div>
                <p className="mb-1 text-zinc-400">Number rules (copies)</p>
                <div className="flex flex-wrap gap-1">{(['double', 'grid', 'plus', 'step'] as NumberRule[]).map((k) => <Chip key={k} on={opts.numbers.includes(k)} onPress={() => setOpts((o) => ({ ...o, numbers: toggle(o.numbers, k) }))}>{NUMBER_NAMES[k]}</Chip>)}</div>
              </div>
              <div>
                <p className="mb-1 text-zinc-400">Dots</p>
                <div className="flex flex-wrap gap-1">{DOTS.map((d) => <Chip key={d} on={opts.dots === d} onPress={() => setOpts((o) => ({ ...o, dots: d }))}>{d}</Chip>)}</div>
              </div>
              <div>
                <p className="mb-1 text-zinc-400">Changes per puzzle</p>
                <div className="flex flex-wrap gap-1">
                  <Chip on={opts.mode === 'levels'} onPress={() => setOpts((o) => ({ ...o, mode: 'levels' }))}>Levels</Chip>
                  <Chip on={opts.mode === 'random2'} onPress={() => setOpts((o) => ({ ...o, mode: 'random2' }))}>2 random rules</Chip>
                  <Chip on={opts.mode === 'twoHard'} onPress={() => setOpts((o) => ({ ...o, mode: 'twoHard' }))}>2, none easy</Chip>
                  <Chip on={opts.mode === 'mixed'} onPress={() => setOpts((o) => ({ ...o, mode: 'mixed' }))}>Mixed</Chip>
                </div>
                {opts.mode === 'levels' && (
                  <>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Chip on={opts.fixedLevel === null} onPress={() => setOpts((o) => ({ ...o, fixedLevel: null }))}>Level by number</Chip>
                      {[1, 2, 3, 4, 5].map((l) => <Chip key={l} on={opts.fixedLevel === l} onPress={() => setOpts((o) => ({ ...o, fixedLevel: l }))}>{l}</Chip>)}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-600">The game's own puzzles (by number: puzzle 1, 2, 3–4, 5–6, 7+). The other switches don't apply.</p>
                  </>
                )}
                {opts.mode === 'random2' && <p className="mt-1 text-[11px] text-zinc-600">Any 2 rules at any level, at least one on the figure: the best mix for timing each rule.</p>}
                {opts.mode === 'twoHard' && <p className="mt-1 text-[11px] text-zinc-600">Figure + dots. Dots, stripes and fill switches don't apply.</p>}
              </div>
              <div className="flex flex-wrap gap-1">
                <Chip on={opts.stripes} onPress={() => setOpts((o) => ({ ...o, stripes: !o.stripes }))}>Stripes</Chip>
                <Chip on={opts.cols} onPress={() => setOpts((o) => ({ ...o, cols: !o.cols }))}>Columns too</Chip>
              </div>
            </div>
          )}
          <div className="mt-auto flex gap-1.5">
            <Chip on={showLog} onPress={() => setShowLog((s) => !s)}>{showLog ? 'Close log' : `Log (${log.length})`}</Chip>
            {!done && <Chip on={false} onPress={next}>Skip</Chip>}
            {done && !uncounted && <Chip on={false} onPress={dontCount}>Don't count</Chip>}
            {done && uncounted && <span className="self-center text-[11px] text-zinc-500">Not counted</span>}
            <span className="flex-1" />
            <Chip on={false} onPress={finish}>Finish</Chip>
          </div>
        </div>
      </FullLayout>
    </>
  )
}
