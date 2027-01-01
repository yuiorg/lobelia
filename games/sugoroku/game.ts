/** マスの種類。+ と - は進む数と戻る数、again はもう1回振る、swap は先頭と入れ替わる、pit はスタートへ戻る落とし穴。 */
export type Square = 'plain' | '+2' | '+3' | '-2' | '-3' | 'rest' | 'again' | 'swap' | 'pit'

/** 盤面は5列×7段。最初がスタート、最後がゴール。 */
export const COLUMNS = 5
export const ROWS = 7
export const GOAL = COLUMNS * ROWS - 1

/** 遊ぶ人はいつも 0 番。残りはコンピューター。 */
export const YOU = 0
export const PLAYERS = 3

export type Game = {
  board: readonly Square[]
  positions: readonly number[]
  /** 次の番を休むか。 */
  resting: readonly boolean[]
  turn: number
  /** 振って、まだ進んでいないサイコロの目。 */
  dice: readonly [number, number] | null
  /** 遊ぶ人がサイコロを振った回数。 */
  rolls: number
}

const COUNTS: Record<Exclude<Square, 'plain'>, number> = {
  '+2': 2,
  '+3': 3,
  '-2': 2,
  '-3': 3,
  rest: 3,
  again: 3,
  swap: 2,
  pit: 1,
}

/** そのマスを置いてよい範囲。落とし穴はゴールの手前に、入れ替えは差がつくころに出す。 */
function fits(square: Square, index: number): boolean {
  if (square === 'plain') return true
  if (square === 'pit') return index >= GOAL - 8 && index <= GOAL - 2
  if (square === 'swap') return index >= 8 && index <= GOAL - 6
  return index >= 3
}

export function createBoard(random: () => number): Square[] {
  const board: Square[] = Array.from({ length: GOAL + 1 }, () => 'plain')
  // 置ける範囲の狭いものから決める
  for (const square of ['pit', 'swap', '-3', '-2', '+3', '+2', 'rest', 'again'] as const) {
    for (let i = 0; i < COUNTS[square]; i++) {
      const open = board.flatMap((now, index) =>
        // 同じマスは続けない
        now === 'plain' && index > 0 && index < GOAL && fits(square, index) && board[index - 1] !== square && board[index + 1] !== square
          ? [index]
          : [],
      )
      board[open[Math.floor(random() * open.length)]] = square
    }
  }
  return board
}

export const createGame = (random: () => number): Game => ({
  board: createBoard(random),
  positions: Array(PLAYERS).fill(0),
  resting: Array(PLAYERS).fill(false),
  turn: YOU,
  dice: null,
  rolls: 0,
})

/** ゴールした人。まだなら -1。 */
export const winnerOf = ({ positions }: Game) => positions.indexOf(GOAL)

export function roll(game: Game, random: () => number): Game {
  if (game.dice || winnerOf(game) >= 0) return game
  const die = () => Math.floor(random() * 6) + 1
  return { ...game, dice: [die(), die()], rolls: game.rolls + (game.turn === YOU ? 1 : 0) }
}

/** 選べる進む数。ゾロ目なら、両方を足した数も選べる。 */
export function optionsOf({ dice }: Game): number[] {
  if (!dice) return []
  return dice[0] === dice[1] ? [dice[0], dice[0] * 2] : [...dice]
}

/** ゴールは、ちょうどの数でなくてもよい。 */
export const landingOf = ({ positions, turn }: Game, steps: number) => Math.min(positions[turn] + steps, GOAL)

/** いちばん前にいる、自分より前の相手。いなければ -1。 */
function leaderAhead(positions: readonly number[], player: number, at: number): number {
  const others = positions.map((position, i) => (i === player ? -1 : position))
  const front = Math.max(...others)
  return front > at ? others.indexOf(front) : -1
}

export type Move = {
  game: Game
  player: number
  from: number
  /** サイコロで止まったマス。 */
  landed: number
  square: Square
  /** 入れ替わった相手。いなければ -1。 */
  swapped: number
  /** 次の番までに、休みで飛ばされた人。 */
  skipped: number[]
}

/** 選んだ数だけ進み、止まったマスの出来事を済ませて、次の番にする。動いた先のマスでは、何も起きない。 */
export function move(game: Game, steps: number): Move {
  if (!optionsOf(game).includes(steps)) throw new Error(`${steps} は選べません`)
  const { board, turn: player } = game
  const from = game.positions[player]
  const landed = landingOf(game, steps)
  const square = board[landed]
  const positions = [...game.positions]
  const resting = [...game.resting]
  let swapped = -1

  positions[player] = landed
  if (square === 'swap') {
    swapped = leaderAhead(positions, player, landed)
    if (swapped >= 0) [positions[player], positions[swapped]] = [positions[swapped], landed]
  } else if (square === 'pit') positions[player] = 0
  else if (square === 'rest') resting[player] = true
  else if (square !== 'plain' && square !== 'again') positions[player] = Math.max(0, Math.min(GOAL, landed + Number(square)))

  const skipped: number[] = []
  let turn = player
  if (square !== 'again' && positions[player] !== GOAL) {
    turn = (turn + 1) % PLAYERS
    while (resting[turn]) {
      resting[turn] = false
      skipped.push(turn)
      turn = (turn + 1) % PLAYERS
    }
  }
  return { game: { ...game, positions, resting, turn, dice: null }, player, from, landed, square, swapped, skipped }
}

/** コンピューターが、よく考えずに選ぶ割合。たまに落とし穴にも落ちる。 */
const CARELESS = 0.25

/** 止まったあとにいちばん有利になる数を選ぶ。 */
export function bestSteps(game: Game): number {
  const value = (steps: number) => {
    const { game: after, player, square, swapped } = move(game, steps)
    const at = after.positions[player]
    if (at === GOAL) return 1000
    // 入れ替えは、相手が下がる分も得になる
    return at + (square === 'again' ? 4 : square === 'rest' ? -4 : swapped >= 0 ? 2 : 0)
  }
  return optionsOf(game).reduce((best, steps) => (value(steps) > value(best) ? steps : best))
}

export function chooseSteps(game: Game, random: () => number): number {
  const options = optionsOf(game)
  return random() < CARELESS ? options[Math.floor(random() * options.length)] : bestSteps(game)
}

/** 記録にする数。勝ったら振った回数、負けたら、ゴールまでの残りをマイナスにする。 */
export const scoreOf = (game: Game) => (winnerOf(game) === YOU ? game.rolls : game.positions[YOU] - GOAL)

export const formatGame = (game: Game) => JSON.stringify(game)

/** 保存した文字列をゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const { board, positions, resting, turn, dice, rolls } = JSON.parse(saved ?? '') as Game
    const within = (value: unknown, min: number, max: number) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max
    const valid =
      board.length === GOAL + 1 &&
      board.every((square) => square === 'plain' || Object.hasOwn(COUNTS, square)) &&
      positions.length === PLAYERS &&
      positions.every((position) => within(position, 0, GOAL)) &&
      resting.length === PLAYERS &&
      resting.every((rest) => typeof rest === 'boolean') &&
      within(turn, 0, PLAYERS - 1) &&
      (dice === null || (dice.length === 2 && dice.every((die) => within(die, 1, 6)))) &&
      within(rolls, 0, Number.MAX_SAFE_INTEGER)
    return valid ? { board, positions, resting, turn, dice, rolls } : null
  } catch {
    return null
  }
}
