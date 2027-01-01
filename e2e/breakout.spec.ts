import type { Page } from '@playwright/test'
import { BALL } from '../games/breakout/ball.ts'
import { FIELD, PADDLE } from '../games/breakout/paddle.ts'
import { PHONE, centerOf, createFinger, drawn, drawnTexts, expect, hidePage, openGame, readRecords, reload, test } from './support.ts'

/** バーの左端。 */
async function paddleX(page: Page): Promise<number> {
  return (await drawn(page, 'roundRect')).find(([, y]) => y === PADDLE.y)![0]
}

async function ballY(page: Page): Promise<number> {
  return (await drawn(page, 'arc')).find(([, , radius]) => radius === BALL.radius)![1]
}

const START_X = (FIELD.width - PADDLE.width) / 2
const READY_Y = PADDLE.y - BALL.radius

/** 今の状態。画面には絵で出し、同じことを読み上げ用の文にも入れてある。 */
async function state(page: Page): Promise<string> {
  return (await page.locator('#game').getAttribute('aria-label'))!
}

test.beforeEach(({ page }) => openGame(page, 'breakout'))

test('矢印キーとマウスでバーが動く', async ({ page }) => {
  expect(await paddleX(page)).toBe(START_X)
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(200)
  await page.keyboard.up('ArrowLeft')
  const left = await paddleX(page)
  expect(left).toBeLessThan(START_X - 50)

  await page.clock.runFor(200)
  expect(await paddleX(page), 'キーを離したら止まる').toBe(left)

  const { x, y } = await centerOf(page, '#game')
  await page.mouse.move(x - 20, y)
  await page.mouse.move(x, y)
  await page.clock.runFor(50)
  expect(await paddleX(page)).toBeCloseTo(START_X, 0)
})

test('スペースキーで発射し、ブロックを壊すと得点が入り、最高得点が残る', async ({ page }) => {
  expect(await state(page)).toContain('発射待ち')
  await expect(page.locator('#prompt')).toHaveText('クリックかスペースキーで発射')
  expect(await ballY(page)).toBe(READY_Y)
  const blocks = (await drawn(page, 'roundRect')).length

  await page.keyboard.press('Space')
  await page.clock.runFor(1500)
  expect((await drawn(page, 'roundRect')).length).toBeLessThan(blocks)
  expect(await state(page)).toContain('得点 10、最高 10、')
  expect(await drawnTexts(page)).toContain('10')

  await reload(page)
  expect(await state(page)).toContain('得点 0、最高 10、')
})

test('ボールを3回落とすとゲームオーバーになり、もう一度遊べる。前からの最高得点と今回の記録が並ぶ', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('breakout-best', '5000'))
  await reload(page)
  expect(await readRecords(page)).toEqual(['最高記録: 1位 5000点。直近3回: なし'])
  // 端に寄せて、ボールを拾わないようにする
  await page.keyboard.down('ArrowLeft')
  for (const rest of ['残り 2', '残り 1', '残り 0']) {
    await page.clock.runFor(1000)
    await page.keyboard.press('Space')
    await expect.poll(async () => (await page.clock.runFor(500), state(page)), { intervals: [0] }).toContain(rest)
  }
  expect(await state(page)).toContain('ゲームオーバー')
  const score = /得点 (\d+)/.exec(await state(page))![1]
  expect(await readRecords(page)).toEqual([`最高記録: 1位 5000点、2位 ${score}点。直近3回: 前回 ${score}点`])

  await page.keyboard.press('Space')
  await page.clock.runFor(50)
  expect(await state(page)).toMatch(/発射待ち.*得点 0、.*残り 3$/)
})

test('遊び方を開いている間は止まり、キーを押してもゲームは進まない', async ({ page }) => {
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  await page.locator('#help-button').click()
  await page.keyboard.press('ArrowLeft')
  await page.locator('#help h2').click()
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await state(page)).toContain('一時停止中')
  await expect(page.locator('#help')).toBeVisible()

  await page.keyboard.press('Escape')
  await page.clock.runFor(100)
  expect(await state(page), '閉じても、操作するまでは止まっている').toContain('一時停止中')
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await state(page)).not.toContain('一時停止中')
})

test('別のタブへ移ると止まり、クリックで再開する', async ({ page }) => {
  await page.keyboard.press('Space')
  await page.clock.runFor(300)
  await hidePage(page)
  await page.clock.runFor(50)
  const stopped = await ballY(page)
  await page.clock.runFor(1000)
  expect(await ballY(page)).toBe(stopped)
  expect(await state(page)).toContain('一時停止中')

  await page.locator('#game').click()
  await page.clock.runFor(100)
  expect(await state(page)).not.toContain('一時停止中')
  expect(await ballY(page)).not.toBe(stopped)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指をすべらせるとバーだけが動き、タップで発射する', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    await finger.swipe(center, -60, 0)
    await page.clock.runFor(50)
    expect(await paddleX(page)).toBeLessThan(START_X - 50)
    expect(await ballY(page), 'すべらせただけでは発射しない').toBe(READY_Y)

    const prompt = page.locator('#prompt')
    await expect(prompt).toHaveText('ここをタップして発射')
    await finger.down(await centerOf(page, '#prompt'))
    await finger.up()
    await page.clock.runFor(100)
    expect(await ballY(page)).toBeLessThan(READY_Y)
    await expect(prompt, '動いている間は、案内を消す').toBeHidden()
  })
})
