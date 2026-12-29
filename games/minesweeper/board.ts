export type BoardSize = { columns: number; rows: number; mines: number }

export const LEVELS = {
  beginner: { columns: 9, rows: 9, mines: 10 },
  intermediate: { columns: 16, rows: 16, mines: 40 },
  expert: { columns: 30, rows: 16, mines: 99 },
} as const satisfies Record<string, BoardSize>

export type Level = keyof typeof LEVELS

export type Cell = {
  mine: boolean
  /** 周囲8マスにある地雷の数 */
  count: number
  open: boolean
  flagged: boolean
}

/** マスは左上から右へ、行ごとに並べる。 */
export type Board = { size: BoardSize; cells: Cell[] }

/** 周囲のマスの番号。盤面の外は含めない。 */
export function neighbors({ columns, rows }: BoardSize, index: number): number[] {
  const x = index % columns
  const y = Math.floor(index / columns)
  const result: number[] = []
  for (let ny = Math.max(y - 1, 0); ny <= Math.min(y + 1, rows - 1); ny++) {
    for (let nx = Math.max(x - 1, 0); nx <= Math.min(x + 1, columns - 1); nx++) {
      if (nx !== x || ny !== y) result.push(ny * columns + nx)
    }
  }
  return result
}

/** 地雷のない、すべて閉じた盤面を作る。地雷は最初の1手で placeMines が置く。 */
export function createBoard(size: BoardSize): Board {
  const cells = Array.from({ length: size.columns * size.rows }, () => ({
    mine: false,
    count: 0,
    open: false,
    flagged: false,
  }))
  return { size, cells }
}

/**
 * 最初に開くマスが決まってから地雷を置く。先に立てた旗は残す。
 * そのマスと周囲には置かないので、最初の1手で必ず広く開く。
 */
export function placeMines(board: Board, first: number, random: () => number = Math.random): Board {
  const { size } = board
  const safe = new Set([first, ...neighbors(size, first)])
  const candidates = board.cells.map((_, i) => i).filter((i) => !safe.has(i))
  if (size.mines > candidates.length) throw new RangeError('地雷が多すぎて、盤面に置けません')

  // 候補を先頭から必要な数だけシャッフルし、どの置き方も同じ確率で選ぶ
  for (let i = 0; i < size.mines; i++) {
    const j = i + Math.floor(random() * (candidates.length - i))
    ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }
  const mines = new Set(candidates.slice(0, size.mines))

  const cells = board.cells.map((cell, i) => ({
    ...cell,
    mine: mines.has(i),
    count: neighbors(size, i).filter((n) => mines.has(n)).length,
  }))
  return { size, cells }
}

/** マスを開く。周囲に地雷がないマスなら、つながっている範囲をまとめて開く。旗のマスは開かない。 */
export function openCell(board: Board, index: number): Board {
  if (board.cells[index].open || board.cells[index].flagged) return board
  const cells = [...board.cells]
  const queue = [index]
  while (queue.length > 0) {
    const current = queue.pop()!
    const cell = cells[current]
    if (cell.open || cell.flagged) continue
    cells[current] = { ...cell, open: true }
    if (!cell.mine && cell.count === 0) queue.push(...neighbors(board.size, current))
  }
  return { ...board, cells }
}

/**
 * 開いた数字の周りに、数字と同じ数の旗があれば、旗のない残りのマスをまとめて開く。
 * 旗の場所が間違っていれば、地雷も開く。
 */
export function openAround(board: Board, index: number): Board {
  const cell = board.cells[index]
  if (!cell.open || cell.count === 0) return board
  const around = neighbors(board.size, index)
  if (around.filter((i) => board.cells[i].flagged).length !== cell.count) return board
  return around.reduce(openCell, board)
}

/** 閉じたマスに旗を立てる。もう一度呼ぶと外す。 */
export function toggleFlag(board: Board, index: number): Board {
  if (board.cells[index].open) return board
  const cells = board.cells.map((cell, i) => (i === index ? { ...cell, flagged: !cell.flagged } : cell))
  return { ...board, cells }
}

/** 地雷の数から旗の数を引いた数。旗を立てすぎると負になる。 */
export function remainingMines(board: Board): number {
  return board.size.mines - board.cells.filter((cell) => cell.flagged).length
}

/** 地雷を開いてしまったか */
export function isExploded(board: Board): boolean {
  return board.cells.some((cell) => cell.mine && cell.open)
}

/** 地雷のないマスをすべて開いたか。旗は立てていなくてもよい。 */
export function isCleared(board: Board): boolean {
  return board.cells.every((cell) => cell.mine !== cell.open)
}
