import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { GameInfo, InfoValue } from '../../components/game/GameInfo'
import { SquarePanelLayout } from '../../components/game/layouts'
import { feedbackRing, useAnswerFlash, useContinue } from '../../lib/game'
import { useLatest } from '../../lib/hooks'
import { fmtMs } from '../../lib/resultFormat'
import type { TestComponentProps } from '../types'
import { CellView } from './CellView'
import { makeLevelPuzzle, type Recipe } from './puzzles'
import { DURATION_MS, PENALTY_MS, levelOf, penaltyMs } from './scoring'

/** Answers in the first moment after a new puzzle shows are ignored, so a double click can't answer it unseen. */
const INPUT_LOCK_MS = 400

type Phase = 'play' | 'reveal'

/**
 * The run's clock: counts `total` down while `running` (paused on the screen after a mistake), minus `lostMs`
 * (penalties, read on every tick). Calls onEnd once when it reaches 0.
 */
function useRunClock(total: number, running: boolean, lostMs: number, onEnd: () => void) {
  const used = useRef(0)
  const [usedNow, setUsedNow] = useState(0)
  const end = useLatest(onEnd)
  const lost = useLatest(lostMs)
  useEffect(() => {
    if (!running) return
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const u = used.current + performance.now() - start
      setUsedNow(u)
      if (total - u - lost.current <= 0) return end.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      used.current += performance.now() - start
    }
  }, [running, total, end, lost])
  return Math.max(0, total - usedNow - lostMs)
}

export default function MatrixPuzzlesTest({ onFinish }: TestComponentProps) {
  const [solved, setSolved] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [lost, setLost] = useState(0)
  const [puzzle, setPuzzle] = useState(() => makeLevelPuzzle(1))
  const [phase, setPhase] = useState<Phase>('play')
  // After a mistake: the picked option and the time it cost; the right one shows in green.
  const [picked, setPicked] = useState<{ i: number; cost: number } | null>(null)
  const [flash, signal] = useAnswerFlash()
  const shownAt = useRef(0)
  const solveTimes = useRef<number[]>([])
  const highest = useRef(1)
  // A quick miss (under 15 s) gets the same rules once more with new values, so guessing can't skip a hard puzzle.
  const retryRules = useRef<Recipe | undefined>(undefined)
  const isRetry = useRef(false)
  useEffect(() => {
    shownAt.current = performance.now()
  }, [puzzle])

  const finish = () => {
    const times = solveTimes.current
    onFinish({
      score: solved,
      ...(solved + wrong === 0 && { failed: 'No answers — try again!' }),
      details: {
        stats: [
          { label: 'Wrong answers', value: wrong ? `${wrong} (−${Math.round(lost / 1000)} s)` : '0' },
          ...(times.length ? [{ label: 'Avg time per solved puzzle', value: fmtMs(times.reduce((a, b) => a + b, 0) / times.length) }] : []),
          { label: 'Highest level', value: String(highest.current) },
        ],
      },
    })
  }

  const remaining = useRunClock(DURATION_MS, phase === 'play', lost, finish)

  const next = (s: number, keep?: Recipe) => {
    const level = levelOf(s)
    highest.current = Math.max(highest.current, level)
    isRetry.current = !!keep
    setPuzzle(makeLevelPuzzle(level, Math.random, keep))
  }

  // The mistake stays on screen until you go on (the Next button, Enter or Space); the clock waits.
  const goOn = () => {
    if (remaining <= 0) return finish()
    setPicked(null)
    setPhase('play')
    next(solved, retryRules.current)
  }
  const armed = useContinue(goOn, { enabled: phase === 'reveal', pointer: false })

  const answer = (i: number) => {
    if (phase !== 'play' || remaining <= 0) return
    const spent = performance.now() - shownAt.current
    if (spent < INPUT_LOCK_MS) return
    if (i !== puzzle.answer) {
      const cost = Math.min(penaltyMs(spent, wrong), remaining)
      retryRules.current = spent < PENALTY_MS && !isRetry.current ? puzzle.recipe : undefined
      setWrong((w) => w + 1)
      setLost((l) => l + cost)
      setPicked({ i, cost })
      setPhase('reveal')
      signal(false)
      return
    }
    solveTimes.current.push(spent)
    signal(true)
    const s = solved + 1
    setSolved(s)
    next(s)
  }
  const secs = Math.ceil(remaining / 1000)
  return (
    <>
      <GameInfo
        left={<><InfoValue value={`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`} unit="left" /><InfoValue label="Level" value={puzzle.level} /></>}
        middle={picked ? <span className="text-rose-300">Not this one · −{Math.round(picked.cost / 1000)} s</span> : 'Which figure completes the grid?'}
        right={<InfoValue label="Solved" value={solved} />}
        timer={remaining / DURATION_MS}
      />
      <SquarePanelLayout
        boardClassName={feedbackRing(flash)}
        board={
          <div className="grid size-full grid-cols-3 gap-2 p-3">
            {puzzle.cells.map((c, i) =>
              i < 8 ? (
                <CellView key={i} kind={puzzle.kind} c={c} className="border-zinc-800" />
              ) : picked ? (
                <CellView key={i} kind={puzzle.kind} c={c} className="border-2 border-emerald-400" />
              ) : (
                <div key={i} className="grid place-items-center rounded-lg border-2 border-dashed border-zinc-700 text-4xl font-bold text-zinc-600">?</div>
              ),
            )}
          </div>
        }
        panel={
          picked ? (
            <div className="flex h-full flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <CellView kind={puzzle.kind} c={puzzle.options[picked.i]} className="aspect-square border-2 border-rose-400" />
                <CellView kind={puzzle.kind} c={puzzle.options[puzzle.answer]} className="aspect-square border-2 border-emerald-400" />
                <p className="-mt-2 text-center text-xs text-rose-300">Your answer</p>
                <p className="-mt-2 text-center text-xs text-emerald-300">Right answer</p>
              </div>
              <div className="mt-auto flex justify-center">
                <Button
                  size="sm"
                  onClick={() => armed.current && goOn()}
                >
                  {remaining > 0 ? 'Next' : 'See result'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid h-full grid-cols-2 grid-rows-4 gap-2">
              {puzzle.options.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return
                    e.preventDefault()
                    answer(i)
                  }}
                  // 4 options (levels 1–2) sit in the middle two rows, the same size as 8.
                  style={puzzle.options.length === 4 ? { gridRowStart: Math.floor(i / 2) + 2 } : undefined}
                  className="play-area cursor-pointer rounded-lg"
                >
                  <CellView kind={puzzle.kind} c={c} className="size-full border-zinc-700 transition-colors hover:border-zinc-500" />
                </button>
              ))}
            </div>
          )
        }
      />
    </>
  )
}
