import { describe, expect, it } from 'vitest'
import { burst, comboBonus, confetti, isMilestone, moveSparks, tierOf, totalBonus } from './combo.ts'
import { seededRandom } from '../../src/random.ts'

const random = seededRandom()

describe('コンボ', () => {
  it('ボーナスは2つ目から増え、100 点で止まる', () => {
    expect([0, 1, 2, 3, 11, 30].map(comboBonus)).toEqual([0, 0, 10, 20, 100, 100])
    expect([0, 1, 2, 4, 12].map(totalBonus)).toEqual([0, 0, 10, 60, 650])
  })

  it('増えるほど演出の段階が上がり、下がることはない', () => {
    const tiers = Array.from({ length: 30 }, (_, combo) => tierOf(combo))
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
    expect(new Set(tiers)).toEqual(new Set([0, 1, 2, 3, 4]))
  })

  it('5 の倍数だけが節目になる', () => {
    expect([0, 1, 4, 5, 6, 10, 15].filter(isMilestone)).toEqual([5, 10, 15])
  })

  it('火花は段階が上がるほど増える。コンボでなければ出ない', () => {
    const counts = ([0, 1, 2, 3, 4] as const).map((tier) => burst(0, 0, tier, random).length)
    expect(counts[0]).toBe(0)
    expect(counts).toEqual([...new Set(counts)].sort((a, b) => a - b))
  })

  it('火花も紙ふぶきも、2秒たてば全部消える', () => {
    let sparks = [...burst(100, 100, 4, random), ...confetti(random)]
    for (let i = 0; i < 120; i++) sparks = moveSparks(sparks, 1 / 60)
    expect(sparks).toEqual([])
  })
})
