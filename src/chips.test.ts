import { expect, it } from 'vitest'
import { chipPile, chipStack, chipsFor, pileOf } from './chips.ts'

it('額に合わせて、大きいチップから使う', () => {
  expect(chipsFor(680)).toEqual([
    { value: 500, count: 1 },
    { value: 100, count: 1 },
    { value: 50, count: 1 },
    { value: 10, count: 3 },
  ])
  expect(chipsFor(0)).toEqual([])
})

it('多くても、山は高くなりすぎない', () => {
  expect(chipStack(100_000).match(/<svg/g)).toHaveLength(6)
})

it('持っているチップは、くずしても合計が合い、増えるほど枚数か額面が増える', () => {
  expect(pileOf(1000)).toEqual([
    { value: 500, count: 1 },
    { value: 100, count: 4 },
    { value: 50, count: 1 },
    { value: 10, count: 5 },
  ])
  for (let amount = 0; amount <= 30_000; amount += 10) {
    const pile = pileOf(amount)
    expect(pile.reduce((sum, { value, count }) => sum + value * count, 0)).toBe(amount)
    if (amount < 10_000) expect(pile.length).toBeLessThanOrEqual(5)
  }
  expect(chipPile(0)).not.toContain('<svg')
})
