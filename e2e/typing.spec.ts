import type { Page } from '@playwright/test'
import { PHONE, createFinger, expect, hidePage, openGame, reload, test } from './support.ts'

/** 時間が切れてから、結果の画面が出るまでの時間。 */
const RESULT_MS = 1300

const nextKey = async (page: Page) => (await page.locator('#romaji .next').textContent())!
const restKeys = async (page: Page) => (await nextKey(page)) + (await page.locator('#romaji .rest').textContent())
const kanaLength = async (page: Page) => (await page.locator('#kana').textContent())!.length
const score = async (page: Page) => Number(await page.locator('#score').textContent())
const start = async (page: Page, level: string) => {
  await page.locator('#chooser label', { hasText: level }).click()
  await page.locator('#start').click()
}

test.beforeEach(({ page }) => openGame(page, 'typing'))

test('難しさを選んで始め、画面のとおりに打つと、点が入って次へ進む', async ({ page }) => {
  await start(page, 'ふつう')
  await expect(page.locator('#chooser')).toBeHidden()
  const text = (await page.locator('#text').textContent())!
  const points = (await kanaLength(page)) * 20
  // 打ち始めるまで、時間は減らない
  await page.clock.runFor(5000)
  await expect(page.locator('#time')).toHaveText('60秒')
  await page.keyboard.type(await restKeys(page))
  expect(await score(page)).toBe(points)
  await expect(page.locator('#gain')).toHaveText(`ノーミス ＋${points}`)
  await expect(page.locator('#text')).not.toHaveText(text)
  await page.clock.runFor(5000)
  await expect(page.locator('#time')).toHaveText('55秒')
})

test('まちがえると先へ進まず、点は2倍にならない。案内は消せる', async ({ page }) => {
  await start(page, 'やさしい')
  const rest = await restKeys(page)
  await expect(page.locator('#keyboard .next')).toHaveText(rest[0].toUpperCase())
  await page.keyboard.press('q')
  await expect(page.locator('#word')).toHaveClass(/missed/)
  expect(await restKeys(page)).toBe(rest)
  await page.locator('#guide').click()
  await expect(page.locator('#keyboard .next')).toHaveCount(0)
  const points = (await kanaLength(page)) * 10
  // 大文字になっていても打てる
  await page.keyboard.type(rest.toUpperCase())
  expect(await score(page)).toBe(points)
  await reload(page)
  await expect(page.locator('#guide')).toHaveText('案内 オフ')
})

test('60秒で終わり、結果と最高得点が出て、もう一度遊べる', async ({ page }) => {
  await start(page, 'やさしい')
  await page.keyboard.type(await restKeys(page))
  const missed = await nextKey(page)
  await page.keyboard.press('q')
  const points = await score(page)
  await page.clock.runFor(59_000)
  await expect(page.locator('#play')).toHaveClass(/hurry/)
  await page.clock.runFor(1000)
  // 終わったあとに打っても、変わらない
  await page.keyboard.type(await restKeys(page))
  expect(await score(page)).toBe(points)
  await expect(page.locator('#result')).toBeHidden()
  await page.clock.runFor(RESULT_MS)
  await expect(page.locator('#result-score')).toHaveText(`${points}点`)
  await expect(page.locator('#result-best')).toHaveText('最高得点です！')
  await expect(page.locator('#result-words')).toHaveText('1個')
  await expect(page.locator('#result-weak')).toHaveText(`まちがえやすかったキー: ${missed.toUpperCase()}`)
  await page.locator('#again').click()
  await expect(page.locator('#result')).toBeHidden()
  await expect(page.locator('#time')).toHaveText('60秒')
  expect(await score(page)).toBe(0)
  // 次は1つも打ち切らずに終える
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(60_000 + RESULT_MS)
  await expect(page.locator('#result-best')).toHaveText(`最高得点 ${points}点`)
  await reload(page)
  await expect(page.locator('#chooser .best').first()).toHaveText(`最高 ${points}点`)
})

test('別のタブへ移るか、やり直す画面を出すと時間が止まり、続きから打てる', async ({ page }) => {
  await start(page, 'むずかしい')
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(10_000)
  await hidePage(page)
  await page.clock.runFor(30_000)
  await expect(page.locator('#time')).toHaveText('50秒')
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(5000)
  await expect(page.locator('#time')).toHaveText('45秒')
  const rest = await restKeys(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press(rest[0])
  await page.clock.runFor(30_000)
  await page.locator('#close').click()
  await expect(page.locator('#time')).toHaveText('45秒')
  expect(await restKeys(page)).toBe(rest)
})

test('遊び方を開くと時間が止まり、開いている間のキーは打ったことにならない', async ({ page }) => {
  await start(page, 'ふつう')
  await page.keyboard.type((await restKeys(page))[0])
  await page.clock.runFor(2000)
  const rest = await restKeys(page)
  await page.locator('#help-button').click()
  await page.keyboard.type(rest[0])
  await page.clock.runFor(5000)
  await page.keyboard.press('Escape')
  await expect(page.locator('#chooser')).toBeHidden()
  await expect(page.locator('#time')).toHaveText('58秒')
  expect(await restKeys(page)).toBe(rest)
})

test('日本語入力がオンのときに届くキーでも打てる', async ({ page }) => {
  await start(page, 'やさしい')
  const rest = await restKeys(page)
  await page.evaluate((letter) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', code: `Key${letter.toUpperCase()}` }))
  }, rest[0])
  expect(await restKeys(page)).toBe(rest.slice(1))
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('画面のキーボードで打て、キーボードまで1画面に収まる', async ({ page }) => {
    await start(page, 'むずかしい')
    const finger = await createFinger(page)
    const points = (await kanaLength(page)) * 20
    const board = (await page.locator('#keyboard').boundingBox())!
    expect(board.y + board.height).toBeLessThanOrEqual(PHONE.viewport.height)
    for (const letter of await restKeys(page)) {
      const key = page.locator('#keyboard button').filter({ hasText: letter === '-' ? 'ー' : letter.toUpperCase() })
      const box = (await key.boundingBox())!
      await finger.down({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
      await finger.up()
    }
    expect(await score(page)).toBe(points)
    // 次の言葉に変わっても、キーボードは動かない
    expect(await page.locator('#keyboard').boundingBox()).toEqual(board)
  })
})
