import { expect, it } from 'vitest'
import { MAX_SPARKS, addEffects, advanceEffects, createEffects } from './effects.ts'

it('火花と輪は、しばらくすると消える', () => {
  const effects = createEffects()
  addEffects(effects, { type: 'kill', kind: 'scout', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks.length).toBeGreaterThan(0)
  expect(effects.waves).toHaveLength(1)
  advanceEffects(effects, 1)
  expect(effects).toEqual({ sparks: [], waves: [] })
})

it('一度に多くの敵を倒しても、火花は決まった数より増えない', () => {
  const effects = createEffects()
  for (let i = 0; i < 50; i++) addEffects(effects, { type: 'kill', kind: 'heavy', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks).toHaveLength(MAX_SPARKS)
})
