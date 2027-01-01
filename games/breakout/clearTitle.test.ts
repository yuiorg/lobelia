import { expect, it } from 'vitest'
import { letterScale } from './clearTitle.ts'

it('文字は左から順に出て、どれも1秒以内に元の大きさに落ち着く', () => {
  expect(letterScale(0, 0)).toBeCloseTo(0)
  expect(letterScale(0.1, 0)).toBeGreaterThan(letterScale(0.1, 1))
  for (let i = 0; i < 6; i++) expect(letterScale(1, i)).toBe(1)
})
