import type { Page } from '@playwright/test'
import { createGame, formatGame, parseGame } from '../games/blackjack/game.ts'
import type { Game } from '../games/blackjack/game.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, openGame, readRecords, reload, resultRows, spoken, test } from './support.ts'

const current = async (page: Page) => parseGame(await page.evaluate(() => localStorage.getItem('blackjack-game')))!

/** 1（A）から 13（K）の数字で手と次に引くカードを決めて、あなたの番から始める。 */
async function openWith(page: Page, you: number[], dealer: number[], draws: number[], changes: Partial<Game> = {}) {
  const left = Array.from({ length: 52 }, (_, card) => card)
  const take = (ranks: number[]) => ranks.map((rank) => left.splice(left.findIndex((card) => card % 13 === rank - 1), 1)[0])
  const cards = { you: take(you), dealer: take(dealer) }
  const next = take(draws)
  const game: Game = { ...createGame(), chips: 900, bet: 100, phase: 'play', ...cards, deck: [...left, ...next.reverse()], ...changes }
  await page.evaluate((saved) => localStorage.setItem('blackjack-game', saved), formatGame(game))
  await reload(page)
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const message = (page: Page) => page.locator('#message')

test.beforeEach(({ page }) => openGame(page, 'blackjack'))

test('かける額を選んで配ると、2枚ずつ出て、相手の2枚目は裏のまま聞かれる', async ({ page }) => {
  await expect(message(page)).toHaveText('チップをいくつかける？')
  await press(page, '200')
  await press(page, '配る')
  await expect(spoken(page, '#chips')).toHaveText('チップ 800')
  await expect(page.locator('#actions button')).toHaveCount(0)
  await page.clock.runFor(3000)
  const game = await current(page)
  expect(game).toMatchObject({ phase: 'play', bet: 200 })
  await expect(page.locator('#you .card')).toHaveCount(2)
  await expect(page.locator('#dealer .card')).toHaveCount(2)
  await expect(page.locator('#dealer').getByRole('img', { name: '裏向きのカード' })).toHaveCount(1)
  await expect(page.locator('#dealer-total')).toContainText('＋？')
  await expect(page.getByRole('button', { name: '引く', exact: true })).toBeVisible()
})

test('止めると相手が17以上まで引き、勝つとチップが増えて、次の回へ進む', async ({ page }) => {
  await openWith(page, [10, 9], [13, 2], [3, 3])
  await expect(message(page)).toHaveText('もう21に近い。止める？ 引く？')
  await press(page, '止める')
  await page.clock.runFor(380)
  // 結果が出るまでは、増えたチップも見せない
  await expect(spoken(page, '#chips')).toHaveText('チップ 900')
  await page.clock.runFor(3000)
  await expect(page.locator('#dealer .card')).toHaveCount(4)
  await expect(page.locator('#dealer-total')).toHaveText('18')
  await expect(page.locator('#notice')).toHaveText('勝ち！+100')
  await expect(message(page)).toContainText('あなた 19、相手 18')
  await expect(spoken(page, '#chips')).toHaveText('チップ 1100')
  await press(page, '次へ')
  await expect(page.locator('#round')).toHaveText('2／10回')
  await expect(page.locator('.hand .card')).toHaveCount(0)
})

test('引いて21をこえると、その場で負ける', async ({ page }) => {
  await openWith(page, [10, 4], [13, 2], [2, 12])
  await expect(message(page)).toHaveText('21をこえたら負け。引く？ 止める？')
  await press(page, '引く')
  await page.clock.runFor(1000)
  await expect(page.locator('#your-total')).toHaveText('16')
  // 2倍は、最初の2枚のときだけ
  await expect(page.getByRole('button', { name: '2倍で1枚' })).toHaveCount(0)
  await press(page, '引く')
  await page.clock.runFor(3000)
  await expect(page.locator('#your-total')).toHaveText('26')
  await expect(page.locator('#notice')).toHaveText('負け−100')
  await expect(page.locator('#dealer .card')).toHaveCount(2)
  await expect(message(page)).toContainText('21をこえた')
})

test('2倍にすると、1枚だけ引いて勝負になる', async ({ page }) => {
  await openWith(page, [5, 6], [13, 7], [9])
  await expect(message(page)).toHaveText('次の1枚では、21をこえない。引く？')
  await press(page, '2倍で1枚')
  await expect(spoken(page, '#bet')).toHaveText('かけたチップ 200')
  await page.clock.runFor(3000)
  await expect(page.locator('#notice')).toHaveText('勝ち！+200')
  expect(await current(page)).toMatchObject({ chips: 1200, phase: 'done' })
})

test('10回終わると結果が出て、残ったチップが記録に載り、もう一度遊べる', async ({ page }) => {
  const outcomes = [...Array(5).fill('win'), ...Array(3).fill('lose'), 'draw']
  await openWith(page, [10, 9], [13, 8], [], { round: 10, chips: 1300, outcomes })
  await press(page, '止める')
  await page.clock.runFor(3000)
  await press(page, '結果を見る')
  await page.clock.runFor(COUNT_MS)
  await expect(page.getByRole('dialog', { name: '10回 終わり！' })).toBeVisible()
  expect(await endingOf(page)).toMatchObject({ score: 'チップ1500', record: true })
  expect(await resultRows(page)).toEqual(['勝ち 6回', '引き分け 1回', '負け 3回'])
  const records = ['最高記録: 1位 チップ1500。直近3回: 前回 チップ1500']
  expect(await readRecords(page)).toEqual(records)
  // 開き直しても、記録は増えない
  await reload(page)
  await press(page, '結果を見る')
  expect(await readRecords(page)).toEqual(records)
  await press(page, 'もう一度')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator('#round')).toHaveText('1／10回')
  await expect(spoken(page, '#chips')).toHaveText('チップ 1000')
})

