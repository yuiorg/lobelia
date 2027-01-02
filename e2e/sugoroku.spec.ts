import type { Page } from '@playwright/test'
import { GOAL, createGame, formatGame, optionsOf, parseGame, winnerOf } from '../games/sugoroku/game.ts'
import type { Game, Square } from '../games/sugoroku/game.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, openGame, readRecords, reload, seededRandom, spoken, test } from './support.ts'

/** サイコロが止まるまでの時間。 */
const ROLL_MS = 600

const current = async (page: Page) => parseGame(await page.evaluate(() => localStorage.getItem('sugoroku-game')))!

/** 何も起きない盤面に、指定したマスだけを置いて始める。 */
async function openWith(page: Page, squares: Record<number, Square>, changes: Partial<Game>) {
  const board = Array.from({ length: GOAL + 1 }, (_, i): Square => squares[i] ?? 'plain')
  const game = { ...createGame(seededRandom()), board, ...changes }
  await page.evaluate((saved) => localStorage.setItem('sugoroku-game', saved), formatGame(game))
  await reload(page)
}

const choice = (page: Page, steps: number) => page.locator(`button.choice[data-steps="${steps}"]`)
const player = (page: Page, name: string) => page.locator('#players p', { hasText: name })

/** ゴールしてから、回数を数え終わるまで。 */
const ENDING_MS = 1800 + COUNT_MS + 100

test.beforeEach(({ page }) => openGame(page, 'sugoroku'))

test('振ると2つの目が出て、止まるマスが光り、選んだ目だけ進んで相手の番になる', async ({ page }) => {
  await page.locator('#roll').click()
  await expect(page.locator('button.choice')).toHaveCount(0)
  await page.clock.runFor(ROLL_MS)
  const game = await current(page)
  const options = optionsOf(game)
  await expect(page.locator('button.choice')).toHaveCount(options.length)
  await expect(page.locator('.square[data-steps]')).toHaveCount(options.length)
  expect(game.rolls).toBe(1)
  await choice(page, options[0]).click()
  // 動いている間は、もう選べない
  await expect(page.locator('button.choice').last()).toBeDisabled()
  await page.clock.runFor(190 * (options[0] + 1))
  const after = await current(page)
  expect(after.positions[0]).toBeGreaterThan(0)
  expect(after).toMatchObject({ dice: null })
})

test('相手は自分で振って進み、また自分の番が来る', async ({ page }) => {
  await openWith(page, {}, { dice: [1, 2] })
  await choice(page, 2).click()
  await page.clock.runFor(8000)
  await expect(page.locator('#roll')).toBeVisible()
  const { positions, turn } = await current(page)
  expect(turn).toBe(0)
  expect(Math.min(positions[1], positions[2])).toBeGreaterThan(0)
  await expect(player(page, 'あなた')).toContainText('ゴールまで32マス')
})

test('光っているマスを押しても選べ、止まったマスの出来事が盤面の上に出る', async ({ page }) => {
  await openWith(page, { 28: 'pit' }, { positions: [25, 3, 4], dice: [3, 1] })
  await expect(page.getByRole('button', { name: '3マス進む、落とし穴！' })).toBeVisible()
  await page.locator('.square').nth(10).click()
  await expect(choice(page, 3)).toBeEnabled()
  await page.locator('.square').nth(28).click()
  await page.clock.runFor(190 * 4)
  await expect(page.locator('#notice')).toContainText('落とし穴！')
  await expect(spoken(page, '#message')).toHaveText('あなた、落とし穴！')
  await page.clock.runFor(1200)
  await expect(page.locator('#notice')).toBeHidden()
  await expect(player(page, 'あなた')).toContainText('ゴールまで34マス')
})

test('ゾロ目なら、足した数でも進める', async ({ page }) => {
  await openWith(page, { 10: 'again' }, { dice: [5, 5] })
  await choice(page, 10).click()
  await page.clock.runFor(6000)
  await expect(page.locator('#roll')).toBeVisible()
  expect(await current(page)).toMatchObject({ positions: [10, 0, 0], turn: 0 })
})

test('先にゴールすると勝ちになり、振った回数が最高記録に載って、もう一度遊べる', async ({ page }) => {
  await openWith(page, {}, { positions: [30, 3, 4], dice: [6, 1], rolls: 8 })
  await choice(page, 6).click()
  await page.clock.runFor(2000 + ENDING_MS)
  await expect(page.getByRole('dialog', { name: 'あなたの勝ち！' })).toBeVisible()
  expect(await endingOf(page)).toEqual({ score: '8回でゴール', record: true, ranking: ['1位 今回 8回でゴール', '2位 なし', '3位 なし'] })
  expect(await readRecords(page)).toEqual(['最高記録: 1位 8回でゴール。直近3回: 前回 8回でゴール'])
  // 開き直しても結果が出たままで、記録は増えない
  await reload(page)
  await expect(page.locator('#panel')).toBeVisible()
  expect(await readRecords(page)).toEqual(['最高記録: 1位 8回でゴール。直近3回: 前回 8回でゴール'])
  await page.locator('#again').click()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator('#roll')).toBeVisible()
  expect(await current(page)).toMatchObject({ positions: [0, 0, 0], rolls: 0 })
})

