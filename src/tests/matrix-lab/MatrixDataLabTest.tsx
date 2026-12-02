import type { TestComponentProps } from '../types'
import { DATA_OPTIONS, needBoost } from '../matrix-puzzles/puzzles'
import { MatrixLab, type LogRow } from './MatrixLabTest'

/** The Matrix Data Lab: one fixed setup (`DATA_OPTIONS` in matrix-puzzles/puzzles.ts), no settings, its own log. */
/** Bump together with any change to DATA_OPTIONS, so downloads from different setups never mix. */
const TAG = 'data-7'

/**
 * Puzzles per rule in the downloads analysed so far (data-2 and data-3 up to the 2026-12-01 download). Answers in this
 * browser's log after that date are added on top, so rules short of data come up more often (`needBoost`).
 */
const ANALYSED: Record<string, number> = {
  'count:double': 1, 'count:grid': 1, 'count:plus': 2, 'count:same': 3, 'count:step': 3,
  'dots:or': 5, 'dots:rowcol': 4, 'dots:same': 6, 'dots:three': 10, 'dots:turn': 3, 'dots:xor': 3,
  'fill:same': 8, 'fill:step': 3, 'fill:three': 3, 'ifill:three': 5, 'ofill:three': 7,
  'nest:chain': 3, 'nest:chain-back': 3, 'nest:combine-back': 2, 'nest:parts': 1,
  'order:shift': 1, 'order:swaps': 4, 'order:window': 4,
  'quad:darker': 4, 'quad:lighter': 2, 'quad:squares': 3, 'quad:turn': 5,
  'set:or': 1, 'set:xor': 1, 'shape:same': 4, 'shape:three': 5, 'stripe:same': 10, 'stripe:turn': 6,
}
const ANALYSED_UNTIL = '2026-12-01T23:46:20.750Z'
function boost(log: LogRow[]) {
  const counts = { ...ANALYSED }
  for (const r of log) if (r.at && r.at > ANALYSED_UNTIL) for (const id of r.ids) counts[id] = (counts[id] ?? 0) + 1
  return needBoost(counts)
}

export default function MatrixDataLabTest(props: TestComponentProps) {
  return (
    <MatrixLab
      {...props}
      fixed={DATA_OPTIONS}
      store="skill-lab:matrix-data"
      name="matrix-data"
      tag={TAG}
      boost={boost}
      about={
        <div className="space-y-2">
          <p className="text-zinc-300">Fixed setup, nothing to set.</p>
          <p>Every puzzle has 2 rules, at any level: on the figure, the dots or the stripes, along rows or down columns. Rules with little data so far come up more often.</p>
          <p>Answer at your normal pace. <span className="text-zinc-300">Skip</span> a puzzle you can't give real attention; <span className="text-zinc-300">Don't count</span> an answer that was a guess.</p>
          <p className="text-zinc-500">The log keeps your answers in this browser. Download it from the log when you've played a batch.</p>
        </div>
      }
    />
  )
}