test('全部かけて負けると、途中でも終わる', async ({ page }) => {
  await openWith(page, [10, 7], [13, 8], [], { chips: 0, bet: 1000 })
  await press(page, '止める')
  await page.clock.runFor(3000)
  await press(page, '結果を見る')
  await expect(page.getByRole('dialog', { name: 'チップがなくなった' })).toBeVisible()
  expect(await readRecords(page)).toEqual(['最高記録: なし。直近3回: 前回 チップ0'])
})

test('全部かけて勝った次の回は、全部のままにしない', async ({ page }) => {
  // 最初の2枚で21になる並び
  await page.evaluate(() => {
    let n = 5
    Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
  })
  await press(page, '全部')
  await press(page, '配る')
  await page.clock.runFor(3000)
  await expect(page.locator('#notice')).toHaveText('ブラックジャック！+1500')
  await press(page, '次へ')
  await expect(page.getByRole('button', { name: '100', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '全部', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('持っている分より多い額は選べず、全部かけられる', async ({ page }) => {
  await openWith(page, [10, 9], [13, 8], [], { chips: 0, bet: 150 })
  await press(page, '止める')
  await page.clock.runFor(3000)
  await press(page, '次へ')
  await expect(page.getByRole('button', { name: '500', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '100', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await press(page, '全部')
  await press(page, '配る')
  expect((await current(page)).bet).toBe(300)
})

test('途中で開き直しても、同じ手から続けられる', async ({ page }) => {
  await openWith(page, [5, 6], [13, 7], [2, 3])
  await press(page, '引く')
  const before = await current(page)
  await reload(page)
  expect(await current(page)).toEqual(before)
  await expect(page.locator('#you .card')).toHaveCount(3)
  await expect(page.getByRole('button', { name: '引く', exact: true })).toBeVisible()
})

test('遊び方を開いている間は相手が待ち、閉じると続く', async ({ page }) => {
  await openWith(page, [10, 9], [13, 2], [3, 3])
  await press(page, '止める')
  await page.locator('#help-button').click()
  await page.clock.runFor(5000)
  await expect(page.locator('#notice')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return page.locator('#notice').isVisible()
    }, { intervals: [10], timeout: 5000 })
    .toBe(true)
})

test('キーボードだけで、最後まで遊べる', async ({ page }) => {
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: '配る' }).focus()
  const panel = page.locator('#panel')
  for (let i = 0; i < 100 && !(await panel.isVisible()); i++) {
    // かける額を選ぶところでは、額のボタンが先にあるので「配る」まで進む
    if (await page.locator('.bets').isVisible()) await page.getByRole('button', { name: '配る' }).focus()
    await page.keyboard.press('Enter')
    await page.clock.runFor(5000)
  }
  await expect(panel).toBeVisible()
  await expect(page.locator('#again')).toBeFocused()
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で遊べて、枚数が増えてもカードがはみ出さない', async ({ page }) => {
    await page.getByRole('button', { name: '配る' }).tap()
    await page.clock.runFor(3000)
    expect((await current(page)).phase).toBe('play')
    await openWith(page, [1, 1, 1, 1, 2, 2, 2], [3, 3], [])
    const stage = (await page.locator('.stage').boundingBox())!
    // カードが配られる動きの途中は、置く場所から外れている
    await page.locator('#you').evaluate((you) => Promise.all(you.getAnimations({ subtree: true }).map(({ finished }) => finished)))
    for (const card of await page.locator('#you .card').all()) {
      const box = (await card.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(stage.x)
      expect(box.x + box.width).toBeLessThanOrEqual(stage.x + stage.width)
    }
  })
})
