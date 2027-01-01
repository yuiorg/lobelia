import type { Page } from '@playwright/test'
import { PHONE, centerOf, createFinger, expect, hidePage, openGame, reload, spoken, test } from './support.ts'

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
  await expect(spoken(page, '#time')).toHaveText('60秒')
  await page.keyboard.type(await restKeys(page))
  expect(await score(page)).toBe(points)
  await expect(page.locator('#gain')).toHaveText(`×2 +${points}`)
  await expect(page.locator('#text')).not.toHaveText(text)
  await page.clock.runFor(5000)
  await expect(spoken(page, '#time')).toHaveText('55秒')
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
  await expect(page.locator('#guide')).toHaveAccessibleName('案内 オフ')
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
  await expect(spoken(page, '#result-score')).toHaveText(`${points}点`)
  await expect(spoken(page, '#result-best')).toHaveText('最高得点です！')
  await expect(spoken(page, '#result-words')).toHaveText('1個')
  await expect(spoken(page, '#result-weak')).toHaveText(`まちがえやすかったキー: ${missed.toUpperCase()}`)
  await page.locator('#again').click()
  await expect(page.locator('#result')).toBeHidden()
  await expect(spoken(page, '#time')).toHaveText('60秒')
  expect(await score(page)).toBe(0)
  // 次は1つも打ち切らずに終える
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(60_000 + RESULT_MS)
  await expect(spoken(page, '#result-best')).toHaveText(`最高得点 ${points}点`)
  const records = `最高記録: 1位 ${points}点。直近の記録: 0点、${points}点`
  await expect(spoken(page, '#result-records')).toHaveText(records)
  await reload(page)
  await expect(spoken(page, '#level-records')).toHaveText(records)
  await page.locator('#chooser label', { hasText: 'むずかしい' }).click()
  await expect(spoken(page, '#level-records')).toHaveText('最高記録: なし。直近の記録: なし')
  await expect(page.locator('#chooser .best .spoken').first()).toHaveText(`最高 ${points}点`)
})

test('別のタブへ移るか、やり直す画面を出すと時間が止まり、続きから打てる', async ({ page }) => {
  await start(page, 'むずかしい')
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(10_000)
  await hidePage(page)
  await page.clock.runFor(30_000)
  await expect(spoken(page, '#time')).toHaveText('50秒')
  await page.keyboard.press(await nextKey(page))
  await page.clock.runFor(5000)
  await expect(spoken(page, '#time')).toHaveText('45秒')
  const rest = await restKeys(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press(rest[0])
  await page.clock.runFor(30_000)
  await page.locator('#close').click()
  await expect(spoken(page, '#time')).toHaveText('45秒')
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
  await expect(spoken(page, '#time')).toHaveText('58秒')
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
    await page.locator('#methods label', { hasText: 'ローマ字' }).click()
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

  /** 案内の付いた字を、フリックで打つ。 */
  async function flickNext(page: Page, finger: Awaited<ReturnType<typeof createFinger>>) {
    const aim = page.locator('#flick .aim')
    const from = await centerOf(page, '#flick .next')
    const [dx, dy] = { center: [0, 0], left: [-1, 0], up: [0, -1], right: [1, 0], down: [0, 1] }[
      (await aim.getAttribute('class'))!.split(' ')[0]
    ]!
    if (dx === 0 && dy === 0) {
      await finger.down(from)
      await finger.up()
    } else await finger.swipe(from, dx * 30, dy * 30)
  }

  test('フリックで打ち切ると点が入り、記録はローマ字と別に残る', async ({ page }) => {
    // スマホでは、はじめからフリックが選ばれている
    await start(page, 'ふつう')
    await expect(page.locator('#keyboard')).toBeHidden()
    await expect(page.locator('#romaji')).toBeHidden()
    const board = (await page.locator('#flick').boundingBox())!
    expect(board.y + board.height).toBeLessThanOrEqual(PHONE.viewport.height)
    const finger = await createFinger(page)
    const points = (await kanaLength(page)) * 20
    while ((await score(page)) === 0) await flickNext(page, finger)
    expect(await score(page)).toBe(points)
    expect(await page.locator('#flick').boundingBox()).toEqual(board)

    await page.clock.runFor(60_000 + RESULT_MS)
    await expect(spoken(page, '#result-title')).toHaveText('ふつう（フリック）の結果')
    await page.locator('#change').click()
    await expect(page.locator('#levels .best .spoken')).toHaveText(`最高 ${points}点`)
    await page.locator('#methods label', { hasText: 'ローマ字' }).click()
    await expect(page.locator('#levels .best').nth(1)).toHaveText('')
    await page.locator('#start').click()
    await expect(page.locator('#keyboard')).toBeVisible()
    await reload(page)
    await expect(page.locator('#methods input[value="romaji"]')).toBeChecked()
  })

  test('フリックは、離すときの向きで決まり、字のない向きなら何も打たない', async ({ page }) => {
    await start(page, 'やさしい')
    const finger = await createFinger(page)
    const key = (await page.locator('#flick button[aria-label="や"]').boundingBox())!
    const from = { x: key.x + key.width / 2, y: key.y + key.height / 2 }
    await finger.down(from)
    await expect(page.locator('#flick .pressed')).toHaveAttribute('data-pop', 'や')
    await finger.move({ x: from.x, y: from.y - 30 })
    await expect(page.locator('#flick .pressed')).toHaveAttribute('data-pop', 'ゆ')
    await finger.move({ x: from.x - 30, y: from.y })
    await expect(page.locator('#flick .pressed')).toHaveCount(0)
    await finger.up()
    await page.clock.runFor(3000)
    // 何も打っていないので、まちがいにもならず、時間も動かない
    await expect(page.locator('#word')).not.toHaveClass(/missed/)
    await expect(spoken(page, '#time')).toHaveText('60秒')
  })
})
