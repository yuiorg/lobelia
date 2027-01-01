import { PHONE, expect, test } from './support.ts'

test('引き出しは、はじめは閉まっていて、押すと開き、ゲームから戻っても開いている', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  const game = page.getByRole('link', { name: 'リバーシ' })
  await expect(front).toHaveAttribute('aria-expanded', 'false')
  await expect(front).toHaveText('ひらく', { useInnerText: true })
  await expect(game).toBeHidden()
  await expect(front).toBeInViewport({ ratio: 1 })

  await front.click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(front).toHaveText('しめる', { useInnerText: true })
  await expect(game).toBeVisible()

  await game.click()
  await page.getByRole('link', { name: 'ゲーム一覧' }).click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(game).toBeVisible()
})

test('閉めると、次に開いたときも閉まっている', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  await front.click()
  await front.click()
  await expect(page.locator('.drawer')).toBeHidden()
  await page.reload()
  await expect(front).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.drawer')).toBeHidden()
  expect(await page.locator('.drawer').evaluate((drawer) => drawer.clientHeight)).toBe(0)
})

test('お気に入りを付けても、引き出しは閉まらない', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  await front.click()
  await page.getByRole('button', { name: 'リバーシをお気に入りにする' }).click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
})

test('キーボードでも開け閉めでき、閉まっている間は中のゲームを選ばない', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: '更新情報' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(front).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(front).toBeFocused()
  await page.keyboard.press('Space')
  await expect(front).toHaveAttribute('aria-expanded', 'false')
})

test('机の下の物は、引き出しを開けると見えなくなり、閉めると戻る', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  const shown = () => page.locator('main').evaluate((main) => getComputedStyle(main, '::after').visibility)
  expect(await shown()).toBe('visible')
  await front.click()
  await expect.poll(shown).toBe('hidden')
  await front.click()
  await expect.poll(shown).toBe('visible')
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で開け閉めでき、閉めると、閉まった引き出しが見えている', async ({ page }) => {
    await page.goto('')
    const front = page.getByRole('button', { name: '引き出し' })
    await front.tap()
    await expect(page.getByRole('link', { name: 'ブロック崩し' })).toBeVisible()
    await front.tap()
    await expect(page.locator('.drawer')).toBeHidden()
    await expect(front).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
  })
})