test('相手が先にゴールすると、残りのマスが直近の記録にだけ載る', async ({ page }) => {
  await openWith(page, {}, { positions: [20, 33, 4], dice: [1, 2], rolls: 5 })
  await choice(page, 2).click()
  await page.clock.runFor(8000)
  await expect(page.getByRole('dialog', { name: 'どんぐりの勝ち' })).toContainText('あと12マス')
  expect(await readRecords(page)).toEqual(['最高記録: なし。直近3回: 前回 負け、あと12マス'])
})

test('相手の番に早送りを押すと、次からの相手の番も速いままで、もう一度押すと戻る', async ({ page }) => {
  const fast = page.getByRole('button', { name: '早送り' })
  await expect(page.locator('#roll')).toBeVisible()
  await expect(fast).toBeHidden()
  await openWith(page, {}, { turn: 1 })
  await expect(fast).toHaveAttribute('aria-pressed', 'false')
  // 早送りしなければ、相手2人で5秒より長くかかる
  await page.clock.runFor(2500)
  await expect(page.locator('#roll')).toBeHidden()
  await openWith(page, {}, { turn: 1 })
  await fast.click()
  await expect(fast).toHaveAttribute('aria-pressed', 'true')
  await page.clock.runFor(2500)
  await expect(page.locator('#roll')).toBeVisible()
  await expect(fast).toBeHidden()
  const { positions, turn } = await current(page)
  expect(turn).toBe(0)
  expect(Math.min(positions[1], positions[2])).toBeGreaterThan(0)

  // 自分の番をはさんでも、開き直しても、早送りのまま
  await openWith(page, {}, { dice: [1, 2] })
  await choice(page, 2).click()
  // 自分の駒は、いつもの速さで動く
  await page.clock.runFor(190)
  await expect(fast).toBeHidden()
  await page.clock.runFor(190 + 2500)
  await expect(page.locator('#roll')).toBeVisible()
  expect((await current(page)).positions).not.toContain(0)

  // もう一度押すと、もとの速さに戻る
  await openWith(page, {}, { turn: 1 })
  await expect(fast).toHaveAttribute('aria-pressed', 'true')
  await fast.click()
  await expect(fast).toHaveAttribute('aria-pressed', 'false')
  await page.clock.runFor(2500)
  await expect(page.locator('#roll')).toBeHidden()
})

test('遊び方を開いている間は相手が待ち、閉じると続く', async ({ page }) => {
  await openWith(page, {}, { turn: 1 })
  await page.locator('#help-button').click()
  await page.clock.runFor(10_000)
  expect((await current(page)).positions).toEqual([0, 0, 0])
  await page.keyboard.press('Escape')
  await expect(page.locator('#help')).toBeHidden()
  // 閉じたことがゲームに伝わるのは少しあとなので、少しずつ進めて確かめる
  await expect
    .poll(async () => {
      await page.clock.runFor(1000)
      return (await current(page)).turn
    }, { intervals: [10], timeout: 5000 })
    .toBe(0)
})

test('振ったあとに開き直しても、目は変わらない', async ({ page }) => {
  await page.locator('#roll').click()
  const { dice } = await current(page)
  await reload(page)
  await expect(page.locator('button.choice').first()).toBeVisible()
  expect((await current(page)).dice).toEqual(dice)
})

test('キーボードだけで、最後まで遊べる', async ({ page }) => {
  await page.locator('#roll').focus()
  const finished = async () => winnerOf(await current(page)) >= 0
  for (let i = 0; i < 60 && (i === 0 || !(await finished())); i++) {
    await page.keyboard.press('Enter')
    await page.clock.runFor(ROLL_MS)
    await page.keyboard.press('Enter')
    await page.clock.runFor(20_000)
  }
  await expect(page.locator('#panel')).toBeVisible()
  await expect(page.locator('#again')).toBeFocused()
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で振って進め、3人の様子がはみ出さない', async ({ page }) => {
    await page.locator('#roll').tap()
    await page.clock.runFor(ROLL_MS)
    await page.locator('button.choice').first().tap()
    expect((await current(page)).dice).toBeNull()
    for (const box of await page.locator('#players p').all()) {
      expect(await box.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    }
  })
})
