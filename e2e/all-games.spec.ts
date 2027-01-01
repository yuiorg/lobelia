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
    await expect(button).toHaveAccessibleName('音 オン')
    await button.click()
    await expect(button).toHaveAccessibleName('音 オフ')
    await page.reload()
    await expect(button).toHaveAccessibleName('音 オフ')
    await button.click()
    await expect(button).toHaveAccessibleName('音 オン')
  })
}

for (const game of games) {
  test(`${game}: 絵だけのボタンにも、読み上げの名前がある`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const nameless = await page.locator('button:has(.icon), a:has(.icon)').evaluateAll((all) =>
      all.filter((element) => !element.getAttribute('aria-label')).map((element) => element.outerHTML),
    )
    expect(nameless).toEqual([])
  })
}

for (const game of games) for (const name of ['遊び方', '記録']) {
  test(`${game}: ${name}はダイアログで出し、閉じるとゲームに戻る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const help = page.getByRole('dialog', { name })
    const button = page.getByRole('button', { name, exact: true })
    await expect(help).toBeHidden()

    await button.click()
    await expect(help).toBeVisible()
    await help.getByRole('button', { name: '閉じる' }).click()
    await expect(help).toBeHidden()

    // 枠の中を押しても閉じず、外を押すと閉じる
    await button.click()
    await help.getByRole('heading', { level: 2 }).click()
    await expect(help).toBeVisible()
    await page.mouse.click(3, 3)
    await expect(help).toBeHidden()

    // キーボードだけでも開いて閉じられ、元のボタンに戻る
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(help).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help).toBeHidden()
    await expect(button).toBeFocused()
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

    for (const name of ['遊び方', '記録']) test(`${game}: ${name}を指で開いて閉じられ、1画面に収まる`, async ({ page }) => {
      await page.goto(`games/${game}/index.html`)
      const help = page.getByRole('dialog', { name })
      await page.getByRole('button', { name, exact: true }).tap()
      await expect(help).toBeVisible()
      expect(await help.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true)
      await help.getByRole('button', { name: '閉じる' }).tap()
      await expect(help).toBeHidden()
    })
  }
})
