import type { Direction } from '../../src/swipe.ts'

/** 盤面の1辺のマスの数。 */
export const SIZE = 4

/** 最初に置く数字の数。 */
const START_TILES = 2

/** 新しく出る数字が4になる割合。残りは2になる。 */
const FOUR_RATE = 0.1

/** id は、動いても変わらない、数字ごとの番号。 */
export type Tile = { id: number; value: number; x: number; y: number }
export type Board = readonly Tile[]

/** 0以上1未満の乱数を返す関数。テストでは決まった値を返すものに替える。 */
export type Random = () => number

export function createBoard(random: Random): Board {
  let board: Board = []
  for (let i = 0; i < START_TILES; i++) board = addTile(board, random)
  return board
}

/** 空いているマスのどれかに、2か4を1つ足す。空きがなければそのまま返す。 */
export function addTile(board: Board, random: Random): Board {
  const empty = []
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!board.some((tile) => tile.x === x && tile.y === y)) empty.push({ x, y })
    }
  }
  if (empty.length === 0) return board
  const cell = empty[Math.floor(random() * empty.length)]
  const value = random() < FOUR_RATE ? 4 : 2
  const id = Math.max(0, ...board.map((tile) => tile.id)) + 1
  return [...board, { id, value, ...cell }]
}

/**
 * すべての数字を端まで寄せ、ぶつかった同じ数字を合わせる。
 * 1回の操作で合わさるのは1度だけ（2 2 4 は 4 4 になり、8 にはならない）。
 * 何も動かなければ、渡された盤面をそのまま返す。
 */
export function slide(board: Board, direction: Direction): Board {
  const horizontal = direction === 'left' || direction === 'right'
  const toEnd = direction === 'right' || direction === 'down'
  /** 寄せる側の端から数えた位置。 */
  const depthOf = (tile: Tile) => {
    const position = horizontal ? tile.x : tile.y
    return toEnd ? SIZE - 1 - position : position
  }

  const next: Tile[] = []
  for (let line = 0; line < SIZE; line++) {
    const tiles = board
      .filter((tile) => (horizontal ? tile.y : tile.x) === line)
      .toSorted((a, b) => depthOf(a) - depthOf(b))
    let depth = 0
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]
      const merges = tiles[i + 1]?.value === tile.value
      const position = toEnd ? SIZE - 1 - depth : depth
      next.push({
        id: tile.id,
        value: merges ? tile.value * 2 : tile.value,
        x: horizontal ? position : line,
        y: horizontal ? line : position,
      })
      // 合わさった相手は、もう使わない
      if (merges) i++
      depth++
    }
  }

  const moved = next.length < board.length || next.some((tile) => !board.some((old) => isSamePlace(old, tile)))
  return moved ? next : board
}

function isSamePlace(a: Tile, b: Tile): boolean {
  return a.id === b.id && a.x === b.x && a.y === b.y
}
