import { expect, it } from 'vitest'
import { parseBest } from './best.ts'

it('保存した最高得点を読み、なかったり壊れていたりしたら 0 にする', () => {
  expect(parseBest('120')).toBe(120)
  for (const saved of [null, '', 'abc', '-10', '1.5', 'Infinity']) expect(parseBest(saved)).toBe(0)
})
