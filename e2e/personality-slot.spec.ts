import type { Page } from '@playwright/test'
import { PHONE, expect, openGame, reload, test } from './support.ts'

/** 6文字が止まり、結果が出るまでの時間。 */
const SPIN_MS = 3000
const DAY_MS = 24 * 60 * 60 * 1000

async function play(page: Page) {
  await page.locator('#start').click()
  await page.clock.runFor(SPIN_MS)
  await expect(page.locator('#result')).toBeVisible()
}
const result = (page: Page) => page.locator('#result').innerText()

/** 窓の真ん中に見えている文字。 */
const shown = (page: Page) =>
  page.locator('.reel').evaluateAll((reels) =>
    reels.map((reel) => {
      const window = reel.querySelector('.window')!.getBoundingClientRect()
      const middle = window.top + window.height / 2
      const distance = (letter: Element) => Math.abs(letter.getBoundingClientRect().top + letter.getBoundingClientRect().height / 2 - middle)
      const [nearest] = [...reel.querySelectorAll('.letter')].sort((a, b) => distance(a) - distance(b))
      return { letter: nearest.textContent!, off: distance(nearest) }
    }),
  )
const letters = async (page: Page) => (await shown(page)).map(({ letter }) => letter)

/** 今日の分として、前の版が残した形で保存する。 */
const saveToday = (page: Page, stops: (string | null)[]) =>
  page.evaluate((stops) => {
    const now = new Date()
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((value) => String(value).padStart(2, '0')).join('-')
    localStorage.setItem('personality-slot-day', JSON.stringify({ date, stops }))
  }, stops)

test.beforeEach(({ page }) => openGame(page, 'personality-slot'))

test('1回押すと、左から順に止まり、止まった文字のとおりの結果が出る', async ({ page }) => {
  await expect(page.locator('#result')).toBeHidden()
  await page.locator('#start').click()
  const meanings = page.locator('.reel.stopped .trait')
  await page.clock.runFor(800)
  await expect(meanings).toHaveCount(0)
  await page.clock.runFor(800)
  await expect(meanings).toHaveCount(3)
  await expect(meanings.first()).not.toBeEmpty()
  // 止まった文字は、もう動かない
  const half = (await letters(page)).slice(0, 3)
  await page.clock.runFor(SPIN_MS)

  await expect(page.locator('#result')).toBeVisible()
  expect((await shown(page)).every(({ off }) => off < 1)).toBe(true)
  const all = await letters(page)
  expect(all.slice(0, 3)).toEqual(half)
  expect(await page.locator('#traits .letter').allTextContents()).toEqual(all)
  await expect(page.locator('#role')).toHaveText(new RegExp(`^${all.slice(0, 4).join('')}-${all.slice(4).join('')} .{3}$`))
  await expect(page.locator('#rarity')).toHaveText(/^レア度★{5}出る確率 \d+\.\d\d%$/)
  await expect(page.locator('#result')).toBeFocused()
  await expect(page.locator('#progress')).toContainText('はじめて出たタイプ')
})

test('開き直しても同じ結果で、もう回せない', async ({ page }) => {
  await play(page)
  const [first, all] = [await result(page), await letters(page)]
  await reload(page)
  expect(await result(page)).toBe(first)
  expect(await letters(page)).toEqual(all)
  await expect(page.locator('#start')).toBeHidden()
})

test('回っている間は、もう一度押しても何も起きず、記録にも先に出ない。閉じても、回したことになる', async ({ page }) => {
  await page.locator('#start').click()
  await page.clock.runFor(1300)
  await page.locator('#start').click({ force: true })
  await expect(page.locator('.reel.stopped')).toHaveCount(2)
  await page.locator('#records-button').click()
  await expect(page.locator('#found-count')).toHaveText('出たタイプ 0 / 64')
  const half = (await letters(page)).slice(0, 2)
  await reload(page)
  await expect(page.locator('#result')).toBeVisible()
  expect((await letters(page)).slice(0, 2)).toEqual(half)
  await page.locator('#records-button').click()
  await expect(page.locator('#found-count')).toHaveText('出たタイプ 1 / 64')
})

test('1文字ずつ止めていたころに途中で閉じた日は、止めた文字が残る', async ({ page }) => {
  await saveToday(page, ['I', null, 'F', null, null, 'S'])
  await reload(page)
  await play(page)
  const all = await letters(page)
  expect([all[0], all[2], all[5]]).toEqual(['I', 'F', 'S'])
})

test('絵のリールを今日もう回していても、新しいリールを回せる', async ({ page }) => {
  await saveToday(page, ['rocket', 'book', 'drum'])
  await page.evaluate(() => localStorage.setItem('personality-slot-found', '{"rocket-book-drum":{"count":1,"last":"2027-01-01"}}'))
  await reload(page)
  await play(page)
  await page.locator('#records-button').click()
  await expect(page.locator('#found-count')).toHaveText('出たタイプ 1 / 64')
})

test('次の日になると、開いたままでも新しく回せる。出たタイプは記録に残る', async ({ page }) => {
  const names = new Set<string>()
  for (let day = 0; day < 3; day++) {
    await play(page)
    names.add(await page.locator('#type-name').innerText())
    await page.clock.fastForward(DAY_MS)
    await expect(page.locator('#start')).toBeVisible()
  }
  await page.locator('#records-button').click()
  await expect(page.locator('#found-count')).toHaveText(`出たタイプ ${names.size} / 64`)
  const buttons = page.locator('#found button')
  await expect(buttons).toHaveCount(names.size)
  for (const button of await buttons.all()) {
    await button.click()
    const name = (await button.getAttribute('aria-label'))!
    const [key, title] = name.split(' ')
    expect(names).toContain(title)
    await expect(page.locator('#found-type strong')).toContainText(key)
    await expect(page.locator('#found-type b')).toHaveText(title)
  }
})

test('動きを減らす設定でも、結果が出る', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await play(page)
  expect((await shown(page)).every(({ off }) => off < 1)).toBe(true)
  expect(await page.locator('#traits .letter').allTextContents()).toEqual(await letters(page))
})

test('保存できないブラウザでも、回せる', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('禁止') } })
  })
  await reload(page)
  await play(page)
  await page.locator('#records-button').click()
  await expect(page.locator('#found button')).toHaveCount(1)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で回せて、回す前も結果も1画面に収まる', async ({ page }) => {
    const fits = async (selector: string) => {
      const { y, height } = (await page.locator(selector).boundingBox())!
      expect(y + height).toBeLessThanOrEqual(PHONE.viewport.height)
    }
    await fits('#start')
    // 4文字目と5文字目の窓の間に、ハイフンが重ならずに入っている
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!
    const [left, hyphen, right] = [await box('.reel >> nth=3'), await box('.hyphen'), await box('.reel >> nth=4')]
    expect(hyphen.x).toBeGreaterThan(left.x + left.width)
    expect(hyphen.x + hyphen.width).toBeLessThan(right.x)
    await page.locator('#start').tap()
    await page.clock.runFor(SPIN_MS)
    await expect(page.locator('#result')).toBeVisible()
    await fits('#result')
  })
})
