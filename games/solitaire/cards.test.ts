import { expect, it } from 'vitest'
import { cardName, isRed, rankLabel, shuffle, suitMark } from './cards.ts'

it('52枚が1枚ずつそろい、乱数によって順番が変わる', () => {
  const cards = shuffle(() => 0)
  expect(new Set(cards).size).toBe(52)
  expect(cards).not.toEqual(shuffle(() => 0.5))
})

it('番号からカードの名前と色がわかる', () => {
  expect([0, 13, 38, 51].map(cardName)).toEqual(['スペードのA', 'ハートのA', 'クラブのK', 'ダイヤのK'])
  expect([0, 13, 26, 39].map(isRed)).toEqual([false, true, false, true])
  expect(rankLabel(9)).toBe('10')
  expect(suitMark(1), '絵文字にしない印が付く').toBe('♥\uFE0E')
})
