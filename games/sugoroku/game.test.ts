import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { GOAL, YOU, bestSteps, chooseSteps, createBoard, createGame, formatGame, landingOf, move, optionsOf, parseGame, roll, scoreOf, winnerOf } from './game.ts'
import type { Game, Square } from './game.ts'

/** 何も起きない盤面に、指定したマスだけを置く。 */
function gameWith(squares: Record<number, Square>, changes: Partial<Game> = {}): Game {
  const board = Array.from({ length: GOAL + 1 }, (_, i): Square => squares[i] ?? 'plain')
  return { ...createGame(() => 0), board, positions: [5, 10, 15], dice: [1, 2], ...changes }
}

it('盤面は毎回変わり、どのマスも決めた数だけ、置いてよい所にある', () => {
  const random = seededRandom()
  const boards = Array.from({ length: 300 }, () => createBoard(random))
  expect(new Set(boards.map(String)).size).toBe(300)
  for (const board of boards) {
    expect(board).toHaveLength(GOAL + 1)
    expect([board[0], board[1], board[2], board[GOAL]]).toEqual(Array(4).fill('plain'))
    expect(board.filter((square) => square !== 'plain')).toHaveLength(19)
    expect(board.filter((square) => square === 'pit')).toHaveLength(1)
    board.forEach((square, i) => square !== 'plain' && expect(board[i + 1]).not.toBe(square))
  }
})

it('違う目ならどちらかを、ゾロ目なら足した数も選べる', () => {
  expect(optionsOf(gameWith({}, { dice: [3, 5] }))).toEqual([3, 5])
  expect(optionsOf(gameWith({}, { dice: [4, 4] }))).toEqual([4, 8])
  expect(optionsOf(gameWith({}, { dice: null }))).toEqual([])
  expect(() => move(gameWith({}), 3)).toThrow()
})

it('何もないマスでは進むだけで、次の人の番になる', () => {
  expect(move(gameWith({}), 2)).toMatchObject({ landed: 7, skipped: [], game: { positions: [7, 10, 15], turn: 1, dice: null } })
})

it('進む、戻る、落とし穴。動いた先のマスでは何も起きない', () => {
  const squares = { 6: '+3', 7: '-2', 9: 'pit' } as const
  expect(move(gameWith(squares), 1).game.positions[YOU]).toBe(9)
  expect(move(gameWith(squares), 2).game.positions[YOU]).toBe(5)
  expect(move(gameWith({ 7: 'pit' }), 2).game.positions[YOU]).toBe(0)
})

it('もう1回のマスでは、同じ人の番が続く', () => {
  expect(move(gameWith({ 6: 'again' }), 1).game.turn).toBe(YOU)
})

it('休みのマスでは、次の番が1回だけ飛ばされる', () => {
  let game = move(gameWith({ 6: 'rest' }), 1).game
  expect(game).toMatchObject({ turn: 1, resting: [true, false, false] })
  game = move({ ...game, dice: [1, 2] }, 1).game
  const last = move({ ...game, dice: [1, 2] }, 1)
  expect(last.skipped).toEqual([YOU])
  expect(last.game).toMatchObject({ turn: 1, resting: [false, false, false] })
  // 3人とも休みになったら、みんな1回ずつ飛ばす
  expect(move(gameWith({ 6: 'rest' }, { resting: [false, true, true] }), 1)).toMatchObject({ skipped: [1, 2, 0], game: { turn: 1 } })
})

it('入れ替わりのマスでは、先頭の相手と入れ替わる。自分が先頭なら、そのまま', () => {
  expect(move(gameWith({ 6: 'swap' }), 1)).toMatchObject({ swapped: 2, game: { positions: [15, 10, 6] } })
  expect(move(gameWith({ 21: 'swap' }, { positions: [20, 10, 15] }), 1)).toMatchObject({ swapped: -1, game: { positions: [21, 10, 15] } })
})

it('ゴールは通り過ぎる目でもよく、そこで終わる', () => {
  const game = gameWith({}, { positions: [GOAL - 2, 10, 15], dice: [6, 1], rolls: 9 })
  expect(landingOf(game, 6)).toBe(GOAL)
  const { game: after } = move(game, 6)
  expect(winnerOf(after)).toBe(YOU)
  expect(scoreOf(after)).toBe(9)
  expect(roll(after, () => 0)).toBe(after)
  expect(scoreOf({ ...after, positions: [30, GOAL, 15] })).toBe(-4)
})

it('保存した文字列から続きに戻せ、壊れていたら読まない', () => {
  const game = roll(createGame(seededRandom()), seededRandom())
  expect(parseGame(formatGame(game))).toEqual(game)
  const broken = [{ board: [] }, { board: game.board.with(3, 'toString' as Square) }, { positions: [0, 0, 99] }, { turn: 3 }, { dice: [0, 7] }, { resting: [0, 0, 0] }, { rolls: -1 }]
  for (const change of broken) expect(parseGame(JSON.stringify({ ...game, ...change }))).toBeNull()
  for (const text of [null, '', '{', 'null']) expect(parseGame(text)).toBeNull()
})

it('よく考えて選ぶほど勝ちやすく、1回は短く終わる', () => {
  const random = seededRandom()
  const any = (game: Game) => optionsOf(game)[Math.floor(random() * 2)]
  const play = (pick: (game: Game) => number) => {
    let [wins, turns] = [0, 0]
    for (let i = 0; i < 2000; i++) {
      let game = createGame(random)
      for (; winnerOf(game) < 0; turns++) {
        game = roll(game, random)
        game = move(game, game.turn === YOU ? pick(game) : chooseSteps(game, random)).game
      }
      if (winnerOf(game) === YOU) wins++
    }
    return { rate: wins / 2000, turns: turns / 2000 }
  }
  const [best, big, careless] = [play(bestSteps), play((game) => Math.max(...optionsOf(game))), play(any)]
  expect(best.rate).toBeGreaterThan(0.38)
  expect(best.rate).toBeLessThan(0.52)
  expect(big.rate).toBeLessThan(best.rate - 0.1)
  expect(careless.rate).toBeLessThan(big.rate)
  expect(best.turns).toBeLessThan(25)
})
