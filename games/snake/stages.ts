import { isSameCell } from './snake.ts'
import type { Cell } from './snake.ts'

/** 障害物。x と y は左上のマス。 */
type Wall = { x: number; y: number; width: number; height: number }

/** 選べる面。最初のヘビが右へ進む、中央の行には障害物を置かない。 */
export const STAGES = {
  /** 広場。障害物なし。 */
  open: [],
  /** 柱。 */
  pillars: [4, 14].flatMap((y) => [3, 9, 15].map((x) => ({ x, y, width: 2, height: 2 }))),
  /** 囲い。四隅にかぎ形の壁がある。 */
  corners: [
    { x: 3, y: 3, width: 5, height: 1 },
    { x: 3, y: 4, width: 1, height: 4 },
    { x: 12, y: 3, width: 5, height: 1 },
    { x: 16, y: 4, width: 1, height: 4 },
    { x: 3, y: 16, width: 5, height: 1 },
    { x: 3, y: 12, width: 1, height: 4 },
    { x: 12, y: 16, width: 5, height: 1 },
    { x: 16, y: 12, width: 1, height: 4 },
  ],
  /** 通路。上の部屋へは右端から、下の部屋へは左端から入る。 */
  passage: [
    { x: 0, y: 5, width: 13, height: 1 },
    { x: 7, y: 14, width: 13, height: 1 },
  ],
} as const satisfies Record<string, readonly Wall[]>

export type Stage = keyof typeof STAGES

/** 障害物のあるマスの一覧。 */
export function wallCells(stage: Stage): Cell[] {
  const walls: readonly Wall[] = STAGES[stage]
  return walls.flatMap(({ x, y, width, height }) =>
    Array.from({ length: width * height }, (_, i) => ({ x: x + (i % width), y: y + Math.floor(i / width) })),
  )
}

export function hitsWall(head: Cell, walls: readonly Cell[]): boolean {
  return walls.some((wall) => isSameCell(wall, head))
}
