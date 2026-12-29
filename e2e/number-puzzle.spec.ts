import type { Page } from '@playwright/test'
import { PHONE, centerOf, createFinger, expect, openGame, test } from './support.ts'

/** 動きがすべて終わるまでの時間。 */
const MOTION_MS = 300

/** 画面にある数字を、上の行から順に返す。 */
async function tiles(page: Page) {
  const all = await page.locator('.tile').evaluateAll((elements) =>
    (elements as HTMLElement[]).map((element) => ({
      value: Number(element.textContent),
      x: Number(element.style.getPropertyValue('--x')),
      y: Number(element.style.getPropertyValue('--y')),
    })),
  )
  return all.toSorted((a, b) => a.y - b.y || a.x - b.x)
}

const sum = (board: { value: number }[]) => board.reduce((total, { value }) => total + value, 0)

/** 合わさるまで動かし、合わさった直後（動きの途中）で止める。 */
async function moveUntilMerged(page: Page) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press(['ArrowLeft', 'ArrowDown'][i % 2])
    if ((await page.locator('.merged').count()) > 0) return
    await page.clock.runFor(MOTION_MS)
  }
  throw new Error('数字が合わさらなかった')
}

test.beforeEach(({ page }) => openGame(page, 'number-puzzle'))

test('矢印キーで端に寄り、新しい数字が1つ出る。はじめからやり直せる', async ({ page }) => {
  const start = await tiles(page)
  expect(start).toHaveLength(2)
  await page.keyboard.press('ArrowDown')
  await page.clock.runFor(MOTION_MS)
  const next = await tiles(page)
  expect(next.filter(({ y }) => y === 3).length).toBeGreaterThan(0)
  expect([2, 4]).toContain(sum(next) - sum(start))

  await page.getByRole('button', { name: 'はじめから' }).click()
  expect(await tiles(page)).toHaveLength(2)
})

test('同じ数字が合わさると、元の2つは消えて、2倍の数字が残る', async ({ page }) => {
  await moveUntilMerged(page)
  const merged = page.locator('.merged').first()
  const value = Number(await merged.textContent())
  const [x, y] = await merged.evaluate((element) => ['--x', '--y'].map((name) => Number(element.style.getPropertyValue(name))))
  const here = async () => (await tiles(page)).filter((tile) => tile.x === x && tile.y === y).map((tile) => tile.value)
  expect(await here(), '滑っている間は、元の2つもある').toEqual([value / 2, value / 2, value])
  // ふくらむ途中でも、マスの中央からずれない
  const offset = await merged.evaluate((element) => {
    const pop = element.getAnimations()[0]
    pop.pause()
    pop.currentTime = 176
    const centerX = (target: Element) => {
      const { left, width } = target.getBoundingClientRect()
      return left + width / 2
    }
    const cell = [...document.querySelectorAll<HTMLElement>('.cell')].find((cell) =>
      ['--x', '--y'].every((name) => cell.style.getPropertyValue(name) === (element as HTMLElement).style.getPropertyValue(name)),
    )!
    return Math.abs(centerX(element) - centerX(cell))
  })
  expect(offset).toBeLessThan(1)
  await page.clock.runFor(MOTION_MS)
  expect(await here()).toEqual([value])
})

test('数字は、元の場所から次の場所まで滑る', async ({ page }) => {
  const tile = page.locator('.tile').first()
  const before = (await tile.boundingBox())!
  // 途中の位置を確かめられるように、動き始めたところで止める
  const middle = await tile.evaluate((element) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
    const slide = element.getAnimations().find((animation) => animation instanceof CSSTransition)!
    slide.pause()
    slide.currentTime = 40
    const { top } = element.getBoundingClientRect()
    slide.finish()
    return top
  })
  const after = (await tile.boundingBox())!
  expect(middle).toBeGreaterThan(before.y)
  expect(middle).toBeLessThan(after.y)
})

test('滑っている途中で別の向きへ動かしても、斜めに進まない', async ({ page }) => {
  const lefts = await page.locator('.tile').first().evaluate((element) => {
    const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    press('ArrowRight')
    const column = () => element.getBoundingClientRect().left
    press('ArrowDown')
    const first = column()
    for (const animation of element.getAnimations()) animation.finish()
    return [first, column()]
  })
  expect(lefts[0]).toBeCloseTo(lefts[1], 1)
})

test('動いている途中で続けて操作しても、数字が重なって残らない', async ({ page }) => {
  for (let i = 0; i < 40; i++) await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'][i % 4])
  await page.clock.runFor(MOTION_MS)
  const board = await tiles(page)
  expect(new Set(board.map(({ x, y }) => `${x},${y}`)).size).toBe(board.length)
})

test.describe('動きを減らす設定', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('滑らずに、すぐ結果が出る', async ({ page }) => {
    await page.keyboard.press('ArrowDown')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  })
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('1回のスワイプで1回だけ動く', async ({ page }) => {
    const finger = await createFinger(page)
    const start = await tiles(page)
    await finger.swipe(await centerOf(page, '#board'), 0, 150)
    await page.clock.runFor(MOTION_MS)
    const next = await tiles(page)
    expect(next.filter(({ y }) => y === 3).length).toBeGreaterThan(0)
    expect([2, 4]).toContain(sum(next) - sum(start))
  })
})
