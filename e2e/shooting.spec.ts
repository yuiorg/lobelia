import type { Page } from '@playwright/test'
import { FIELD } from '../games/shooting/field.ts'
import { BULLET_RADIUS } from '../games/shooting/pattern.ts'
import { PLAYER, START } from '../games/shooting/player.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, centerOf, createFinger, drawn, drawnTexts, endingOf, expect, hidePage, openGame, readRecords, reload, test } from './support.ts'

/** 「ゲームオーバー」が出てから、得点を数え終わるまで。 */
const ENDING_MS = 1600 + COUNT_MS + 1000

/** 自機の位置。当たり判定の丸から読む。 */
async function player(page: Page) {
  const [x, y] = (await drawn(page, 'arc')).find(([, , radius]) => radius === PLAYER.radius)!
  return { x, y }
}

/** 画面の絵と同じことを伝える、読み上げの文。1つずつに分ける。 */
const described = async (page: Page) => (await page.locator('#game').getAttribute('aria-label'))!.split(/[。、]/)

const scoreOf = (texts: string[]) => Number(texts.find((text) => text.startsWith('得点'))!.slice(3))

/** 何もせずに、ゲームオーバーになるまで進める。 */
async function lose(page: Page) {
  await expect
    .poll(async () => (await page.clock.runFor(4000), described(page)), { intervals: [0] })
    .toContain('ゲームオーバー')
}

test.beforeEach(({ page }) => openGame(page, 'shooting'))

test('スペースキーで始まり、矢印キーとマウスで動く', async ({ page }) => {
  expect(await described(page)).toContain('開始待ち')
  expect(await drawnTexts(page)).toContain('クリックでスタート')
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

test('敵を倒すと得点が入り、最高得点が残る', async ({ page }) => {
  await page.keyboard.press('Space')
  // 最初の群れが通る場所の下へ動く
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(400)
  await page.keyboard.up('ArrowLeft')
  await page.clock.runFor(3600)
  const score = scoreOf(await described(page))
  expect(score).toBeGreaterThan(0)
  expect(await described(page)).toContain(`最高 ${score}`)

  await reload(page)
  expect(await described(page)).toEqual(expect.arrayContaining(['得点 0', `最高 ${score}`]))
})

test('難しさごとに残っていた記録を、1つにまとめて引き継ぐ', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('shooting-records-easy', JSON.stringify({ best: [4000], recent: [4000] }))
    localStorage.setItem('shooting-best-easy', '4000')
    localStorage.setItem('shooting-records-hard', JSON.stringify({ best: [9000, 2000], recent: [2000, 9000] }))
    localStorage.setItem('shooting-best-hard', '9000')
    localStorage.setItem('shooting-difficulty', 'hard')
  })
  await reload(page)
  expect(await described(page)).toContain('最高 9000')
  expect(await readRecords(page)).toEqual(['最高記録: 1位 9000点、2位 4000点、3位 2000点。直近3回: 前回 2000点、2回前 9000点'])
})

test('ボムは使うたびに減り、なくなると使えない', async ({ page }) => {
  await page.keyboard.press('Space')
  for (const rest of ['ボム 0', 'ボム 0']) {
    await page.keyboard.press('Space')
    await page.clock.runFor(100)
    expect(await described(page)).toContain(rest)
  }
})

test('当たり続けるとゲームオーバーになり、もう一度遊べる', async ({ page }) => {
  await page.keyboard.press('Space')
  await lose(page)
  expect(await described(page)).toContain('残り 0')
  expect(await drawnTexts(page)).toEqual(expect.arrayContaining(['ゲームオーバー']))
  const score = scoreOf(await described(page))
  expect(await readRecords(page)).toEqual([`最高記録: 1位 ${score}点。直近3回: 前回 ${score}点`])

  // 動かしている勢いで押しても、結果までは飛ばない
  await page.clock.runFor(ENDING_MS)
  expect(await endingOf(page)).toEqual({ score: `${score}点`, record: true, ranking: [`1位 今回 ${score}点`, '2位 なし', '3位 なし'] })
  // 「もう一度」を押すまでは、始まらない
  await page.locator('#game').click({ force: true, position: { x: 5, y: 5 } })
  await page.clock.runFor(1000)
  await page.locator('#again').click()
  await expect(page.locator('#panel')).toBeHidden()
  await page.clock.runFor(50)
  expect(await described(page)).toEqual(expect.arrayContaining(['得点 0', '残り 3', 'ボム 1']))
  expect(await described(page)).not.toContain('ゲームオーバー')
})

