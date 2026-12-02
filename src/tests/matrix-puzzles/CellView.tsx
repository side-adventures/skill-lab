import type { CSSProperties } from 'react'
import type { Kind, LabCell } from './puzzles'

// ---- drawing ---------------------------------------------------------------------------------------------------------

const poly = (n: number, x: number, y: number, r: number, rot = 0, rr?: (i: number) => number) => 'M' + Array.from({ length: n }, (_, i) => {
  const a = -Math.PI / 2 + rot + (i * 2 * Math.PI) / n
  const R = rr ? rr(i) : r
  return `${(x + R * Math.cos(a)).toFixed(2)} ${(y + R * Math.sin(a)).toFixed(2)}`
}).join('L') + 'z'
/** triangle, square, circle, star, cross, heart, moon, arrow, bolt, hexagon */
const SHAPES: ((x: number, y: number, r: number) => string)[] = [
  (x, y, r) => poly(3, x, y + r * 0.18, r * 1.12),
  (x, y, r) => poly(4, x, y, r * 1.05, Math.PI / 4),
  (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`,
  (x, y, r) => poly(10, x, y, r, 0, (i) => (i % 2 ? r * 0.48 : r * 1.15)),
  (x, y, r) => { const a = r * 0.36, b = r; return `M${x - a} ${y - b}h${2 * a}v${b - a}h${b - a}v${2 * a}h${a - b}v${b - a}h${-2 * a}v${a - b}h${a - b}v${-2 * a}h${b - a}z` },
  (x, y, r) => `M${x} ${y + r * 0.95}C${x - r * 1.5} ${y - r * 0.1} ${x - r * 0.75} ${y - r * 1.25} ${x} ${y - r * 0.45}C${x + r * 0.75} ${y - r * 1.25} ${x + r * 1.5} ${y - r * 0.1} ${x} ${y + r * 0.95}z`,
  (x, y, r) => `M${x + r * 0.3} ${y - r * 0.95}A${r} ${r} 0 1 0 ${x + r * 0.3} ${y + r * 0.95}A${r} ${r} 0 0 1 ${x + r * 0.3} ${y - r * 0.95}z`,
  (x, y, r) => `M${x - r} ${y - r * 0.32}h${r}v${-r * 0.55}l${r} ${r * 0.87}l${-r} ${r * 0.87}v${-r * 0.55}h${-r}z`,
  (x, y, r) => `M${x + r * 0.25} ${y - r * 1.1}L${x - r * 0.7} ${y + r * 0.15}H${x - r * 0.05}L${x - r * 0.3} ${y + r * 1.1}L${x + r * 0.7} ${y - r * 0.2}H${x + r * 0.05}z`,
  // Flat top and bottom, so it doesn't pass for a circle.
  (x, y, r) => poly(6, x, y, r * 1.08, Math.PI / 6),
]
const FILL = ['fill-zinc-950', 'fill-zinc-500', 'fill-zinc-100']
/**
 * A white inner shape (shape in shape) gets a black outline, so it also shows on a white outer shape. It sits under
 * the fill (only its outer half shows), so the shape keeps its size. All other shapes keep the light outline (a dark
 * edge would vanish on the dark cell and make white copies look smaller).
 */
const WHITE_EDGE = { className: 'stroke-zinc-950', strokeWidth: 2, paintOrder: 'stroke' } as const
/** `inner`: the inner shape of shape in shape; white ones get the black outline, all others the light one. */
const Shape = ({ s, x, y, r, fill, inner = false }: { s: number; x: number; y: number; r: number; fill: number; inner?: boolean }) => {
  const black = fill === 2 && inner
  return <path d={SHAPES[s](x, y, r)} className={`${black ? WHITE_EDGE.className : 'stroke-zinc-200'} ${FILL[fill]}`} strokeWidth={black ? WHITE_EDGE.strokeWidth : 1} paintOrder={black ? WHITE_EDGE.paintOrder : undefined} strokeLinejoin="round" />
}
/** Spots for 1–9 copies (inside the ring of dots) and how big the copies are. */
const SPOTS: [number, number][][] = [
  [[50, 50]], [[33, 50], [67, 50]], [[50, 35], [33, 65], [67, 65]], [[35, 35], [65, 35], [35, 65], [65, 65]],
  [[31, 31], [69, 31], [50, 50], [31, 69], [69, 69]], [[29, 38], [50, 38], [71, 38], [29, 62], [50, 62], [71, 62]],
  [[27, 27], [50, 27], [73, 27], [50, 50], [27, 73], [50, 73], [73, 73]],
  [[27, 27], [50, 27], [73, 27], [38, 50], [62, 50], [27, 73], [50, 73], [73, 73]],
  [[27, 27], [50, 27], [73, 27], [27, 50], [50, 50], [73, 50], [27, 73], [50, 73], [73, 73]],
]
const COPY_R = [17, 10, 10, 9.5, 7.5, 7, 7.5, 7.5, 7.5]
/** Shape sets: 1–4 shapes in one row, in their order. */
const SET_X = [[50], [38, 62], [28, 50, 72], [23, 41, 59, 77]]
const EDGE: [number, number][] = [[8, 8], [50, 8], [92, 8], [92, 50], [92, 92], [50, 92], [8, 92], [8, 50]]
const QUAD = ['#09090b', '#71717a', '#f4f4f5']

export function Figure({ kind, c }: { kind: Kind; c: LabCell }) {
  const n = (v: unknown) => v as number
  const l = (v: unknown) => v as number[]
  if (kind === 'copies') {
    const count = n(c.count)
    return <>{SPOTS[count - 1].map(([x, y], i) => <Shape key={i} s={n(c.shape)} x={x} y={y} r={COPY_R[count - 1]} fill={n(c.fill)} />)}</>
  }
  if (kind === 'order') return <>{l(c.order).map((s, i) => <Shape key={i} s={s} x={26 + i * 24} y={50} r={10} fill={n(c.fill)} />)}</>
  if (kind === 'nest') {
    const [o, i] = l(c.nest)
    return <><Shape s={o} x={50} y={50} r={25} fill={n(c.ofill)} /><Shape s={i} x={50} y={o === 0 ? 55 : 50} r={9} fill={n(c.ifill)} inner /></>
  }
  if (kind === 'set') {
    const xs = l(c.set)
    return <>{xs.map((s, i) => <Shape key={i} s={s} x={SET_X[xs.length - 1][i]} y={50} r={xs.length === 4 ? 7.5 : 9} fill={n(c.fill)} />)}</>
  }
  return <>{l(c.quad).map((v, i) => <rect key={i} x={31 + (i % 2) * 20} y={31 + Math.floor(i / 2) * 20} width={18} height={18} rx={2} fill={QUAD[v]} className="stroke-zinc-200" strokeWidth="1" />)}</>
}

const stripes = (dir: number): CSSProperties => (dir < 0 ? {} : { backgroundImage: `repeating-linear-gradient(${dir * 45}deg, #3f3f46 0 2px, transparent 2px 12px)` })

/** One cell of a puzzle: the figure, its dots, its background stripes. */
export function CellView({ kind, c, className = '' }: { kind: Kind; c: LabCell; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-lg border bg-zinc-900 ${className}`} style={stripes(c.stripe as number)}>
      <svg viewBox="0 0 100 100" className="size-full">
        <Figure kind={kind} c={c} />
        {EDGE.map(([x, y], i) => (((c.dots as number) >> i) & 1 ? <circle key={i} cx={x} cy={y} r="3.6" className="fill-violet-400" /> : null))}
      </svg>
    </div>
  )
}

