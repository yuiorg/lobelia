import type { Page } from '@playwright/test'
import { PHONE, expect, openGame, reload, test } from './support.ts'

const DRAW_MS = 1300
const DAY_MS = 24 * 60 * 60 * 1000

const draw = async (page: Page) => {
  await page.locator('#draw').click()
  await page.clock.runFor(DRAW_MS)
  await expect(page.locator('#slip')).toBeVisible()
}
const result = (page: Page) => page.locator('#slip').innerText()

/** 3日分の結果を、1日を1つの文にして読む。 */
async function readDays(page: Page) {
  await page.locator('#records-button').click()
  const days = await page.locator('#days li').evaluateAll((all) => all.map((day) => [...day.children].map((e) => e.textContent).join(' ')))
  await page.locator('#records form button').click()
  return days
}

test.beforeEach(({ page }) => openGame(page, 'omikuji'))

test('引いたあとはボタンが消え、開き直しても同じ結果が出る', async ({ page }) => {
  await expect(page.locator('#slip')).toBeHidden()
  await draw(page)
  const first = await result(page)
  await expect(page.locator('#message')).toContainText(await page.locator('#rank').innerText())
  await expect(page.locator('#draw')).toBeHidden()
  await expect(page.locator('#slip')).toBeFocused()
  await page.locator('#rank').click()
  await expect(page.locator('#slip')).toBeVisible()
  await reload(page)
  await expect(page.locator('#draw')).toBeHidden()
  expect(await result(page)).toBe(first)
})

test('ラッキータイムを時と分で出す。数字を出していたころに引いた日も、結果を変えずに時刻を出す', async ({ page }) => {
  await draw(page)
  const first = await result(page)
  await expect(page.locator('#time')).toHaveText(/^\d{1,2}:\d\d$/)
  await page.evaluate(() => {
    const [{ time: _, ...rest }] = JSON.parse(localStorage.getItem('omikuji-drawn')!)
    localStorage.setItem('omikuji-drawn', JSON.stringify([{ ...rest, number: 41 }]))
  })
  const withoutTime = (text: string) => text.replace(/\d{1,2}:\d\d/, '')
  await reload(page)
  await expect(page.locator('#time')).toHaveText(/^\d{1,2}:\d\d$/)
  const old = await result(page)
  expect(withoutTime(old)).toBe(withoutTime(first))
  await reload(page)
  expect(await result(page)).toBe(old)
})

test('振っている間は結果を見せず、途中で閉じても、引いたことになる', async ({ page }) => {
  await page.locator('#box').click()
  await page.clock.runFor(500)
  await expect(page.locator('#slip')).toBeHidden()
  expect((await readDays(page))[0]).toContain('引いていません')
  await reload(page)
  await expect(page.locator('#slip')).toBeVisible()
})

test('日付が変わると、開いたままでも新しく引ける。結果は3日分残る', async ({ page }) => {
  expect(await readDays(page)).toEqual([0, 1, 2].map(() => expect.stringContaining('引いていません')))
  const drawn: string[] = []
  for (let day = 0; day < 4; day++) {
    await expect(page.locator('#draw')).toBeVisible()
    await draw(page)
    drawn.unshift(`${await page.locator('#rank').innerText()} ${await page.locator('#words').innerText()}`)
    const days = await readDays(page)
    const expected = [...drawn, '引いていません', '引いていません'].slice(0, 3)
    expect(days.map((text, i) => text.endsWith(expected[i]))).toEqual([true, true, true])
    expect(days[0].startsWith(await page.locator('#date').innerText())).toBe(true)
    await page.clock.fastForward(DAY_MS)
  }
  // 1日あけると、引かなかった日も空けて並ぶ
  await page.clock.fastForward(DAY_MS)
  const days = await readDays(page)
  expect(days[0]).toContain('引いていません')
  expect(days[1]).toContain('引いていません')
  expect(days[2].endsWith(drawn[0])).toBe(true)
})

test('保存できないブラウザでも引けて、開き直しても同じ結果になる', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('禁止') } })
  })
  await reload(page)
  await draw(page)
  const first = await result(page)
  expect((await readDays(page))[0]).not.toContain('引いていません')
  await reload(page)
  await draw(page)
  expect(await result(page)).toBe(first)
})

test('今日のゲームは、アイコンと名前のボタンで出し、押すと弾んでから開く', async ({ page }) => {
  await draw(page)
  await expect(page.locator('#game')).toHaveCSS('text-decoration-line', 'none')
  await expect.poll(() => page.locator('#game img').evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  // 開く前の見た目を確かめるために、1回だけ移動を止める
  await page.evaluate(() => addEventListener('click', (event) => event.preventDefault(), { once: true }))
  await page.locator('#game').click()
  await expect(page.locator('#game')).toHaveClass('chosen')
  const name = await page.locator('#game').innerText()
  await page.locator('#game').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で引けて、引く前もあとも1画面に収まる', async ({ page }) => {
    const fits = async (selector: string) => {
      const { y, height } = (await page.locator(selector).boundingBox())!
      expect(y + height).toBeLessThanOrEqual(PHONE.viewport.height)
    }
    await fits('#draw')
    await page.locator('#box').tap()
    await page.clock.runFor(DRAW_MS)
    await expect(page.locator('#slip')).toBeVisible()
    await fits('#slip')
  })
})
