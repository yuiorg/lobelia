import { expect, test } from './support.ts'

/** お休み中のゲームの、フォルダと名前。 */
const SHELVED = [
  ['deck-building', 'デッキ構築カードゲーム'],
  ['texas-poker', 'テキサスポーカー'],
]

for (const [game, name] of SHELVED) test(`${name}: お休み中のゲームは一覧になく、前のアドレスを開くと案内が出て、端末の記録は消えない`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drawer', 'open'))
  await page.goto('')
  await expect(page.locator(`a[href*="${game}"]`)).toHaveCount(0)
  await page.evaluate((game) => {
    localStorage.setItem(`${game}-game`, '途中のゲーム')
    localStorage.setItem('favorite-games', JSON.stringify([game]))
  }, game)

  await page.goto(`games/${game}/index.html`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  await expect(page.getByText('お休みしています')).toBeVisible()
  await page.getByRole('link', { name: 'ほかのゲームで遊ぶ' }).click()
  await expect(page).toHaveTitle('あそびのひきだし')

  // 戻したときにお気に入りのまま出るように、ほかのゲームに印を付けても消さない
  await page.getByRole('button', { name: 'リバーシをお気に入りにする' }).click()
  const saved = await page.evaluate((game) => [localStorage.getItem(`${game}-game`), JSON.parse(localStorage.getItem('favorite-games')!)], game)
  expect(saved).toEqual(['途中のゲーム', ['reversi', game]])
})
