/** 盤面のマスの数。 */
export const BOARD = { columns: 20, rows: 20 } as const

/** 最初のヘビの長さ。 */
export const START_LENGTH = 4

/** 先に受け付けておける曲がる操作の数。 */
const MAX_TURNS = 2

export type Direction = 'up' | 'down' | 'left' | 'right'
export type Cell = { x: number; y: number }

export type Snake = {
  /** 先頭が頭、末尾がしっぽ。 */
  cells: readonly Cell[]
  direction: Direction
  /** まだ反映していない曲がる操作。1マス進むごとに1つ使う。 */
  turns: readonly Direction[]
}

const MOVES: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

const OPPOSITES: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/** 真後ろの向きか。 */
export function isOpposite(a: Direction, b: Direction): boolean {
  return OPPOSITES[a] === b
}

/** 盤面の中央で右を向いた、最初のヘビ。 */
export function createSnake(): Snake {
  const y = BOARD.rows / 2
  const headX = BOARD.columns / 2
  return {
    cells: Array.from({ length: START_LENGTH }, (_, back) => ({ x: headX - back, y })),
    direction: 'right',
    turns: [],
  }
}

/** 頭としっぽを入れ替え、逆を向かせる。まっすぐなヘビにだけ使う。 */
export function flipSnake(snake: Snake): Snake {
  return { ...snake, cells: snake.cells.toReversed(), direction: OPPOSITES[snake.direction] }
}

/**
 * 曲がる操作を受け付ける。
 * 1マス進む間に「上、左」と素早く押しても両方効くように、順番に取っておく。
 */
export function turnSnake(snake: Snake, direction: Direction): Snake {
  const last = snake.turns.at(-1) ?? snake.direction
  if (snake.turns.length >= MAX_TURNS || isSameAxis(last, direction)) return snake
  return { ...snake, turns: [...snake.turns, direction] }
}

/** 1マス進める。進んだ先が food なら、しっぽを残して1マス伸びる。 */
export function stepSnake(snake: Snake, food: Cell | null = null): Snake {
  const [direction = snake.direction, ...turns] = snake.turns
  const move = MOVES[direction]
  const head = { x: snake.cells[0].x + move.x, y: snake.cells[0].y + move.y }
  const body = isEating(head, food) ? snake.cells : snake.cells.slice(0, -1)
  return {
    cells: [head, ...body],
    direction,
    turns,
  }
}

export function isSameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y
}

/** 頭がエサのマスにあるか。 */
export function isEating(head: Cell, food: Cell | null): boolean {
  return food !== null && isSameCell(head, food)
}

/** 頭が盤面の外へ出たか。 */
export function isOutside(snake: Snake): boolean {
  const { x, y } = snake.cells[0]
  return x < 0 || x >= BOARD.columns || y < 0 || y >= BOARD.rows
}

/** 頭が自分の体に当たったか。しっぽが動いて空いたマスへは進める。 */
export function hitsBody(snake: Snake): boolean {
  const [head, ...body] = snake.cells
  return body.some((cell) => isSameCell(cell, head))
}

/** 同じ向きと真後ろには曲がれない。 */
function isSameAxis(a: Direction, b: Direction): boolean {
  return (MOVES[a].x === 0) === (MOVES[b].x === 0)
}
