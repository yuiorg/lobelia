import { PHONE, expect, test } from './support.ts'

test.use(PHONE)

test('まだ遊んでいなければ、どちらも空だとわかる', async ({ page }) => {
  await page.goto('')
  await page.getByRole('link', { name: '記録' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('記録')
  await expect(page.locator('main p')).toHaveText(['まだありません', 'まだありません'])
})

test('新記録が難しさと日付と一緒に並び、押すとそのゲームが開く', async ({ page }) => {
  await page.goto('')
  await page.evaluate(() => {
    const store = (key: string, score: number, date?: string) => localStorage.setItem(key, JSON.stringify({ best: [{ score, date }], recent: [] }))
    store('breakout-records', 1200, '2027-01-02')
    store('reversi-records-hard', 6, '2027-01-03')
    store('shooting-records', 900)
    // お休み中のゲームは、記録が残っていても出さない
    store('texas-poker-records', 900, '2027-01-03')
  })
  await page.goto('history.html')
  await expect(page.locator('#bests a')).toHaveText([/リバーシ.*つよい.*6個差で勝ち.*2027\/1\/3/, /ブロック崩し.*1200点.*2027\/1\/2/])
  await page.locator('#bests').getByRole('link', { name: 'リバーシ' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('リバーシ')
})
