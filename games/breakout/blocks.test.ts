import { describe, expect, it } from 'vitest'
import { BLOCK, createBlocks } from './blocks.ts'
import { FIELD, PADDLE } from './paddle.ts'
import { STAGES } from './stages.ts'

it('# の場所にだけ並べ、下の段から 10 点ずつ増やす', () => {
  const blocks = createBlocks(['#.......', '.#......'])
  expect(blocks).toHaveLength(2)
  expect(blocks[1].x).toBeGreaterThan(blocks[0].x)
  expect(blocks[1].y).toBeGreaterThan(blocks[0].y)
  expect(blocks.map((block) => block.score)).toEqual([20, 10])
})

it('文字のブロックには、その文字のアイテムが入る', () => {
  expect(createBlocks(['#WM.PSL#']).map((block) => block.item)).toEqual([null, 'wide', 'multi', 'pierce', 'slow', 'life', null])
})

describe.each(STAGES.map((stage, i) => ({ ...stage, name: `${i + 1}面` })))('$name', ({ rows }) => {
  it('どの段も8列になっている', () => {
    for (const row of rows) expect(row).toMatch(/^[#.WMPSL]{8}$/)
  })

  it('画面の左右に余白があり、重ならず、バーから離れている', () => {
    const blocks = createBlocks(rows)
    const left = Math.min(...blocks.map((b) => b.x))
    const right = Math.max(...blocks.map((b) => b.x + BLOCK.width))
    expect(left).toBeGreaterThanOrEqual(16)
    expect(right).toBeLessThanOrEqual(FIELD.width - 16)
    expect(Math.max(...blocks.map((b) => b.y + BLOCK.height))).toBeLessThan(PADDLE.y - 200)
    for (const a of blocks) {
      for (const b of blocks) {
        if (a === b) continue
        expect(Math.abs(a.x - b.x) >= BLOCK.width || Math.abs(a.y - b.y) >= BLOCK.height).toBe(true)
      }
    }
  })
})
