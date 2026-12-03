import type { Tile } from './scoring'

/** The three kinds at turn 0 (in a 100 × 100 tile): a diagonal half, a quarter circle, a half. */
const KIND_PATH = ['M0 0H100L0 100Z', 'M0 0H100A100 100 0 0 1 0 100Z', 'M0 0H100V50H0Z']
export function TileView({ tile }: { tile: Tile }) {
  return (
    <svg viewBox="0 0 100 100" className="size-full">
      <path d={KIND_PATH[tile.kind]} transform={`rotate(${tile.rot * 90} 50 50)`} className="fill-zinc-200" />
    </svg>
  )
}

