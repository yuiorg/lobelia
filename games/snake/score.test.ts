import { describe, expect, it } from 'vitest'
import { FASTEST_STEP, SLOWEST_STEP, scoreOf, stepSecondsOf } from './score.ts'
import { createSnake, stepSnake } from './snake.ts'
import type { Snake } from './snake.ts'

/** エサを count 個食べたヘビ。 */
function fed(count: number): Snake {
  let snake = createSnake()
  for (let i = 0; i < count; i++) {
    const { x, y } = snake.cells[0]
    snake = stepSnake(snake, { x: x + 1, y })
  }
  return snake
}

describe('得点', () => {
  it('エサを1つ食べるごとに10点入る', () => {
    expect(scoreOf(fed(0))).toBe(0)
    expect(scoreOf(fed(1))).toBe(10)
    expect(scoreOf(fed(7))).toBe(70)
  })

  it('食べずに進んでも増えない', () => {
    expect(scoreOf(stepSnake(fed(2)))).toBe(20)
  })
})

describe('速さ', () => {
  it('食べるたびに、1マス進む時間が短くなる', () => {
    expect(stepSecondsOf(fed(0))).toBe(SLOWEST_STEP)
    for (let count = 1; count <= 20; count++) {
      expect(stepSecondsOf(fed(count))).toBeLessThan(stepSecondsOf(fed(count - 1)))
    }
  })

  it('いちばん速いときの時間より短くはならない', () => {
    expect(stepSecondsOf(fed(100))).toBe(FASTEST_STEP)
  })
})
