import type { Page } from '@playwright/test'
import { PHONE, expect, openGame, reload, test } from './support.ts'

const RESULT_MS = 900
const DAY_MS = 24 * 60 * 60 * 1000

const reel = (page: Page, i: number) => page.locator('.reel').nth(i)

/** 下のボタンだけで、回して、左から順に全部止め、結果が出るまで進める。 */
async function play(page: Page) {
  await page.locator('#action').click()
  for (let i = 0; i < 6; i++) {
    await page.clock.runFor(430)
    await page.locator('#action').click()
  }
  await page.clock.runFor(RESULT_MS)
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

test.beforeEach(({ page }) => openGame(page, 'personality-slot'))

test('止めた文字のとおりの結果が出て、開き直しても変わらず、もう回せない', async ({ page }) => {
  await expect(page.locator('#result')).toBeHidden()
  await expect(reel(page, 0)).toBeDisabled()
  await play(page)
  expect((await shown(page)).every(({ off }) => off < 1)).toBe(true)
  const stopped = await letters(page)
  expect(await page.locator('#traits .letter').allTextContents()).toEqual(stopped)
  await expect(page.locator('#message')).toContainText(`${stopped.slice(0, 4).join('')}-${stopped.slice(4).join('')}`)
  await expect(page.locator('#result')).toBeFocused()
  await expect(page.locator('#progress')).toContainText('はじめて出たタイプ')

  const first = await result(page)
  await reload(page)
  expect(await result(page)).toBe(first)
  expect(await letters(page)).toEqual(stopped)
  await expect(page.locator('#action')).toBeHidden()
  await expect(reel(page, 0)).toBeDisabled()
})

test('押した瞬間に真ん中にある文字で止まり、どの順でも止められる', async ({ page }) => {
  await page.locator('#action').click()
  for (const i of [3, 0, 5, 1]) {
    await page.clock.runFor(370)
    const before = (await letters(page))[i]
    await reel(page, i).click()
    await expect(reel(page, i).locator('.short')).not.toBeEmpty()
    await page.clock.runFor(300)
    const stopped = (await shown(page))[i]
    expect(stopped.letter).toBe(before)
    expect(stopped.off).toBeLessThan(1)
  }
  // 下のボタンは、残っているうちの、いちばん左を止める
  await page.locator('#action').click()
  await expect(reel(page, 2)).toBeDisabled()
  await expect(reel(page, 4)).toBeEnabled()
})

test('「回す」を続けて2回押しても、はじめの文字は止まらない', async ({ page }) => {
  await page.locator('#action').dblclick()
  await expect(page.locator('#action')).toHaveText('止める')
  await expect(reel(page, 0)).toBeEnabled()
})

test('途中で閉じても、止めた文字は変わらず、残りだけを回せる', async ({ page }) => {
  await page.locator('#action').click()
  await page.clock.runFor(500)
  await reel(page, 1).click()
  await page.clock.runFor(300)
  const before = (await letters(page))[1]
  await reload(page)
  expect((await letters(page))[1]).toBe(before)
  await page.locator('#action').click()
  await expect(reel(page, 1)).toBeDisabled()
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(350)
    await page.locator('#action').click()
  }
  await page.clock.runFor(RESULT_MS)
  await expect(page.locator('#result')).toBeVisible()
  expect((await letters(page))[1]).toBe(before)
})

test('絵のリールを今日もう回していても、新しいリールを回せる', async ({ page }) => {
  await page.evaluate(() => {
    const date = new Date()
    const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((value) => String(value).padStart(2, '0')).join('-')
    localStorage.setItem('personality-slot-day', JSON.stringify({ date: day, stops: ['rocket', 'book', 'drum'] }))
    localStorage.setItem('personality-slot-found', JSON.stringify({ 'rocket-book-drum': { count: 1, last: day } }))
  })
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
    await expect(page.locator('#action')).toBeVisible()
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
    await expect(page.locator('#found-type strong')).toHaveText(key)
    await expect(page.locator('#found-type b')).toHaveText(title)
  }
})

test('キーボードだけで回して止められ、押し続けても次の文字は止まらない', async ({ page }) => {
  await page.locator('#action').focus()
  await page.keyboard.press('Enter')
  await page.clock.runFor(350)
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(reel(page, 0)).toBeDisabled()
  await expect(reel(page, 1)).toBeEnabled()
  // リールを選んで止めても、続けて下のボタンで止められる
  await reel(page, 3).focus()
  await page.keyboard.press('Space')
  await expect(reel(page, 3)).toBeDisabled()
  await expect(page.locator('#action')).toBeFocused()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Space')
  await page.clock.runFor(RESULT_MS)
  await expect(page.locator('#result')).toBeFocused()
})

test('保存できないブラウザでも、最後まで回せる', async ({ page }) => {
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

  test('指で止められ、回す前も結果も1画面に収まる', async ({ page }) => {
    const fits = async (selector: string) => {
      const { y, height } = (await page.locator(selector).boundingBox())!
      expect(y + height).toBeLessThanOrEqual(PHONE.viewport.height)
    }
    await fits('#action')
    await page.locator('#action').tap()
    for (let i = 0; i < 6; i++) {
      await page.clock.runFor(350)
      // 下のボタンと、リールの両方で止める
      await (i % 2 ? reel(page, i) : page.locator('#action')).tap()
      await expect(reel(page, i)).toBeDisabled()
    }
    await page.clock.runFor(RESULT_MS)
    await expect(page.locator('#result')).toBeVisible()
    await fits('#result')
  })
})
