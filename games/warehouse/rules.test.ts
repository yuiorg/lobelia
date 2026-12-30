import { describe, expect, it } from 'vitest'
import { floorOf, isCleared, parseLevel, step, walkTo } from './rules.ts'
import type { State } from './rules.ts'

const cell = (x: number, y: number) => y * 7 + x
const level = parseLevel([
  '#######', //
  '#@$ $.#',
  '#   # #',
  '#.  * #',
  '#######',
])

describe('面を読み込む', () => {
  it('壁、置き場、荷物、人の場所がわかる', () => {
    expect(level).toMatchObject({ width: 7, height: 5 })
    expect(level.goals).toEqual([cell(5, 1), cell(1, 3), cell(4, 3)])
    expect(level.start).toEqual({ player: cell(1, 1), boxes: [cell(2, 1), cell(4, 1), cell(4, 3)] })
  })

  it('置き場にいる人も読み込める', () => {
    const { start, goals } = parseLevel(['####', '#+$#', '####'])
    expect(start.player).toBe(5)
    expect(goals).toEqual([5])
  })

  it('短い行の右側は、面の外として空ける', () => {
    const small = parseLevel(['####', '#@ #', '# ###', '#  .#', '#####'])
    expect(small.width).toBe(5)
    expect(floorOf(small)).not.toContain(4)
    expect(floorOf(small)).toHaveLength(6)
  })
})

describe('動く', () => {
  it('空いているマスへ歩く', () => {
    expect(step(level, level.start, 'down')).toEqual({ ...level.start, player: cell(1, 2) })
  })

  it('壁へは動けない', () => {
    expect(step(level, level.start, 'up')).toBeNull()
  })

  it('荷物を押すと、荷物も1マス動き、並び順は変わらない', () => {
    const next = step(level, level.start, 'right')
    expect(next).toEqual({ player: cell(2, 1), boxes: [cell(3, 1), cell(4, 1), cell(4, 3)] })
  })

  it('荷物の先に別の荷物があると押せない', () => {
    const next = step(level, level.start, 'right')!
    expect(step(level, next, 'right')).toBeNull()
  })

  it('荷物の先が壁だと押せない', () => {
    const state: State = { player: cell(3, 1), boxes: [cell(5, 1)] }
    const beside = step(level, { ...state, player: cell(4, 1) }, 'right')
    expect(beside).toBeNull()
  })
})

it('すべての置き場に荷物があるとクリアになる', () => {
  expect(isCleared(level, level.start)).toBe(false)
  expect(isCleared(level, { player: 0, boxes: level.goals.toReversed() })).toBe(true)
})

describe('離れたマスまで歩く', () => {
  it('荷物をよけて、いちばん短い道で行く', () => {
    const path = walkTo(level, level.start, cell(3, 1))!
    expect(path).toHaveLength(4)
    const end = path.reduce((state, direction) => step(level, state, direction)!, level.start)
    expect(end).toEqual({ ...level.start, player: cell(3, 1) })
  })

  it('今いるマスなら動かない', () => {
    expect(walkTo(level, level.start, cell(1, 1))).toEqual([])
  })

  it('荷物でふさがれているマス、荷物のあるマス、壁へは行けない', () => {
    for (const to of [cell(5, 2), cell(2, 1), cell(0, 0)]) expect(walkTo(level, level.start, to)).toBeNull()
  })
})
