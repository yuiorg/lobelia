import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { LIMIT_MS, createGame, isOver, nextKey, press, summarize, tick, wordOf } from './game.ts'
import type { Game } from './game.ts'
import { WORDS } from './words.ts'

const start = (...kana: string[]) =>
  createGame(
    kana.map((kana) => ({ text: kana, kana })),
    () => 0.99, // 並べ替えない
  )
const type = (game: Game, keys: string) => [...keys].reduce((game, key) => press(game, key).game, game)

it('お題を打ち切ると、かなの数だけ点が入り、次のお題に進む', () => {
  const before = type(start('ねこ', 'いぬ'), 'nek')
  expect(before).toMatchObject({ score: 0, index: 0 })
  expect(press(before, 'o')).toMatchObject({ result: 'clear', gained: 40, clean: true })
  const after = type(before, 'o')
  expect(after).toMatchObject({ score: 40, cleared: 1, keys: 4, misses: 0 })
  expect(wordOf(after).kana).toBe('いぬ')
})

it('まちがえると先へ進まず、そのお題の点は2倍にならない', () => {
  const missed = press(start('ねこ', 'いぬ'), 'x')
  expect(missed.result).toBe('miss')
  expect(nextKey(missed.game)).toBe('n')
  const game = type(missed.game, 'neko')
  expect(game).toMatchObject({ score: 20, misses: 1 })
  // 次のお題からは、また2倍になる
  expect(type(game, 'inu').score).toBe(60)
})

it('打ち方によって、点は変わらない', () => {
  expect(type(start('しゃしん', 'いぬ'), 'shashinn').score).toBe(type(start('しゃしん', 'いぬ'), 'syasinn').score)
})

it('最後のお題まで打ったら、はじめに戻る', () => {
  expect(wordOf(type(start('ねこ', 'いぬ'), 'nekoinu')).kana).toBe('ねこ')
})

it('時間がなくなると終わり、打っても変わらない', () => {
  const almost = tick(start('ねこ'), LIMIT_MS - 1)
  expect(isOver(almost)).toBe(false)
  const over = tick(almost, 50)
  expect(over.remaining).toBe(0)
  expect(isOver(over)).toBe(true)
  expect(press(over, 'n').game).toBe(over)
})

it('速さ、正確さ、まちがえやすいキーをまとめる', () => {
  expect(summarize(start('ねこ'))).toEqual({ perSecond: '0.0', accuracy: 0, weak: [] })
  const game = type(start('ねこ', 'いぬ'), 'nzzekzoi')
  expect(summarize(game)).toEqual({ perSecond: '0.1', accuracy: 62, weak: ['e', 'o'] })
  expect(summarize({ ...game, keys: 999, misses: 1 }).accuracy).toBe(99)
})

it('お題は、抜けたり重なったりせずに並べ替えられる', () => {
  const { words } = createGame(WORDS.easy, seededRandom())
  expect(words).not.toEqual(WORDS.easy)
  expect(new Set(words)).toEqual(new Set(WORDS.easy))
})

it('フリックでも、同じ点が入り、まちがえたかなが残る', () => {
  const words = [{ text: '学校', kana: 'がっこう' }]
  let game = createGame(words, Math.random, 'flick')
  expect(nextKey(game)).toBe('か')
  game = press(game, 'さ').game
  for (const input of ['か', '小゛゜', 'つ', '小゛゜', 'こ', 'う']) game = press(game, input).game
  expect(game).toMatchObject({ score: 40, keys: 6, misses: 1, missed: { か: 1 } })
  for (const input of ['か', '゛', 'つ', '小', 'こ', 'う']) game = press(game, input).game
  expect(game.score).toBe(120)
})
