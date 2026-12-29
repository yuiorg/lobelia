import { expect, it } from 'vitest'
import { bestKey, parseBest } from './best.ts'
import { SPEEDS } from './score.ts'
import type { Speed } from './score.ts'
import { STAGES } from './stages.ts'
import type { Stage } from './stages.ts'

it('保存した最高得点を読み、なかったり壊れていたりしたら 0 にする', () => {
  expect(parseBest('120')).toBe(120)
  for (const saved of [null, '', 'abc', '-10', '1.5', 'Infinity']) expect(parseBest(saved)).toBe(0)
})

it('速さと面の組み合わせごとに、別の場所へ保存する', () => {
  const speeds = Object.keys(SPEEDS) as Speed[]
  const stages = Object.keys(STAGES) as Stage[]
  const keys = speeds.flatMap((speed) => stages.map((stage) => bestKey(speed, stage)))
  expect(new Set(keys).size).toBe(speeds.length * stages.length)
})
