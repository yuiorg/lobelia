import { describe, expect, it } from 'vitest'
import { createBest, updateBest } from './best.ts'

describe('最高得点', () => {
  it('保存した値から始まる。なければ、または読めなければ 0 点にする', () => {
    expect(createBest('1200').best).toBe(1200)
    for (const saved of [null, '', 'abc', '-10', '1.5', 'Infinity']) expect(createBest(saved).best).toBe(0)
  })

  it('超えるまでは変わらず、超えたら得点と一緒に上がる', () => {
    let best = updateBest(createBest('100'), 0, 100)
    expect(best.best).toBe(100)
    best = updateBest(best, 100, 130)
    expect(best.best).toBe(130)
  })

  it('最初からやり直すと、最高得点は残り、それが新しい基準になる', () => {
    const best = updateBest(updateBest(createBest('100'), 0, 130), 130, 0)
    expect(best).toEqual({ best: 130, before: 130 })
  })
})
