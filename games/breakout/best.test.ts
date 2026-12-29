import { describe, expect, it } from 'vitest'
import { createBest, isNewBest, updateBest } from './best.ts'

describe('最高得点', () => {
  it('保存した値から始まる。なければ、または読めなければ 0 点にする', () => {
    expect(createBest('1200').best).toBe(1200)
    for (const saved of [null, '', 'abc', '-10', '1.5', 'Infinity']) expect(createBest(saved).best).toBe(0)
  })

  it('超えるまでは変わらず、超えたら得点と一緒に上がる', () => {
    let best = updateBest(createBest('100'), 0, 100)
    expect(best.best).toBe(100)
    expect(isNewBest(best)).toBe(false)
    best = updateBest(best, 100, 130)
    expect(best.best).toBe(130)
    expect(isNewBest(best)).toBe(true)
  })

  it('最初からやり直すと、最高得点は残り、更新の印は消える', () => {
    const best = updateBest(updateBest(createBest('100'), 0, 130), 130, 0)
    expect(best.best).toBe(130)
    expect(isNewBest(best)).toBe(false)
  })
})
