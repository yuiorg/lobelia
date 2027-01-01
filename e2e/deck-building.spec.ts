import type { Page } from '@playwright/test'
import type { Battle } from '../games/deck-building/battle.ts'
import type { CardId } from '../games/deck-building/cards.ts'
import { startGame } from '../games/deck-building/game.ts'
import type { Game } from '../games/deck-building/game.ts'
import { PHONE, expect, openGame, reload, spoken, test } from './support.ts'

/** 敵の番や決着の動きが、必ず終わる時間。 */
const WAIT_MS = 6000

const card = (page: Page, index: number) => page.locator('#hand .card').nth(index)
const current = (page: Page): Promise<Game> => page.evaluate(() => JSON.parse(localStorage.getItem('deck-building-game')!))

/** 途中まで進めた冒険から始める。敵の行動は、スライムの1つ目（ふつうで8ダメージ）になる。 */
async function openAt(page: Page, change: Partial<Game>, hand: CardId[], battle: Partial<Battle> = {}, enemyHp = 30) {
  const game = startGame('normal', 5)
  const cards = hand.map((id) => ({ id, up: false }))
  const enemy = { ...game.battle.enemy, hp: enemyHp }
  const saved = { ...game, ...change, battle: { ...game.battle, enemyId: 'slime', enemy, hand: cards, ...battle } }
  await page.evaluate((saved) => localStorage.setItem('deck-building-game', saved), JSON.stringify(saved))
  await reload(page)
}

test.beforeEach(({ page }) => openGame(page, 'deck-building'))

test('難しさを選んで始め、カードを使い、番を終えると敵が行動する', async ({ page }) => {
  await expect(page.locator('#close')).toBeHidden()
  await page.locator('#chooser label', { hasText: 'やさしい' }).click()
  await page.locator('#start').click()
  await expect(spoken(page, '#progress')).toHaveText('森 1/9戦目 やさしい')
  await expect(page.locator('#hand .card')).toHaveCount(5)

  await openAt(page, {}, ['slash', 'guard', 'finisher'])
  await expect(spoken(page, '#intent')).toHaveText('次の行動: 8ダメージ')
  await card(page, 0).click()
  await expect(page.locator('#enemy .hp')).toContainText('体力 24/')
  await expect(spoken(page, '#energy')).toHaveText('エネルギー 2')
  // 足りないカードは使えず、理由が出る。Playwright が待たないように force を付ける
  await card(page, 1).click({ force: true })
  await expect(page.locator('#message')).toContainText('エネルギーが足りません')
  await card(page, 0).click()
  await expect(page.locator('#player .hp')).toContainText('守り5')
  await page.locator('#end').click()
  // 敵の番の間は、続けて押しても2回終わらない
  await page.locator('#end').click()
  await page.clock.runFor(WAIT_MS)
  await expect(page.locator('#player .hp .spoken')).toHaveText('体力 57/60')
  await expect(spoken(page, '#energy')).toHaveText('エネルギー 3')
  await expect(page.locator('#hand .card')).toHaveCount(5)
  await expect(spoken(page, '#intent')).toContainText('守り5')
  expect((await current(page)).battle.step).toBe(1)
})

test('勝つとカードを1枚選んでデッキに加え、次の戦いへ進む', async ({ page }) => {
  await openAt(page, {}, ['slash'], {}, 6)
  await card(page, 0).click()
  await expect(page.locator('#choice')).toBeHidden()
  await page.clock.runFor(WAIT_MS)
  await expect(spoken(page, '#choice-title')).toHaveText('勝った！')
  // 選ぶ前に閉じても、同じカードから選べる
  const names = await page.locator('#choice-cards b').allTextContents()
  await reload(page)
  await expect(page.locator('#choice-cards b')).toHaveText(names)
  await page.locator('#choice-cards .card').nth(1).click()
  await expect(page.locator('#choice')).toBeHidden()
  await expect(page.locator('#deck')).toHaveAccessibleName('デッキ11')
  await expect(spoken(page, '#progress')).toContainText('2/9戦目')
  const { deck, offers } = await current(page)
  expect(deck).toHaveLength(11)
  expect(offers).toEqual([])
})

test('休憩で、確かめてからカードを強化できる', async ({ page }) => {
  await openAt(page, { fight: 1, phase: 'camp', hp: 30 }, [], {}, 0)
  await expect(page.locator('#choice-actions button').first()).toHaveAccessibleName('休む（体力＋24）')
  await page.getByRole('button', { name: 'カードを強化する' }).click()
  await page.locator('#choice-cards .card').first().click()
  await page.getByRole('button', { name: '戻る' }).click()
  expect((await current(page)).phase).toBe('camp')
  await page.locator('#choice-cards .card').first().click()
  await page.getByRole('button', { name: '強化する' }).click()
  const { deck, fight, phase } = await current(page)
  expect(deck.filter(({ up }) => up)).toHaveLength(1)
  expect([fight, phase]).toEqual([2, 'battle'])
  await expect(page.locator('#enemy-name')).toHaveText('ボス 森の大グマ')
})

