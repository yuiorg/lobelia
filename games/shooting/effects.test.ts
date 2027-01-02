import { expect, it } from 'vitest'
import { MAX_SPARKS, addEffects, advanceEffects, createEffects, showBomb } from './effects.ts'

it('火花と輪は、しばらくすると消える', () => {
  const effects = createEffects()
  addEffects(effects, { type: 'kill', kind: 'scout', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks.length).toBeGreaterThan(0)
  expect(effects.waves).toHaveLength(1)
  advanceEffects(effects, 1)
  expect(effects).toEqual(createEffects())
})

it('ボムは、消えた弾を弾けさせ、絵と言葉を1秒ほど見せる', () => {
  const effects = createEffects()
  const event = { type: 'bombed', x: 100, y: 500, bullets: [{ x: 30, y: 30 }] } as const
  addEffects(effects, event, () => 0.5)
  showBomb(effects, event)
  expect(effects.sparks.some(({ x, y }) => x === 30 && y === 30)).toBe(true)
  expect(effects.flash).toBe(1)
  advanceEffects(effects, 1)
  expect(effects.bomb).not.toBeNull()
  advanceEffects(effects, 1)
  expect(effects).toEqual(createEffects())
})

it('一度に多くの敵を倒しても、火花は決まった数より増えない', () => {
  const effects = createEffects()
  for (let i = 0; i < 50; i++) addEffects(effects, { type: 'kill', kind: 'heavy', x: 100, y: 100 }, () => 0.5)
  expect(effects.sparks).toHaveLength(MAX_SPARKS)
})
