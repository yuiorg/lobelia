import type { Direction } from '../../src/swipe.ts'

/** 1つの面。マスは、左上から右へ順に数えた番号で表す。 */
export type Level = { width: number; height: number; walls: boolean[]; goals: number[]; start: State }

/** 荷物は、動いても並び順を変えない。画面で同じ部品を動かし続けるため。 */
export type State = { player: number; boxes: number[] }

export const DIRECTIONS = ['up', 'down', 'left', 'right'] as const

/**
 * 文字で書いた面を読み込む。
 * # 壁、. 置き場、$ 荷物、* 置き場にある荷物、@ 人、+ 置き場にいる人。ほかは床。
 */
export function parseLevel(rows: readonly string[]): Level {
  const width = Math.max(...rows.map((row) => row.length))
  const cells = [...rows.map((row) => row.padEnd(width)).join('')]
  const find = (marks: string) => cells.flatMap((cell, i) => (marks.includes(cell) ? [i] : []))
  return {
    width,
    height: rows.length,
    walls: cells.map((cell) => cell === '#'),
    goals: find('.*+'),
    start: { player: find('@+')[0], boxes: find('$*') },
  }
}

/** 隣のマスとの、番号の差。面のまわりは必ず壁なので、端の外へは出ない。 */
export function offset({ width }: Level, direction: Direction): number {
  return { up: -width, down: width, left: -1, right: 1 }[direction]
}

/** 1歩動く。その先に荷物があれば押す。壁や別の荷物があって動けなければ null。 */
export function step(level: Level, { player, boxes }: State, direction: Direction): State | null {
  const d = offset(level, direction)
  const next = player + d
  if (level.walls[next]) return null
  if (!boxes.includes(next)) return { player: next, boxes }
  const beyond = next + d
  if (level.walls[beyond] || boxes.includes(beyond)) return null
  return { player: next, boxes: boxes.map((box) => (box === next ? beyond : box)) }
}

export function isCleared({ goals }: Level, { boxes }: State): boolean {
  return goals.every((goal) => boxes.includes(goal))
}

/** 荷物を押さずに to まで歩く、いちばん短い道順。行けなければ null。 */
export function walkTo(level: Level, { player, boxes }: State, to: number): Direction[] | null {
  const paths = new Map<number, Direction[]>([[player, []]])
  for (const [cell, path] of paths) {
    if (cell === to) return path
    for (const direction of DIRECTIONS) {
      const next = cell + offset(level, direction)
      if (level.walls[next] || boxes.includes(next) || paths.has(next)) continue
      paths.set(next, [...path, direction])
    }
  }
  return null
}

/** 人が入れるマス（荷物の下も含む）。面の外の空いているところは含まない。 */
export function floorOf(level: Level): number[] {
  const seen = new Set([level.start.player])
  for (const cell of seen) {
    for (const direction of DIRECTIONS) {
      const next = cell + offset(level, direction)
      if (next >= 0 && next < level.walls.length && !level.walls[next]) seen.add(next)
    }
  }
  return [...seen]
}
