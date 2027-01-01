import { describe, expect, it } from 'vitest'
import { endingAt, rankText, resultAt } from './ending.ts'
import { BONUS_PER_LIFE } from './game.ts'

describe('全面クリアのあと', () => {
  it('ボールが1個ずつ得点に変わり、合計を見せてから、結果の画面に移る', () => {
    const parts: string[] = []
    let counted = 0
    for (let seconds = 0; seconds < 10; seconds += 0.02) {
      const ending = endingAt(4, seconds)
      if (parts.at(-1) !== ending.part) parts.push(ending.part)
      expect(ending.counted).toBeGreaterThanOrEqual(counted)
      expect(ending.launched - ending.arrived).toBe(ending.flights.length)
      counted = ending.counted
    }
    expect(parts).toEqual(['intro', 'bonus', 'total', 'result'])
    expect(counted).toBe(4 * BONUS_PER_LIFE)
  })

  it('ボールが多くても、7秒以内に結果の画面が出る', () => {
    for (const balls of [1, 5, 20]) expect(resultAt(balls)).toBeLessThan(7)
  })

  it('結果の画面が出た直後は、まだ次へ進めない', () => {
    expect(endingAt(3, resultAt(3))).toMatchObject({ part: 'result', counted: 3 * BONUS_PER_LIFE, ready: false })
    expect(endingAt(3, resultAt(3) + 1).ready).toBe(true)
  })
})

it('ゲームオーバーのあとは、ボーナスなしで結果の画面に移る', () => {
  expect(endingAt(0, 0.5)).toMatchObject({ part: 'intro', counted: 0 })
  expect(endingAt(0, resultAt(0))).toMatchObject({ part: 'result', counted: 0, launched: 0 })
})

it('今回の順位を読み上げる文にする', () => {
  expect([0, 1, 2, -1].map(rankText)).toEqual(['新記録！', '2位', '3位', '3位までに入らず'])
})
