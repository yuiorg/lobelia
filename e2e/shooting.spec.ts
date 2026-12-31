import type { Page } from '@playwright/test'
import { FIELD } from '../games/shooting/field.ts'
import { PLAYER, START } from '../games/shooting/player.ts'
import { PHONE, centerOf, createFinger, drawn, drawnTexts, expect, hidePage, openGame, reload, test } from './support.ts'

/** 自機の位置。当たり判定の丸から読む。 */
async function player(page: Page) {
  const [x, y] = (await drawn(page, 'arc')).find(([, , radius]) => radius === PLAYER.radius)!
  return { x, y }
}

const scoreOf = (texts: string[]) => Number(texts.find((text) => text.startsWith('得点'))!.slice(3))

/** 何もせずに、ゲームオーバーになるまで進める。 */
async function lose(page: Page) {
  await expect
    .poll(async () => (await page.clock.runFor(4000), drawnTexts(page)), { intervals: [0] })
    .toContain('ゲームオーバー')
}

test.beforeEach(({ page }) => openGame(page, 'shooting'))

test('スペースキーで始まり、矢印キーとマウスで動く', async ({ page }) => {
  expect(await drawnTexts(page)).toContain('スペースキーかクリックでスタート')
  await page.keyboard.press('ArrowLeft')
  await page.clock.runFor(500)
  expect(await player(page), '始めるまでは動かない').toEqual(START)

  await page.keyboard.press('Space')
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(300)
  await page.keyboard.up('ArrowLeft')
  const left = await player(page)
  expect(left.x).toBeLessThan(START.x - 50)
  expect(left.y).toBe(START.y)
  await page.clock.runFor(200)
  expect(await player(page), 'キーを離したら止まる').toEqual(left)

  const { x, y } = await centerOf(page, '#game')
  await page.mouse.move(x - 20, y)
  await page.mouse.move(x, y)
  await page.clock.runFor(50)
  const center = await player(page)
  expect(center.x).toBeCloseTo(FIELD.width / 2, 0)
  expect(center.y).toBeCloseTo(FIELD.height / 2, 0)
})

test('敵を倒すと得点が入り、最高得点が難しさごとに残る', async ({ page }) => {
  await page.keyboard.press('Space')
  // 最初の群れが通る場所の下へ動く
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(400)
  await page.keyboard.up('ArrowLeft')
  await page.clock.runFor(3600)
  const score = scoreOf(await drawnTexts(page))
  expect(score).toBeGreaterThan(0)
  expect(await drawnTexts(page)).toContain(`最高 ${score}`)

  await reload(page)
  expect(await drawnTexts(page)).toEqual(expect.arrayContaining(['得点 0', `最高 ${score}`]))
  await page.getByText('むずかしい', { exact: true }).click()
  await page.clock.runFor(50)
  expect(await drawnTexts(page)).toContain('最高 0')
  await reload(page)
  await expect(page.locator('[value=hard]')).toBeChecked()
})

test('ボムは使うたびに減り、なくなると使えない', async ({ page }) => {
  await page.keyboard.press('Space')
  for (const rest of ['ボム 1', 'ボム 0', 'ボム 0']) {
    await page.keyboard.press('Space')
    await page.clock.runFor(100)
    expect(await drawnTexts(page)).toContain(rest)
  }
})

test('当たり続けるとゲームオーバーになり、もう一度遊べる', async ({ page }) => {
  await page.keyboard.press('Space')
  await expect(page.locator('[value=easy]')).toBeDisabled()
  await lose(page)
  expect(await drawnTexts(page)).toContain('残り 0')
  await expect(page.locator('[value=easy]')).toBeEnabled()

  await page.clock.runFor(1100)
  await page.keyboard.press('Space')
  await page.clock.runFor(50)
  expect(await drawnTexts(page)).toEqual(expect.arrayContaining(['得点 0', '残り 3', 'ボム 2']))
  expect(await drawnTexts(page)).not.toContain('ゲームオーバー')
})

