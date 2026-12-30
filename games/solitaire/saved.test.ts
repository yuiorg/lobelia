import { expect, it } from 'vitest'
import { createGame, play, tableOf, undo } from './game.ts'
import type { Game } from './game.ts'
import { formatGame, parseGame } from './saved.ts'

const cards = Array.from({ length: 52 }, (_, i) => i)
/** 山札を2回めくったところ。 */
const game = play(play(createGame(cards, 3), 'draw')!, 'draw')!

it('1手戻すと、ひとつ前の場になる。はじめより前には戻らない', () => {
  const back = undo(game)!
  expect(back).toEqual(play(createGame(cards, 3), 'draw'))
  expect(undo(undo(back)! as Game)).toBeNull()
  expect(play(game, { from: 1, count: 1, to: 2 }), 'ルールに合わない操作は受け付けない').toBeNull()
})

it('保存して読み込むと、戻せる操作も含めて同じゲームになる', () => {
  const saved = parseGame(formatGame({ game, elapsed: 1234 }), 3)!
  expect(saved).toEqual({ game, elapsed: 1234 })
  expect(tableOf(saved.game).piles[1]).toHaveLength(6)
})

it.each([
  null,
  '',
  '{}',
  'null',
  JSON.stringify({ cards: cards.slice(1), moves: [], elapsed: 0 }),
  JSON.stringify({ cards: [0, ...cards.slice(0, 51)], moves: [], elapsed: 0 }),
  JSON.stringify({ cards, moves: [[1, 1, 2]], elapsed: 0 }),
  JSON.stringify({ cards, moves: [null], elapsed: 0 }),
  JSON.stringify({ cards, moves: [], elapsed: -1 }),
])('ないか壊れた保存は読まない: %s', (saved) => {
  expect(parseGame(saved, 3)).toBeNull()
})
