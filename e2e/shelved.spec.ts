import { expect, test } from './support.ts'

test('お休み中のゲームは一覧になく、前のアドレスを開くと案内が出て、端末の記録は消えない', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drawer', 'open'))
  await page.goto('')
  await expect(page.locator('a[href*="deck-building"]')).toHaveCount(0)
  await page.evaluate(() => {
    localStorage.setItem('deck-building-game', '途中の冒険')
    localStorage.setItem('favorite-games', '["deck-building"]')
  })

  await page.goto('games/deck-building/index.html')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('デッキ構築カードゲーム')
  await expect(page.getByText('お休みしています')).toBeVisible()
  await page.getByRole('link', { name: 'ほかのゲームで遊ぶ' }).click()
  await expect(page).toHaveTitle('あそびのひきだし')

  // 戻したときにお気に入りのまま出るように、ほかのゲームに印を付けても消さない
  await page.getByRole('button', { name: 'リバーシをお気に入りにする' }).click()
  const saved = await page.evaluate(() => [localStorage.getItem('deck-building-game'), JSON.parse(localStorage.getItem('favorite-games')!)])
  expect(saved).toEqual(['途中の冒険', ['reversi', 'deck-building']])
})
