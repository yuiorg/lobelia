import { expect, it } from 'vitest'
import { MAX_SPARKS, addEffects, advanceEffects, createEffects } from './effects.ts'

it('火花と輪は、しばらくすると消える', () => {
  const effects = createEffects()
  addEffects(effects, { type: 'kill', kind: 'scout', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks.length).toBeGreaterThan(0)
  expect(effects.waves).toHaveLength(1)
  advanceEffects(effects, 1)
  expect(effects).toEqual(createEffects())
})

it('ボムは、爆発の範囲まで光を広げ、消えた弾を弾けさせる', () => {
  const effects = createEffects()
  addEffects(effects, { type: 'bombed', x: 100, y: 500, reach: 95, bullets: [{ x: 30, y: 30 }] }, () => 0.5)
  expect(effects.blasts).toMatchObject([{ x: 100, y: 500, reach: 95 }])
  expect(effects.sparks.some(({ x, y }) => x === 30 && y === 30)).toBe(true)
  advanceEffects(effects, 1)
  expect(effects).toEqual(createEffects())
})

it('一度に多くの敵を倒しても、火花は決まった数より増えない', () => {
  const effects = createEffects()
  for (let i = 0; i < 50; i++) addEffects(effects, { type: 'kill', kind: 'heavy', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks).toHaveLength(MAX_SPARKS)
})

it('残りが増えたときだけ、機体の絵を浮かべ、しばらくすると消す', () => {
  const effects = createEffects()
  addEffects(effects, { type: 'power', x: 100, y: 500 }, () => 0.5)
  expect(effects.gains).toEqual([])
  addEffects(effects, { type: 'life', x: 100, y: 500 }, () => 0.5)
  expect(effects.gains).toHaveLength(1)
  advanceEffects(effects, 1.3)
  expect(effects).toEqual(createEffects())
})
