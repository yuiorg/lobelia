import type { Page } from '@playwright/test'
import { createGame, deal, formatGame, parseGame } from '../games/blackjack/game.ts'
import type { Game } from '../games/blackjack/game.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, openGame, readRecords, reload, resultRows, spoken, test } from './support.ts'

const current = async (page: Page) => parseGame(await page.evaluate(() => localStorage.getItem('blackjack-game')))!

/** ほかの3人の手。どれも、もう引かない。 */
const STANDING = [[9, 8], [12, 12], [11, 11]]
type Setup = { chips?: number; bet?: number; rivals?: number[][]; rivalChips?: number } & Partial<Pick<Game, 'round' | 'outcomes'>>

/** 1（A）から 13（K）の数字で、手と次に引くカードを決めて、あなたの番から始める。手が空の人は、休んでいる。 */
async function openWith(page: Page, you: number[], dealer: number[], draws: number[], setup: Setup = {}) {
  const { chips = 900, bet = 100, rivals = STANDING, rivalChips = 900, ...changes } = setup
  const left = Array.from({ length: 52 }, (_, card) => card)
  const take = (ranks: number[]) => ranks.map((rank) => left.splice(left.findIndex((card) => card % 13 === rank - 1), 1)[0])
  const players = [you, ...rivals].map((ranks, seat) => {
    const playing = ranks.length > 0
    return { chips: seat === 0 ? chips : playing ? rivalChips : 0, bet: seat === 0 ? bet : playing ? 100 : 0, cards: take(ranks), outcome: null }
  })
  const dealt = take(dealer)
  const next = take(draws)
  const game: Game = { ...createGame(), phase: 'play', players, dealer: dealt, deck: [...left, ...next.reverse()], ...changes }
  await page.evaluate((saved) => localStorage.setItem('blackjack-game', saved), formatGame(game))
  await reload(page)
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const message = (page: Page) => page.locator('#message')
/** 勝ち負けか、賭けたチップ。 */
const bet = (page: Page) => spoken(page, '#you .bet')
/** 手元のチップ。 */
const pile = (page: Page) => spoken(page, '#you .pile')
const rival = (page: Page, name: string) => page.getByRole('region', { name })
/** ほかの3人とディーラーの番が終わるまで。 */
const wait = (page: Page) => page.clock.runFor(6000)

test.beforeEach(({ page }) => openGame(page, 'blackjack'))

test('かける額を選んで配ると、4人とディーラーに2枚ずつ出て、ディーラーの2枚目は裏のまま聞かれる', async ({ page }) => {
  await expect(message(page)).toHaveText('チップをいくつかける？')
  await expect(pile(page)).toHaveText('持っているチップ 1000')
  await press(page, '200')
  await press(page, '配る')
  await expect(pile(page)).toHaveText('持っているチップ 800')
  await expect(page.locator('#actions button')).toHaveCount(0)
  await page.clock.runFor(3000)
  const game = await current(page)
  expect(game.phase).toBe('play')
  expect(game.players[0].bet).toBe(200)
  for (const hand of await page.locator('.hand').all()) await expect(hand.locator('.card')).toHaveCount(2)
  await expect(page.locator('.hand')).toHaveCount(5)
  await expect(page.getByRole('img', { name: '裏向きのカード' })).toHaveCount(1)
  await expect(page.locator('#dealer-total')).toContainText('＋？')
  await expect(page.getByRole('button', { name: '引く', exact: true })).toBeVisible()
})

test('持っているチップは、絵の山でも見えて、増えると山も変わる', async ({ page }) => {
  await openWith(page, [10, 9], [13, 8], [])
  const chips = page.locator('#you .pile .chips')
  await expect(chips).toBeVisible()
  const before = await chips.innerHTML()
  await press(page, '止める')
  await press(page, '結果までとばす')
  await expect(pile(page)).toHaveText('持っているチップ 1100')
  expect(await chips.innerHTML()).not.toBe(before)
  for (const name of ['どんぐり', 'ボタン', 'ほし']) await expect(rival(page, name).locator('.pile .chips')).toBeVisible()
})

test('止めると、ほかの3人、ディーラーの順に引き、勝つとチップが増えて、次の回へ進む', async ({ page }) => {
  // どんぐり 7+2+10=19、ボタンとほしは引かない、ディーラー 12+3+3=18
  await openWith(page, [10, 9], [13, 2], [2, 10, 3, 3], { rivals: [[3, 4], [12, 12], [11, 11]] })
  await expect(message(page)).toHaveText('もう21に近い。止める？ 引く？')
  await press(page, '止める')
  await expect(message(page)).toHaveText('どんぐりの番')
  await expect(page.locator('#dealer .down')).toHaveCount(1)
  // 結果が出るまでは、増えたチップも見せない
  await page.clock.runFor(1000)
  await expect(pile(page)).toHaveText('持っているチップ 900')
  await wait(page)
  await expect(rival(page, 'どんぐり').locator('.card')).toHaveCount(4)
  await expect(spoken(page, '[aria-label="どんぐり"] .bet')).toHaveText('勝ち！ +100')
  await expect(page.locator('#dealer .card')).toHaveCount(4)
  await expect(page.locator('#dealer-total')).toHaveText('18')
  await expect(bet(page)).toHaveText('勝ち！ +100')
  await expect(message(page)).toContainText('あなた 19、ディーラー 18')
  await expect(pile(page)).toHaveText('持っているチップ 1100')
  await press(page, '次へ')
  await expect(page.locator('#round')).toHaveText('2／10回')
  await expect(page.locator('.hand .card')).toHaveCount(0)
})

test('ほかの人の番は、結果までとばせる', async ({ page }) => {
  await openWith(page, [10, 9], [13, 2], [2, 10, 3, 3], { rivals: [[3, 4], [12, 12], [11, 11]] })
  await press(page, '止める')
  await press(page, '結果までとばす')
  await expect(bet(page)).toHaveText('勝ち！ +100')
  await expect(page.locator('#dealer .card')).toHaveCount(4)
  // とばしたあとに、前の動きの続きが出てこない
  await wait(page)
  await expect(message(page)).toContainText('ディーラー 18')
  await expect(page.locator('#actions button')).toHaveText(['次へ'])
})

test('チップがなくなった人は、お休みになる', async ({ page }) => {
  await openWith(page, [10, 9], [13, 8], [], { rivals: [[9, 8], [], [11, 11]] })
  await expect(spoken(page, '[aria-label="ボタン"] .bet')).toHaveText('お休み')
  await press(page, '止める')
  await wait(page)
  await expect(rival(page, 'ボタン').locator('.card')).toHaveCount(0)
  await expect(bet(page)).toHaveText('勝ち！ +100')
})

test('引いて21をこえると負ける', async ({ page }) => {
  await openWith(page, [10, 4], [13, 2], [2, 13, 5])
  await expect(message(page)).toHaveText('21をこえたら負け。引く？ 止める？')
  await press(page, '引く')
  await page.clock.runFor(1000)
  await expect(page.locator('#you .total')).toHaveText('16')
  // 2倍は、最初の2枚のときだけ
  await expect(page.getByRole('button', { name: '2倍で1枚' })).toHaveCount(0)
  await press(page, '引く')
  await wait(page)
  await expect(page.locator('#you .total')).toHaveText('26')
  await expect(bet(page)).toHaveText('負け −100')
  await expect(message(page)).toContainText('21をこえた')
})

test('2倍にすると、1枚だけ引いて勝負になる', async ({ page }) => {
  await openWith(page, [5, 6], [13, 7], [9])
  await expect(message(page)).toHaveText('次の1枚では、21をこえない。引く？')
  await press(page, '2倍で1枚')
  await expect(bet(page)).toHaveText('かけたチップ 200')
  await wait(page)
  await expect(bet(page)).toHaveText('勝ち！ +200')
  await expect(pile(page)).toHaveText('持っているチップ 1200')
})

test('遊び方で言葉を切り替えると、その場でボタンと説明が変わり、次に開いたときも同じになる', async ({ page }) => {
  await openWith(page, [1, 6], [13, 8], [])
  const help = page.getByRole('dialog', { name: '遊び方' })
  await page.locator('#help-button').click()
  await expect(help.getByRole('button', { name: 'やさしい言葉' })).toHaveAttribute('aria-pressed', 'true')
  await expect(help.getByText('21をこえたら負け')).toBeVisible()
  await expect(help.getByText('ナチュラル21は3:2')).toBeHidden()
  await help.getByRole('button', { name: '専門用語' }).click()
  await expect(help.getByText('21をこえたら負け')).toBeHidden()
  await expect(help.getByText('ナチュラル21は3:2')).toBeVisible()
  await help.getByRole('button', { name: '閉じる' }).click()
  const expert = ['ヒット', 'スタンド', 'ダブルダウン']
  await expect(page.locator('#actions button')).toHaveText(expert)
  await expect(page.locator('#you .total')).toHaveText('ソフト17')
  await reload(page)
  await expect(page.locator('#actions button')).toHaveText(expert)
  await page.locator('#help-button').click()
  await help.getByRole('button', { name: 'やさしい言葉' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#actions button')).toHaveText(['引く', '止める', '2倍で1枚'])
  await expect(page.locator('#you .total')).toHaveText('17')
})

test('画面の切り替えボタンで、遊び方を開かずに言葉を変えられる', async ({ page }) => {
  await openWith(page, [1, 6], [13, 2], [3, 3])
  const toggle = page.getByRole('switch', { name: '専門用語で表示' })
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('#actions button')).toHaveText(['ヒット', 'スタンド', 'ダブルダウン'])
  // 遊び方のほうも、同じ選び方になっている
  await expect(page.locator('#help .wording button[aria-pressed="true"]')).toHaveText('専門用語')
  // ほかの人の番に切り替えても、進みは止まらない
  await press(page, 'スタンド')
  await toggle.click()
  await wait(page)
  await expect(page.locator('#actions button')).toHaveText(['次へ'])
  // 結果が出たあとは、手はそのままで、文だけが変わる
  await expect(bet(page)).toHaveText('負け −100')
  await toggle.press('Enter')
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(bet(page)).toHaveText('負け −100')
})

test('10回終わると、4人の中での順位と結果が出て、残ったチップが記録に載り、もう一度遊べる', async ({ page }) => {
  const outcomes: Game['outcomes'] = [...Array(5).fill('win'), ...Array(3).fill('lose'), 'draw']
  await openWith(page, [10, 9], [13, 8], [], { round: 10, chips: 1300, outcomes })
  await press(page, '止める')
  await wait(page)
  await press(page, '結果を見る')
  await page.clock.runFor(COUNT_MS)
  await expect(page.getByRole('dialog', { name: 'チップがいちばん多い！' })).toBeVisible()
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
  await expect(pile(page)).toHaveText('持っているチップ 1000')
})

test('ほかの3人のほうが多ければ、その順位が出る', async ({ page }) => {
  await openWith(page, [10, 9], [13, 8], [], { round: 10, rivalChips: 2000, outcomes: Array(9).fill('draw') })
  await press(page, '止める')
  await press(page, '結果までとばす')
  await press(page, '結果を見る')
  await expect(page.getByRole('dialog', { name: '4人の中で4番目' })).toBeVisible()
})

test('全部かけて負けると、途中でも終わる', async ({ page }) => {
  await openWith(page, [10, 7], [13, 8], [], { chips: 0, bet: 1000 })
  await press(page, '止める')
  await wait(page)
  await press(page, '結果を見る')
  await expect(page.getByRole('dialog', { name: 'チップがなくなった' })).toBeVisible()
  expect(await readRecords(page)).toEqual(['最高記録: なし。直近3回: 前回 チップ0'])
})

test('全部かけて勝った次の回は、全部のままにしない', async ({ page }) => {
  const randomFrom = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647
  // 最初の2枚で21になる並びを探す
  let seed = 1
  while (deal(createGame(), 1000, randomFrom(seed)).players[0].outcome !== 'blackjack') seed++
  await page.evaluate((n) => {
    Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
  }, seed)
  await press(page, '全部')
  await press(page, '配る')
  await page.clock.runFor(10_000)
  await expect(bet(page)).toHaveText('ブラックジャック！ +1500')
  await press(page, '次へ')
  await expect(page.getByRole('button', { name: '100', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '全部', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('持っている分より多い額は選べず、全部かけられる', async ({ page }) => {
  await openWith(page, [10, 9], [13, 8], [], { chips: 0, bet: 150 })
  await press(page, '止める')
  await wait(page)
  await press(page, '次へ')
  await expect(page.getByRole('button', { name: '500', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '100', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await press(page, '全部')
  await press(page, '配る')
  expect((await current(page)).players[0].bet).toBe(300)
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

test('遊び方を開いている間はほかの人が待ち、閉じると続く', async ({ page }) => {
  await openWith(page, [10, 9], [13, 2], [3, 3])
  await press(page, '止める')
  await page.locator('#help-button').click()
  await page.clock.runFor(10_000)
  await expect(page.locator('#dealer .down')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return bet(page).textContent()
    }, { intervals: [10], timeout: 5000 })
    .toBe('勝ち！ +100')
})

test('キーボードだけで、最後まで遊べる', async ({ page }) => {
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: '配る' }).focus()
  const panel = page.locator('#panel')
  for (let i = 0; i < 200 && !(await panel.isVisible()); i++) {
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

  test('指で遊べる', async ({ page }) => {
    await page.getByRole('button', { name: '配る' }).tap()
    await page.clock.runFor(3000)
    expect((await current(page)).phase).toBe('play')
  })

  for (const [name, width, height] of [['小さい画面', 360, 640], ['アドレス欄が出ている画面', 375, 553], ['横向き', 740, 360]] as const) {
    test(`${name}でも、枚数が増えても、重なったりはみ出したりしない`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await openWith(page, [1, 1, 1, 1, 2, 2, 2], [6, 6], [], { rivals: [[3, 3, 3, 3, 2], [4, 4, 4, 4], [5, 5, 5, 5]] })
      // カードが配られる動きの途中は、置く場所から外れている
      await page.locator('.stage').evaluate((stage) => Promise.all(stage.getAnimations({ subtree: true }).map(({ finished }) => finished)))
      const boxOf = async (selector: string) => (await page.locator(selector).boundingBox())!
      const expectInside = async (inner: string, outer: { x: number; y: number; width: number; height: number }) => {
        for (const part of await page.locator(inner).all()) {
          const box = (await part.boundingBox())!
          expect(box.x, inner).toBeGreaterThanOrEqual(outer.x)
          expect(box.y, inner).toBeGreaterThanOrEqual(outer.y)
          expect(box.x + box.width, inner).toBeLessThanOrEqual(outer.x + outer.width)
          expect(box.y + box.height, inner).toBeLessThanOrEqual(outer.y + outer.height)
        }
      }
      await expectInside('.seat, .dealer', await boxOf('.stage'))
      await expectInside('#you .card, #you .pile, #you .bet', await boxOf('#you'))
      await expectInside('#dealer .card', await boxOf('.dealer'))
      await expectInside('#actions button, #message', { x: 0, y: 0, width, height })
      // 切り替えボタンは、ディーラーの合計やカード、ほかの3人と重ならない
      const toggle = await boxOf('.wording-switch')
      for (const other of await page.locator('#dealer-total, #dealer .card, #rivals .seat, #you, #round').all()) {
        const box = (await other.boundingBox())!
        const apart = box.x + box.width <= toggle.x || toggle.x + toggle.width <= box.x || box.y + box.height <= toggle.y || toggle.y + toggle.height <= box.y
        expect(apart).toBe(true)
      }
      if (width < height) {
        // 上から、ディーラー、ほかの3人、あなた、文の順に、重ならずに並ぶ
        let bottom = 0
        for (const part of ['.dealer', '#rivals', '#you', '#message']) {
          const box = await boxOf(part)
          expect(box.y, part).toBeGreaterThanOrEqual(bottom)
          bottom = box.y + box.height
        }
      }
    })
  }
})
