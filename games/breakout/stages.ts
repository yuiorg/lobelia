import type { Wall } from './wall.ts'

/**
 * speed は1秒に進む距離。rows は上の段から順に、# がブロック、. がすき間。
 * walls は動く壁の始めの位置。enemies は出てくる敵の数で、何度も倒して得点を増やし続けられないように限りがある。
 */
export type Stage = { speed: number; rows: readonly string[]; walls?: readonly Wall[]; enemies?: number }

export const STAGES: readonly Stage[] = [
  {
    speed: 380,
    rows: ['########', '########', '########', '########', '########'],
  },
  {
    speed: 420,
    rows: ['...##...', '..####..', '.######.', '########', '##.##.##', '#..##..#'],
    walls: [{ x: 184, y: 296, vx: 90 }],
  },
  {
    speed: 460,
    rows: ['########', '#......#', '#.####.#', '#.####.#', '#......#', '###..###'],
    enemies: 3,
  },
]
