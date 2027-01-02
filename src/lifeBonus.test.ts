import { describe, expect, it } from 'vitest'
import { bonusNotes, lifeBonusAt, resultAt } from './lifeBonus.ts'
import { checkSounds } from './soundCheck.ts'

describe('全面クリアのあと', () => {
  it('残りが1つずつ得点に変わり、合計を見せてから、結果の画面に移る', () => {
    const parts: string[] = []
    let counted = 0
    for (let seconds = 0; seconds < 10; seconds += 0.02) {
      const ending = lifeBonusAt([500, 500, 500, 500], seconds)
      if (parts.at(-1) !== ending.part) parts.push(ending.part)
      expect(ending.counted).toBeGreaterThanOrEqual(counted)
      expect(ending.launched - ending.arrived).toBe(ending.flights.length)
      counted = ending.counted
    }
    expect(parts).toEqual(['intro', 'bonus', 'total', 'result'])
    expect(counted).toBe(4 * 500)
  })

  it('残りが多くても、7秒以内に結果の画面が出る', () => {
    for (const lives of [1, 5, 20]) expect(resultAt(lives)).toBeLessThan(7)
  })
})

it('得点のちがう残りも、並べた順に足していく', () => {
  const values = [3000, 3000, 1000]
  const seen = new Set<number>()
  for (let seconds = 0; seconds < resultAt(3); seconds += 0.02) {
    const { gained, counted } = lifeBonusAt(values, seconds)
    expect(values.slice(0, gained.length)).toEqual(gained)
    seen.add(counted)
  }
  expect(Math.max(...seen)).toBe(7000)
  expect(lifeBonusAt(values, Infinity)).toMatchObject({ part: 'result', launched: 3, counted: 7000 })
})

it('ゲームオーバーのあとは、ボーナスなしで結果の画面に移る', () => {
  expect(lifeBonusAt([], 0.5)).toMatchObject({ part: 'intro', counted: 0 })
  expect(lifeBonusAt([], resultAt(0))).toMatchObject({ part: 'result', counted: 0, launched: 0 })
})

checkSounds(Object.fromEntries([1, 5, 12].map((count) => [`bonus ${count}`, bonusNotes(count)])))
