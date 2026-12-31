import { describe, expect, it } from 'vitest'
import { ITEM, dropItems } from './item.ts'
import { FIELD, PADDLE } from './paddle.ts'

const paddle = { x: 200, width: PADDLE.width }
const kind = 'wide'
const above = PADDLE.y - ITEM.height - 2

describe('dropItems', () => {
  it('まっすぐ下へ落ちる', () => {
    expect(dropItems([{ x: 50, y: 100, kind }], paddle, 0.5)).toEqual({
      items: [{ x: 50, y: 100 + ITEM.speed * 0.5, kind }],
      caught: [],
    })
  })

  it('バーに少しでも触れると取れる。触れなければ取れない', () => {
    const caughtAt = (x: number) => dropItems([{ x, y: above, kind }], paddle, 0.05).caught.length === 1
    expect(caughtAt(paddle.x - ITEM.width + 1)).toBe(true)
    expect(caughtAt(paddle.x + paddle.width - 1)).toBe(true)
    expect(caughtAt(paddle.x - ITEM.width)).toBe(false)
    expect(caughtAt(paddle.x + paddle.width)).toBe(false)
  })

  it('取ったものだけがなくなり、ほかは落ち続ける', () => {
    const { items } = dropItems([{ x: 220, y: above, kind }, { x: 50, y: 100, kind }], paddle, 0.05)
    expect(items).toHaveLength(1)
    expect(items[0].x).toBe(50)
  })

  it('画面の下へ出ると消える', () => {
    expect(dropItems([{ x: 50, y: FIELD.height - 1, kind }], paddle, 0.05)).toEqual({ items: [], caught: [] })
  })
})
