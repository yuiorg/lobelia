import type { Page } from '@playwright/test'
import { PHONE, centerOf, createFinger, drawn, drawnTexts, expect, hidePage, openGame, reload, test } from './support.ts'

/** 1マスの、画面を描くときの大きさ。 */
const CELL = 24

/** ヘビの頭があるマス。体の線は頭から描く。 */
async function head(page: Page) {
  const [x, y] = (await drawn(page, 'lineTo'))[0]
  return { x: Math.floor(x / CELL), y: Math.floor(y / CELL) }
}

const START = { x: 10, y: 10 }

test.beforeEach(({ page }) => openGame(page, 'snake'))

test('矢印キーで動き出して曲がり、エサを食べると得点が入り、最高得点が残る', async ({ page }) => {
  expect(await drawnTexts(page)).toContain('矢印キーでスタート')
  await page.clock.runFor(1000)
  expect(await head(page), '押すまでは動かない').toEqual(START)

  await page.keyboard.press('ArrowRight')
  await page.clock.runFor(1000)
  await expect(page.locator('#score')).toHaveText('得点 10')
  await expect(page.locator('#best')).toHaveText('最高 10')

  await page.keyboard.press('ArrowUp')
  await page.clock.runFor(400)
  expect((await head(page)).y).toBeLessThan(START.y)

  await reload(page)
  await expect(page.locator('#score')).toHaveText('得点 0')
  await expect(page.locator('#best')).toHaveText('最高 10')
})

test('壁に当たるとゲームオーバーになり、スペースキーでやり直せる', async ({ page }) => {
  await page.keyboard.press('ArrowUp')
  await page.clock.runFor(3000)
  expect(await drawnTexts(page)).toContain('ゲームオーバー')

  await page.keyboard.press('Space')
  await page.clock.runFor(50)
  expect(await drawnTexts(page)).toContain('矢印キーでスタート')
  expect(await head(page)).toEqual(START)
})

test('遊び方を開いている間は止まり、キーを押してもゲームは進まない', async ({ page }) => {
  await page.keyboard.press('ArrowRight')
  await page.clock.runFor(100)
  await page.locator('#help-button').click()
  await page.keyboard.press('ArrowLeft')
  await page.locator('#help h2').click()
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await drawnTexts(page)).toContain('一時停止中')
  await expect(page.locator('#help')).toBeVisible()

  await page.keyboard.press('Escape')
  await page.clock.runFor(100)
  expect(await drawnTexts(page), '閉じても、操作するまでは止まっている').toContain('一時停止中')
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await drawnTexts(page)).not.toContain('一時停止中')
})

test('スペースキーとボタンと、別のタブへ移ったときに、一時停止する', async ({ page }) => {
  const pause = page.locator('#pause')
  await expect(pause).toBeDisabled()
  await page.keyboard.press('ArrowUp')
  await page.clock.runFor(200)

  for (const stop of [() => page.keyboard.press('Space'), () => pause.click(), () => hidePage(page)]) {
    await stop()
    await page.clock.runFor(50)
    const stopped = await head(page)
    await page.clock.runFor(1000)
    expect(await head(page)).toEqual(stopped)
    expect(await drawnTexts(page)).toContain('一時停止中')
    await expect(pause).toHaveText('再開')

    await pause.click()
    await page.clock.runFor(200)
    expect(await head(page)).not.toEqual(stopped)
  }
})

test('速さと面を選べて、遊んでいる間は変えられない', async ({ page }) => {
  await page.getByText('はやい', { exact: true }).click()
  await page.getByText('柱', { exact: true }).click()
  await expect(page.locator('input:checked')).toHaveCount(2)
  await expect(page.locator('[value=fast]')).toBeChecked()
  await expect(page.locator('[value=pillars]')).toBeChecked()

  await page.keyboard.press('ArrowUp')
  await page.clock.runFor(50)
  await expect(page.locator('[value=slow]')).toBeDisabled()
  await expect(page.locator('[value=open]')).toBeDisabled()

  // 広場なら上の端まで進めるが、途中の柱に当たる
  await page.clock.runFor(3000)
  expect(await drawnTexts(page)).toContain('ゲームオーバー')
  expect((await head(page)).y).toBe(6)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('スワイプで動き、終わったあとはタップでやり直せる', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    expect(await drawnTexts(page)).toContain('スワイプでスタート')
    await finger.swipe(center, 0, -40)
    await page.clock.runFor(400)
    expect((await head(page)).y).toBeLessThan(START.y)

    await page.clock.runFor(3000)
    expect(await drawnTexts(page)).toContain('ゲームオーバー')
    await finger.down(center)
    await finger.up()
    await page.clock.runFor(50)
    expect(await head(page)).toEqual(START)
  })
})
