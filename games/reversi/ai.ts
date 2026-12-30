import { CELLS, SIZE, flipsOf, placeable } from './rules.ts'
import type { Board, Color } from './rules.ts'

export type Level = 'easy' | 'normal' | 'hard'

/** 「つよい」で、1手のために調べる局面の数。時間で区切らないので、どの端末でも同じ強さになる。 */
const HARD_POSITIONS = 60_000

/** 勝ち負けが決まったときの、石1つの差の点。途中の形の点より、必ず大きくなるようにする。 */
const FINAL = 10_000

const CORNERS = [0, 7, 56, 63].map((corner) => {
  const dx = corner % SIZE === 0 ? 1 : -1
  const dy = corner < SIZE ? SIZE : -SIZE
  return { corner, diagonal: corner + dx + dy, sides: [corner + dx, corner + dy] }
})

/** 良い手から先に調べると、残りを省けることが多い。角を最初に、角を取られやすい隣を最後にする。 */
const ORDER = CELLS.toSorted((a, b) => priority(b) - priority(a))

function priority(cell: number): number {
  for (const { corner, diagonal, sides } of CORNERS) {
    if (cell === corner) return 3
    if (cell === diagonal) return -2
    if (sides.includes(cell)) return -1
  }
  const x = cell % SIZE
  const y = Math.floor(cell / SIZE)
  return x === 0 || x === 7 || y === 0 || y === 7 ? 1 : 0
}

/** 次に置くマスを選ぶ。color に置ける場所があるときに呼ぶ。 */
export function chooseMove(board: Board, color: Color, level: Level, random: () => number): number {
  // 同じ点の手からはどれかを選び、毎回同じ対局にならないようにする
  const cells = placeable(board, color)
    .map((cell) => ({ cell, key: random() }))
    .toSorted((a, b) => a.key - b.key)
    .map(({ cell }) => cell)
  switch (level) {
    case 'easy':
      // 目先でたくさん取る、初めての人によくある打ち方。半分は気まぐれに置く
      if (random() < 0.5) return cells[0]
      return cells.toSorted((a, b) => flipsOf(board, color, b).length - flipsOf(board, color, a).length)[0]
    case 'normal':
      // 自分と相手の1手ずつを読むが、ときどき見落とす
      if (random() < 0.2) return cells[0]
      return search(board, color, cells, 2, Infinity)
    case 'hard':
      return search(board, color, cells, Infinity, HARD_POSITIONS)
  }
}

/** 1手先、2手先と順に深く読む。調べる局面の数が limit を超えたら、読み終えたところまでの結果で決める。 */
function search(board: Board, color: Color, cells: number[], maxDepth: number, limit: number): number {
  let positions = 0
  let reachedEnd = false

  /** color から見た点。ほかの手より良くならないとわかったら、途中でやめる。 */
  function scoreOf(board: Board, color: Color, depth: number, lower: number, upper: number): number {
    if (++positions > limit) return 0
    if (depth === 0) {
      reachedEnd = false
      return evaluate(board, color)
    }
    let best = -Infinity
    for (const cell of ORDER) {
      const next = place(board, color, cell)
      if (!next) continue
      best = Math.max(best, -scoreOf(next, -color as Color, depth - 1, -upper, -Math.max(lower, best)))
      if (best >= upper) return best
    }
    if (best > -Infinity) return best
    // 置けないのでパス。相手も置けなければ終わり
    if (placeable(board, -color as Color).length === 0) return FINAL * color * sum(board)
    return -scoreOf(board, -color as Color, depth, -upper, -lower)
  }

  let ordered = cells
  for (let depth = 1; depth <= maxDepth && !reachedEnd && cells.length > 1; depth++) {
    reachedEnd = true
    let best = -Infinity
    let bestCell = ordered[0]
    for (const cell of ordered) {
      const score = -scoreOf(place(board, color, cell)!, -color as Color, depth - 1, -Infinity, -best)
      if (positions > limit) return ordered[0]
      if (score > best) {
        best = score
        bestCell = cell
      }
    }
    // 次に深く読むときは、今いちばん良い手から調べる
    ordered = [bestCell, ...ordered.filter((cell) => cell !== bestCell)]
  }
  return ordered[0]
}

function place(board: Board, color: Color, cell: number): Board | null {
  const flips = flipsOf(board, color, cell)
  if (flips.length === 0) return null
  const next = board.slice()
  next[cell] = color
  for (const flip of flips) next[flip] = color
  return next
}

function sum(board: Board): number {
  let total = 0
  for (const disc of board) total += disc
  return total
}

/** 途中の形の、color から見た点。角を取り、角の隣を避け、自分の置ける場所を多く相手のを少なくすると高い。 */
function evaluate(board: Board, color: Color): number {
  const mine = placeable(board, color).length
  const theirs = placeable(board, -color as Color).length
  if (mine === 0 && theirs === 0) return FINAL * color * sum(board)
  let corners = 0
  for (const { corner, diagonal, sides } of CORNERS) {
    if (board[corner] !== 0) {
      corners += 100 * board[corner]
      // 角とつながった端の石は、もう裏返らない
      for (const side of sides) if (board[side] === board[corner]) corners += 15 * board[side]
    } else {
      corners -= 40 * board[diagonal]
      for (const side of sides) corners -= 15 * board[side]
    }
  }
  return color * corners + 8 * (mine - theirs)
}
