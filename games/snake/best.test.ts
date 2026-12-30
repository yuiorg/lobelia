import { expect, it } from 'vitest'
import { bestKey } from './best.ts'
import { SPEEDS } from './score.ts'
import type { Speed } from './score.ts'
import { STAGES } from './stages.ts'
import type { Stage } from './stages.ts'

it('速さと面の組み合わせごとに、別の場所へ保存する', () => {
  const speeds = Object.keys(SPEEDS) as Speed[]
  const stages = Object.keys(STAGES) as Stage[]
  const keys = speeds.flatMap((speed) => stages.map((stage) => bestKey(speed, stage)))
  expect(new Set(keys).size).toBe(speeds.length * stages.length)
})
