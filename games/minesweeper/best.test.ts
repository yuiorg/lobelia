import { expect, it } from 'vitest'
import { isFaster, parseBest } from './best.ts'

it('保存した時間を読み、壊れた値は記録なしとして扱う', () => {
  expect(parseBest('12345.6')).toBe(12345.6)
  for (const saved of [null, '', '0', '-5', 'abc', 'Infinity']) expect(parseBest(saved)).toBeNull()
})

it('初めての記録と、今までより速い記録だけを新しい最短とする', () => {
  expect(isFaster(5000, null)).toBe(true)
  expect(isFaster(4999, 5000)).toBe(true)
  expect(isFaster(5000, 5000)).toBe(false)
})