test('遊び方を開いている間は止まり、キーを押してもゲームは進まない', async ({ page }) => {
  await page.keyboard.press('Space')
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

test('ボタンとPキーと、別のタブへ移ったときに、一時停止する', async ({ page }) => {
  const pause = page.locator('#pause')
  await expect(pause).toBeDisabled()
  await page.keyboard.press('Space')
  for (const stop of [() => pause.click(), () => page.keyboard.press('p'), () => hidePage(page)]) {
    await page.clock.runFor(100)
    await stop()
    await page.keyboard.down('ArrowLeft')
    await page.clock.runFor(50)
    const stopped = await player(page)
    await page.clock.runFor(1000)
    await page.keyboard.up('ArrowLeft')
    expect(await player(page)).toEqual(stopped)
    expect(await drawnTexts(page)).toContain('一時停止中')
    await expect(pause).toHaveText('再開')
    await page.keyboard.press('Space')
    await page.clock.runFor(50)
    expect(await drawnTexts(page)).not.toContain('一時停止中')
  }
  expect(await drawnTexts(page), '再開の操作でボムを使わない').toContain('ボム 2')
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('タップで始まり、指をすべらせた分だけ動く', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    await finger.swipe(center, -60, 0)
    await page.clock.runFor(50)
    expect(await drawnTexts(page), 'すべらせただけでは始まらない').toContain('タップでスタート')

    await finger.down(center)
    await finger.up()
    await page.clock.runFor(500)
    expect(await player(page)).toEqual(START)
    await finger.swipe(center, -60, -30)
    await page.clock.runFor(50)
    const { x, y } = await player(page)
    const scale = FIELD.width / (await page.locator('#game').boundingBox())!.width
    expect(x).toBeCloseTo(START.x - 60 * scale, 0)
    expect(y).toBeCloseTo(START.y - 30 * scale, 0)
  })

  test('指を離している間は止まって目印が出て、同じ指でボムも押せる', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    const guide = 'ここに指を置いて動かす'
    await finger.down(center)
    await finger.up()
    await page.clock.runFor(50)
    expect(await drawnTexts(page)).toContain(guide)

    await finger.down(center)
    await page.clock.runFor(6000)
    expect(await drawnTexts(page)).not.toContain(guide)
    await finger.up()
    await page.clock.runFor(50)
    const circles = async () => (await drawn(page, 'arc')).filter(([, , radius]) => radius === 5 + 2)
    const stopped = await circles()
    const status = await drawnTexts(page)
    await page.clock.runFor(10_000)
    expect(await circles()).toEqual(stopped)
    expect(await drawnTexts(page), '止まっている間に当たらない').toEqual(status)

    await finger.down(await centerOf(page, '#bomb'))
    await finger.up()
    await page.clock.runFor(50)
    expect(await drawnTexts(page), '1回押したら1つだけ使う').toContain('ボム 1')
    expect(await drawnTexts(page)).toContain(guide)
  })

  test('機体を動かしている指を離さずに、別の指でボムを使える', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    await finger.down(center)
    await finger.up()
    await page.clock.runFor(100)

    const browser = await page.context().newCDPSession(page)
    const first = { ...center, id: 0 }
    const second = { ...(await centerOf(page, '#bomb')), id: 1 }
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
      browser.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never })
    await send('touchStart', [first])
    await send('touchStart', [first, second])
    await page.clock.runFor(50)
    await expect(page.locator('#bomb')).toHaveText('ボム 1')
    await send('touchMove', [{ ...first, x: first.x - 40 }, second])
    await page.clock.runFor(50)
    expect((await player(page)).x).toBeLessThan(START.x - 30)
    await send('touchEnd', [])
    await page.clock.runFor(50)
    expect(await drawnTexts(page)).toContain('ボム 1')
  })
})
