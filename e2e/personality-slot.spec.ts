import type { Page } from '@playwright/test'
import { PHONE, expect, openGame, reload, test } from './support.ts'

const RESULT_MS = 900
const DAY_MS = 24 * 60 * 60 * 1000

const reel = (page: Page, i: number) => page.locator('.reel').nth(i)

/** 3本とも回して止め、結果が出るまで進める。 */
async function play(page: Page, order = [0, 1, 2]) {
  await page.locator('#start').click()
  for (const i of order) {
    await page.clock.runFor(430)
    await reel(page, i).click()
  }
  await page.clock.runFor(RESULT_MS)
  await expect(page.locator('#result')).toBeVisible()
}
const result = (page: Page) => page.locator('#result').innerText()

/** 窓の真ん中に見えている絵。 */
const shown = (page: Page) =>
  page.locator('.reel').evaluateAll((reels) =>
    reels.map((reel) => {
      const window = reel.querySelector('.window')!.getBoundingClientRect()
      const middle = window.top + window.height / 2
      const distance = (picture: Element) => Math.abs(picture.getBoundingClientRect().top + picture.getBoundingClientRect().height / 2 - middle)
      const [nearest] = [...reel.querySelectorAll('.picture')].sort((a, b) => distance(a) - distance(b))
      return { html: nearest.innerHTML, off: distance(nearest) }
    }),
  )

test.beforeEach(({ page }) => openGame(page, 'personality-slot'))

test('止めた絵のとおりの結果が出て、開き直しても変わらず、もう回せない', async ({ page }) => {
  await expect(page.locator('#result')).toBeHidden()
  await expect(reel(page, 0)).toBeDisabled()
  await play(page, [2, 0, 1])
  const pictures = await shown(page)
  expect(pictures.every(({ off }) => off < 1)).toBe(true)
  expect(await page.locator('#traits .picture').evaluateAll((all) => all.map((picture) => picture.innerHTML))).toEqual(pictures.map(({ html }) => html))
  await expect(page.locator('#result')).toBeFocused()
  await expect(page.locator('#progress')).toContainText('はじめて出たタイプ')

  const first = await result(page)
  await reload(page)
  expect(await result(page)).toBe(first)
  expect((await shown(page)).map(({ html }) => html)).toEqual(pictures.map(({ html }) => html))
  await expect(page.locator('#start')).toBeHidden()
  await expect(reel(page, 0)).toBeDisabled()
})

test('押した瞬間に真ん中にある絵で止まる', async ({ page }) => {
  await page.locator('#start').click()
  for (const i of [0, 1, 2]) {
    await page.clock.runFor(370)
    const { html } = (await shown(page))[i]
    await reel(page, i).click()
    await page.clock.runFor(300)
    const stopped = (await shown(page))[i]
    expect(stopped.html).toBe(html)
    expect(stopped.off).toBeLessThan(1)
  }
})

test('途中で閉じても、止めたリールは変わらず、残りだけを回せる', async ({ page }) => {
  await page.locator('#start').click()
  await page.clock.runFor(500)
  await reel(page, 1).click()
  await page.clock.runFor(300)
  const before = (await shown(page))[1].html
  await reload(page)
  expect((await shown(page))[1].html).toBe(before)
  await page.locator('#start').click()
  await expect(reel(page, 1)).toBeDisabled()
  for (const i of [0, 2]) {
    await page.clock.runFor(200)
    await reel(page, i).click()
  }
  await page.clock.runFor(RESULT_MS)
  await expect(page.locator('#result')).toBeVisible()
  expect((await shown(page))[1].html).toBe(before)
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
    expect(names).toContain(name)
    await expect(page.locator('#found-type b')).toHaveText(name)
  }
})

test('キーボードだけで回して止められ、押し続けても次のリールは止まらない', async ({ page }) => {
  await page.locator('#start').focus()
  await page.keyboard.press('Enter')
  await expect(reel(page, 0)).toBeFocused()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(reel(page, 0)).toBeDisabled()
  await expect(reel(page, 1)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(reel(page, 2)).toBeFocused()
  await page.keyboard.press('Enter')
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
    await fits('#start')
    await page.locator('#start').tap()
    for (const i of [0, 1, 2]) {
      await page.clock.runFor(300)
      await reel(page, i).tap()
    }
    await page.clock.runFor(RESULT_MS)
    await expect(page.locator('#result')).toBeVisible()
    await fits('#result')
  })
})
