import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import type { Direction } from '../../src/swipe.ts'
import { createGame, play, undo } from './game.ts'
import type { Game } from './game.ts'

const DIRECTIONS: readonly Direction[] = ['left', 'down', 'right', 'up']
const start = () => createGame(4, seededRandom())
const playAll = (game: Game, count: number) =>
  Array.from({ length: count }, (_, i) => DIRECTIONS[i % 4]).reduce((game, direction) => play(game, direction)?.game ?? game, game)

it('最初の盤面まで、盤面も得点も1手ずつ戻り、戻した回数が増えていく', () => {
  const first = start()
  let game = playAll(first, 60)
  const { history } = game
  expect(game.score).toBeGreaterThan(0)
  for (let i = history.length - 1; i >= 0; i--) {
    game = undo(game)!
    expect(game).toMatchObject({ board: history[i].board, score: history[i].score, undos: history.length - i })
  }
  expect(game).toEqual({ ...first, undos: history.length })
  expect(undo(game)).toBeNull()
})

it('戻してから同じ向きに動かすと、同じ数字が同じ場所に出る', () => {
  let game = playAll(start(), 20)
  for (const direction of DIRECTIONS) {
    const played = play(game, direction)?.game
    if (!played) continue
    const back = undo(played)!
    expect(play(back, direction)!.game.board).toEqual(played.board)
    // 続きも変わらない
    expect(playAll(play(back, direction)!.game, 20).board).toEqual(playAll(played, 20).board)
    game = back
  }
})

it('新しく出る数字は、2がおよそ9割、4がおよそ1割になる', () => {
  let fours = 0
  let count = 0
  for (let seed = 0; seed < 100; seed++) {
    let game: Game = { ...start(), seed }
    for (const direction of [...DIRECTIONS, ...DIRECTIONS, ...DIRECTIONS, ...DIRECTIONS]) {
      const played = play(game, direction)
      if (!played) continue
      const added = played.game.board.tiles.at(-1)!
      count++
      if (added.value === 4) fours++
      game = played.game
    }
  }
  expect(fours / count).toBeGreaterThan(0.07)
  expect(fours / count).toBeLessThan(0.13)
})
