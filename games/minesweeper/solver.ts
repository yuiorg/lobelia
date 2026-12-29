import { type Board, type BoardSize, isCleared, neighbors, openCell, placeMines } from './board.ts'

/** 遊ぶ人から見える盤面。開いたマスは周囲の地雷の数、閉じたマスは null */
export type View = (number | null)[]

/** 開いた数字からわかる「この閉じたマスの中に、地雷がちょうど何個ある」という条件 */
type Clue = { cells: number[]; mines: number }

/**
 * 見えている数字と、すでに地雷だとわかっているマスから、確実に決まるマスを探す。
 * 地雷の位置は受け取らないので、答えを見て解くことはない。
 */
export function deduce(size: BoardSize, view: View, known: ReadonlySet<number>): { safe: number[]; mines: number[] } {
  const safe = new Set<number>()
  const mines = new Set<number>()

  /** 地雷の数が0なら全部安全、マスの数と同じなら全部地雷 */
  const settle = ({ cells, mines: count }: Clue) => {
    if (count === 0) for (const i of cells) safe.add(i)
    else if (count === cells.length) for (const i of cells) mines.add(i)
  }
  const result = () => ({ safe: [...safe], mines: [...mines] })

  const clues = new Map<number, Clue>()
  view.forEach((count, index) => {
    if (!count) return
    const closed = neighbors(size, index).filter((i) => view[i] === null)
    const cells = closed.filter((i) => !known.has(i))
    if (cells.length > 0) clues.set(index, { cells, mines: count - (closed.length - cells.length) })
  })

  // 1. 数字を1つずつ見る
  for (const clue of clues.values()) settle(clue)
  if (safe.size + mines.size > 0) return result()

  // 2. 近くの数字を2つ組み合わせる。b だけに接するマスが全部地雷でないと数が合わないなら、
  //    a の地雷は両方に接するマスにあるので、a だけに接するマスは安全
  for (const [index, a] of clues) {
    const x = index % size.columns
    const y = Math.floor(index / size.columns)
    for (let ny = Math.max(y - 2, 0); ny <= Math.min(y + 2, size.rows - 1); ny++) {
      for (let nx = Math.max(x - 2, 0); nx <= Math.min(x + 2, size.columns - 1); nx++) {
        const b = clues.get(ny * size.columns + nx)
        if (!b || b === a) continue
        const onlyB = b.cells.filter((i) => !a.cells.includes(i))
        if (b.mines - a.mines !== onlyB.length) continue
        for (const i of onlyB) mines.add(i)
        for (const i of a.cells) if (!b.cells.includes(i)) safe.add(i)
      }
    }
  }
  if (safe.size + mines.size > 0) return result()

  // 3. 盤面全体の残りの地雷の数を使う
  const cells = view.flatMap((count, i) => (count === null && !known.has(i) ? [i] : []))
  settle({ cells, mines: size.mines - known.size })
  return result()
}

/** first から始めて、確実に決まるマスだけを開いて最後まで解けるか */
export function isSolvable(board: Board, first: number): boolean {
  let current = openCell(board, first)
  const known = new Set<number>()
  while (!isCleared(current)) {
    const view = current.cells.map((cell) => (cell.open ? cell.count : null))
    const { safe, mines } = deduce(board.size, view, known)
    if (safe.length + mines.length === 0) return false
    for (const i of mines) known.add(i)
    for (const i of safe) current = openCell(current, i)
  }
  return true
}

/**
 * 勘に頼らず解ける盤面になるまで、地雷を置き直す。
 * 終わらなくなるのを防ぐため、limit 回で見つからなければ最後の盤面を使う。
 */
export function placeSolvableMines(
  board: Board,
  first: number,
  random: () => number = Math.random,
  limit = 2000,
): Board {
  // 旗のマスは開かないので、旗のない盤面で確かめてから旗を戻す
  const plain = { ...board, cells: board.cells.map((cell) => ({ ...cell, flagged: false })) }
  let placed = placeMines(plain, first, random)
  for (let i = 1; i < limit && !isSolvable(placed, first); i++) placed = placeMines(plain, first, random)
  return { ...placed, cells: placed.cells.map((cell, i) => ({ ...cell, flagged: board.cells[i].flagged })) }
}
