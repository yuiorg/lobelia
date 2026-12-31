import { describe, expect, it } from 'vitest'
import { LEVELS } from './levels.ts'
import { floorOf, isCleared, parseLevel } from './rules.ts'
import { solve } from './solver.ts'

describe.each(LEVELS.map((level, i) => ({ ...level, number: i + 1 })))('$number面', ({ rows, fewest }) => {
  const level = parseLevel(rows)

  it('人が1人で、荷物と置き場の数が同じで、まだクリアしていない', () => {
    expect(rows.join('').match(/[@+]/g)).toHaveLength(1)
    expect(level.start.boxes).toHaveLength(level.goals.length)
    expect(isCleared(level, level.start)).toBe(false)
  })

  it('壁で囲まれていて、荷物と置き場はその中にある', () => {
    const floor = floorOf(level)
    for (const cell of floor) {
      const x = cell % level.width
      expect(x > 0 && x < level.width - 1 && cell >= level.width && cell < level.width * (level.height - 1)).toBe(true)
    }
    expect(floor).toEqual(expect.arrayContaining([...level.goals, ...level.start.boxes]))
  })

  it('スマホの幅でも、マスを指で押せる大きさに収まる', () => {
    expect(level.width).toBeLessThanOrEqual(9)
    expect(level.height).toBeLessThanOrEqual(9)
  })

  it('解けて、最短の手数が正しい', () => {
    expect(solve(level)).toHaveLength(fewest)
  })
})

it('同じ面が2つない', () => {
  expect(new Set(LEVELS.map(({ rows }) => rows.join('\n'))).size).toBe(LEVELS.length)
})

it('id が重なっていない', () => {
  expect(new Set(LEVELS.map(({ id }) => id)).size).toBe(LEVELS.length)
})