test('遊び方を開いている間は止まり、キーを押してもゲームは進まない', async ({ page }) => {
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  await page.locator('#help-button').click()
  await page.keyboard.press('ArrowLeft')
  await page.locator('#help h2').click()
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await described(page)).toContain('一時停止中')
  await expect(page.locator('#help')).toBeVisible()

  await page.keyboard.press('Escape')
  await page.clock.runFor(100)
  expect(await described(page), '閉じても、操作するまでは止まっている').toContain('一時停止中')
  await page.keyboard.press('Space')
  await page.clock.runFor(100)
  expect(await described(page)).not.toContain('一時停止中')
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
    expect(await described(page)).toContain('一時停止中')
    await expect(pause).toHaveAccessibleName('再開')
    await page.keyboard.press('Space')
    await page.clock.runFor(50)
    expect(await described(page)).not.toContain('一時停止中')
  }
  expect(await described(page), '再開の操作でボムを使わない').toContain('ボム 1')
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('タップで始まり、指をすべらせた分だけ動く', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    await finger.swipe(center, -60, 0)
    await page.clock.runFor(50)
    expect(await described(page), 'すべらせただけでは始まらない').toContain('開始待ち')
    expect(await drawnTexts(page)).toContain('タップでスタート')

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

  test('指を離している間は止まり、機体の真下に目印が出る', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    const guide = page.locator('#guide')
    await expect(guide).toBeHidden()
    await finger.down(center)
    await finger.up()
    await page.clock.runFor(50)
    await expect(guide.locator('.icon')).toBeVisible()

    await finger.down(center)
    await page.clock.runFor(6000)
    await expect(guide).toBeHidden()
    await finger.up()
    await page.clock.runFor(50)
    const bullets = async () => (await drawn(page, 'arc')).filter(([, , radius]) => radius === BULLET_RADIUS + 2)
    const stopped = await bullets()
    const status = await described(page)
    await page.clock.runFor(10_000)
    expect(await bullets()).toEqual(stopped)
    expect(await described(page), '止まっている間に当たらない').toEqual(status)

    // ゲームの部品の外の余白に指を置いても動かせる
    await finger.down({ x: 3, y: PHONE.viewport.height - 5 })
    await page.clock.runFor(50)
    await expect(guide).toBeHidden()
    await finger.up()

    // 真ん中と、左右の下の隅。隅では、ゲームの画面の下の余白に出る
    const canvas = (await page.locator('#game').boundingBox())!
    for (const [dx, dy] of [[0, 0], [-400, 400], [400, 400]]) {
      await finger.swipe(center, dx, dy)
      await page.clock.runFor(50)
      const { x, y } = await player(page)
      const mark = (await guide.boundingBox())!
      const scale = canvas.width / FIELD.width
      expect(mark.x).toBeCloseTo(canvas.x + x * scale, 0)
      expect(mark.y - (canvas.y + y * scale), '指が機体に重ならない距離').toBeGreaterThan(60)
      const text = (await guide.locator('span').boundingBox())!
      expect(text.x).toBeGreaterThanOrEqual(0)
      expect(text.x + text.width).toBeLessThanOrEqual(PHONE.viewport.width)
      expect(text.y + text.height).toBeLessThanOrEqual(PHONE.viewport.height)
    }
  })

  test('当たる瞬間に、指を離さなくてもボムが自動で使われる', async ({ page }) => {
    const finger = await createFinger(page)
    const center = await centerOf(page, '#game')
    await finger.down(center)
    await finger.up()
    await finger.down(center)
    await expect
      .poll(async () => (await page.clock.runFor(200), described(page)), { intervals: [0] })
      .toContain('ボム 0')
    expect(await described(page)).toContain('残り 3')
  })
})
