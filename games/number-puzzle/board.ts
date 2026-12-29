import type { Direction } from '../../src/swipe.ts'

/** 盤面の1辺のマスの数。 */
export type Size = 3 | 4 | 5

/** 大きさごとに、目指す数字。3×3では1024までしか作れないので、小さくする。 */
export const GOALS: Record<Size, number> = { 3: 256, 4: 2048, 5: 2048 }

/** 最初に置く数字の数。 */
const START_TILES = 2

/** 新しく出る数字が4になる割合。残りは2になる。 */
const FOUR_RATE = 0.1

/** id は、動いても変わらない、数字ごとの番号。合わさってできた数字には、新しい番号を付ける。 */
export type Tile = { id: number; value: number; x: number; y: number }
export type Board = { size: Size; tiles: readonly Tile[] }

/** 動かした結果。absorbed は、合わさって消える数字を、合わさる場所まで動かしたもの。gained は増える得点。 */
export type Slide = { board: Board; absorbed: readonly Tile[]; gained: number }

/** 0以上1未満の乱数を返す関数。テストでは決まった値を返すものに替える。 */
export type Random = () => number

export function createBoard(size: Size, random: Random): Board {
  let board: Board = { size, tiles: [] }
  for (let i = 0; i < START_TILES; i++) board = addTile(board, random)
  return board
}

/** 空いているマスのどれかに、2か4を1つ足す。空きがなければそのまま返す。 */
export function addTile(board: Board, random: Random): Board {
  const { size, tiles } = board
  const empty = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!tiles.some((tile) => tile.x === x && tile.y === y)) empty.push({ x, y })
    }
  }
  if (empty.length === 0) return board
  const cell = empty[Math.floor(random() * empty.length)]
  const value = random() < FOUR_RATE ? 4 : 2
  return { size, tiles: [...tiles, { id: nextId(board), value, ...cell }] }
}

function nextId(board: Board): number {
  return Math.max(0, ...board.tiles.map((tile) => tile.id)) + 1
}

/**
 * すべての数字を端まで寄せ、ぶつかった同じ数字を合わせる。
 * 1回の操作で合わさるのは1度だけ（2 2 4 は 4 4 になり、8 にはならない）。
 * 何も動かなければ null を返す。
 */
export function slide(board: Board, direction: Direction): Slide | null {
  const { size } = board
  const horizontal = direction === 'left' || direction === 'right'
  const toEnd = direction === 'right' || direction === 'down'
  /** 寄せる側の端から数えた位置。 */
  const depthOf = (tile: Tile) => {
    const position = horizontal ? tile.x : tile.y
    return toEnd ? size - 1 - position : position
  }

  const next: Tile[] = []
  const absorbed: Tile[] = []
  let newId = nextId(board)
  for (let line = 0; line < size; line++) {
    const tiles = board.tiles
      .filter((tile) => (horizontal ? tile.y : tile.x) === line)
      .toSorted((a, b) => depthOf(a) - depthOf(b))
    let depth = 0
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]
      const position = toEnd ? size - 1 - depth : depth
      const place = horizontal ? { x: position, y: line } : { x: line, y: position }
      const partner = tiles[i + 1]
      if (partner?.value === tile.value) {
        absorbed.push({ ...tile, ...place }, { ...partner, ...place })
        next.push({ id: newId++, value: tile.value * 2, ...place })
        // 合わさった相手は、もう使わない
        i++
      } else {
        next.push({ ...tile, ...place })
      }
      depth++
    }
  }

  const moved = next.some((tile) => !board.tiles.some((old) => isSamePlace(old, tile)))
  // 合わさってできた数字が、そのまま得点になる
  const gained = absorbed.reduce((total, tile) => total + tile.value, 0)
  return moved ? { board: { size, tiles: next }, absorbed, gained } : null
}

export function hasReachedGoal(board: Board): boolean {
  return board.tiles.some((tile) => tile.value >= GOALS[board.size])
}

/** どの向きにも動かせないか。 */
export function isStuck(board: Board): boolean {
  return (['up', 'down', 'left', 'right'] as const).every((direction) => slide(board, direction) === null)
}

function isSamePlace(a: Tile, b: Tile): boolean {
  return a.id === b.id && a.x === b.x && a.y === b.y
}
