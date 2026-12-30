/** 石の色。1 が黒、-1 が白。符号を変えると相手の色になる。 */
export type Color = 1 | -1
export const BLACK: Color = 1
export const WHITE: Color = -1

/** 64マスを、左上から1行ずつ並べたもの。0 は空き。 */
export type Board = readonly (Color | 0)[]

export const SIZE = 8
export const CELLS = Array.from({ length: SIZE * SIZE }, (_, cell) => cell)

const DIRECTIONS = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy])).filter(([dx, dy]) => dx !== 0 || dy !== 0)

/** 各マスから8方向へ、端までに通るマス。隣の1マスしかない方向では挟めないので省く。 */
const LINES = CELLS.map((cell) =>
  DIRECTIONS.map(([dx, dy]) => {
    const line: number[] = []
    let x = (cell % SIZE) + dx
    let y = Math.floor(cell / SIZE) + dy
    for (; x >= 0 && x < SIZE && y >= 0 && y < SIZE; x += dx, y += dy) line.push(y * SIZE + x)
    return line
  }).filter((line) => line.length > 1),
)

export const START: Board = CELLS.map((cell) => {
  if (cell === 28 || cell === 35) return BLACK
  return cell === 27 || cell === 36 ? WHITE : 0
})

/** 置いたときに裏返る石。1つもなければ、そこには置けない。 */
export function flipsOf(board: Board, color: Color, cell: number): number[] {
  const flips: number[] = []
  if (board[cell] !== 0) return flips
  for (const line of LINES[cell]) {
    if (board[line[0]] !== -color) continue
    let end = 1
    while (end < line.length && board[line[end]] === -color) end++
    if (end === line.length || board[line[end]] === 0) continue
    for (let i = 0; i < end; i++) flips.push(line[i])
  }
  return flips
}

export function canPlace(board: Board, color: Color, cell: number): boolean {
  if (board[cell] !== 0) return false
  // 対戦相手が何万回も調べるので、裏返る石を集めずに、挟めるかどうかだけを見る
  for (const line of LINES[cell]) {
    if (board[line[0]] !== -color) continue
    let end = 1
    while (end < line.length && board[line[end]] === -color) end++
    if (end < line.length && board[line[end]] === color) return true
  }
  return false
}

export function placeable(board: Board, color: Color): number[] {
  return CELLS.filter((cell) => canPlace(board, color, cell))
}

export function count(board: Board, color: Color): number {
  return board.filter((disc) => disc === color).length
}
