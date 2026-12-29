import { readdirSync } from 'node:fs'
import { PHONE, expect, test } from './support.ts'

/** games/ に置いたゲームは、ここのテストの対象に自動で入る。 */
const games = readdirSync('games')

test('一覧ページから、すべてのゲームを開いて戻れる', async ({ page }) => {
  await page.goto('')
  await expect(page.locator('li a')).toHaveCount(games.length)
  for (const game of games) {
    const link = page.locator(`a[href="./games/${game}/index.html"]`)
    const name = (await link.textContent())!
    await link.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page).toHaveTitle(name)
    await page.getByRole('link', { name: 'ゲーム一覧' }).click()
    await expect(page.locator('li a')).toHaveCount(games.length)
  }
})

for (const game of games) {
  test(`${game}: 音のボタンがあれば、選んだ設定が次に開いたときも残る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const button = page.locator('#sound')
    test.skip((await button.count()) === 0, '音のボタンがない')
    await expect(button).toHaveText('音 オン')
    await button.click()
    await expect(button).toHaveText('音 オフ')
    await page.reload()
    await expect(button).toHaveText('音 オフ')
    await button.click()
    await expect(button).toHaveText('音 オン')
  })
}

test.describe('スマホ', () => {
  test.use(PHONE)

  for (const game of games) {
    test(`${game}: 横にはみ出さない`, async ({ page }) => {
      await page.goto(`games/${game}/index.html`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
    })
  }
})