test('休憩で、休むか、カードを捨てられる', async ({ page }) => {
  const camp = { fight: 1, phase: 'camp', hp: 30 } as const
  await openAt(page, camp, [], {}, 0)
  await page.getByRole('button', { name: '休む' }).click()
  await expect(page.locator('#player .hp .spoken')).toHaveText('体力 54/60')
  await openAt(page, camp, [], {}, 0)
  await page.getByRole('button', { name: 'カードを1枚捨てる' }).click()
  await page.locator('#choice-cards .card').first().click()
  await page.getByRole('button', { name: '捨てる', exact: true }).click()
  await expect(page.locator('#deck')).toHaveAccessibleName('デッキ9')
})

test('負けると結果が出て、もう一度遊べる。記録が残る', async ({ page }) => {
  const player = { ...startGame('normal', 5).battle.player, hp: 5 }
  await openAt(page, { fight: 3, hp: 5 }, [], { player })
  await page.locator('#end').click()
  await page.clock.runFor(WAIT_MS)
  await expect(spoken(page, '#choice-title')).toHaveText('ゲームオーバー')
  await expect(spoken(page, '#choice-text')).toContainText('最高3勝')
  await expect(spoken(page, '#choice-records')).toHaveText('最高記録: 1位 3勝。直近の記録: 3勝')
  await page.getByRole('button', { name: 'デッキを見る' }).click()
  await expect(page.locator('#choice-cards .card')).toHaveCount(10)
  await expect(page.locator('#choice-records')).toBeHidden()
  await page.getByRole('button', { name: '戻る' }).click()
  await page.getByRole('button', { name: 'もう一度' }).click()
  await expect(spoken(page, '#progress')).toContainText('1/9戦目')
  await expect(page.locator('#player .hp .spoken')).toHaveText('体力 60/60')
  await page.locator('#new').click()
  await expect(page.locator('#chooser small .spoken')).toHaveText('最高3勝')
})

test('最後のボスに勝つとクリアになり、開き直すと新しい冒険になる', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('deck-building-record-normal', '0-4'))
  await openAt(page, { fight: 8 }, ['slash'], {}, 6)
  await card(page, 0).click()
  await page.clock.runFor(WAIT_MS)
  await expect(spoken(page, '#choice-title')).toHaveText('全部の敵に勝った！')
  await expect(spoken(page, '#choice-text')).toContainText('クリア1回')
  await reload(page)
  await expect(page.locator('#chooser')).toBeVisible()
  await expect(page.locator('#chooser small .spoken')).toHaveText('クリア1回')
  await expect(spoken(page, '#level-records')).toHaveText('最高記録: 1位 クリア、残り体力60、2位 4勝。直近の記録: クリア、残り体力60')
})

test('敵の番の途中で閉じても、番が終わったところから続けられる', async ({ page }) => {
  await openAt(page, {}, ['slash'])
  await page.locator('#end').click()
  await page.clock.runFor(100)
  const { battle } = await current(page)
  await reload(page)
  expect((await current(page)).battle).toEqual(battle)
  await expect(page.locator('#player .hp .spoken')).toHaveText('体力 52/60')
  await expect(page.locator('#hand .card')).toHaveCount(5)
})

test('やり直すを開いても、閉じれば続けられる', async ({ page }) => {
  await openAt(page, {}, ['slash'])
  await page.locator('#new').click()
  await page.locator('#chooser label', { hasText: 'むずかしい' }).click()
  await page.keyboard.press('1')
  await page.keyboard.press('Escape')
  await expect(page.locator('#chooser')).toBeHidden()
  const { level, battle } = await current(page)
  expect([level, battle.hand.length]).toEqual(['normal', 1])
})

test('印を押すと説明が出る。山札と捨て札を見られる', async ({ page }) => {
  await openAt(page, {}, ['poison'])
  await card(page, 0).click()
  await page.locator('#enemy .chip').click()
  await expect(page.locator('#message')).toContainText('番のはじめに5ダメージ')
  await page.locator('#draw').click()
  await expect(spoken(page, '#choice-title')).toHaveText('山札')
  await page.getByRole('button', { name: '戻る' }).click()
  await page.locator('#discard').click()
  await expect(page.locator('#choice-cards b')).toHaveText(['毒の小びん'])
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.locator('#choice')).toBeHidden()
})

test('キーボードだけで遊べる', async ({ page }) => {
  await openAt(page, {}, ['guard', 'slash'])
  await page.keyboard.press('2')
  await expect(page.locator('#enemy .hp')).toContainText('体力 24/')
  await page.keyboard.press('e')
  await page.clock.runFor(WAIT_MS)
  expect((await current(page)).battle.step).toBe(1)
})

test.describe('スマホ', () => {
  test.use({ ...PHONE, viewport: { width: 375, height: 660 } })

  test('指で使え、手札とボタンが1画面に収まる', async ({ page }) => {
    await openAt(page, {}, ['chase', 'ram', 'focus', 'drain', 'thorns', 'slash'])
    await expect(page.locator('#end')).toBeInViewport({ ratio: 1 })
    await card(page, 5).tap()
    await expect(page.locator('#enemy .hp')).toContainText('体力 24/')
    await page.locator('#end').tap()
    await page.clock.runFor(WAIT_MS)
    expect((await current(page)).battle.step).toBe(1)
  })
})
