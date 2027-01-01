import { expect, it } from 'vitest'
import { chipStack, chipsFor } from './chips.ts'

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
