import type { Page } from '@playwright/test'
import { createGame, play, tableOf } from '../games/solitaire/game.ts'
import type { Game } from '../games/solitaire/game.ts'
import { STOCK, TABLEAU } from '../games/solitaire/rules.ts'
import type { Move } from '../games/solitaire/rules.ts'
import { formatGame } from '../games/solitaire/saved.ts'
import { shuffleSolvable, solve } from '../games/solitaire/solver.ts'
import { PHONE, centerOf, createFinger, expect, openGame, reload, seededRandom, test } from './support.ts'

/** openGame と同じ順の乱数で配った、最初のゲームと、クリアまでの操作。 */
const first = createGame(shuffleSolvable(seededRandom(), 1), 1)
const solution = solve(tableOf(first), 1, 2000)!
const playAll = (moves: Move[]) => moves.reduce((game, move) => play(game, move)!, first)

/** 最初の操作のうち、カードを動かすもの。その前に山札をめくる回数も返す。 */
const firstMoveIndex = solution.findIndex((move) => move !== 'draw')
const firstMove = solution[firstMoveIndex] as Exclude<Move, 'draw'>

const card = (id: number) => `[data-card="${id}"]`

/** 動かすカード（まとめて動かすときは、いちばん下）と、置く先の置き場の、画面上の場所。 */
async function pointsOf(page: Page, game: Game, { from, count, to }: Exclude<Move, 'draw'>) {
  const { piles } = tableOf(game)
  const box = (await page.locator(card(piles[from].at(-count)!)).boundingBox())!
  const top = piles[to].at(-1)
  const target = await centerOf(page, top === undefined ? `.pile >> nth=${to}` : card(top))
  // 重なっていても見えている、左上をつかむ
  const start = { x: box.x + 10, y: box.y + 5 }
  return { start, end: { x: target.x - box.width / 2 + 10, y: target.y - box.height / 2 + 5 } }
}

async function drag(page: Page, game: Game, move: Exclude<Move, 'draw'>) {
  const { start, end } = await pointsOf(page, game, move)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 4 })
  await page.mouse.up()
}

/** 画面に出ているカードの、置き場と、表か裏か。読み上げの名前で調べる。 */
const names = (page: Page) => page.locator('.card').evaluateAll((all) => all.map((element) => element.getAttribute('aria-label')))

async function resume(page: Page, game: Game, elapsed = 0) {
  // ページを離れるときの保存で上書きされないように、開く直前に書き込む
  await page.addInitScript((saved) => localStorage.setItem('solitaire-game-1', saved), formatGame({ game, elapsed }))
  await reload(page)
}

test.beforeEach(({ page }) => openGame(page, 'solitaire'))

test('28枚を配り、列の上だけが表になる', async ({ page }) => {
  await expect(page.locator('.card')).toHaveCount(52)
  await expect(page.locator('.card.down')).toHaveCount(45)
  for (const [i, pile] of tableOf(first).piles.slice(TABLEAU).entries()) {
    await expect(page.locator(card(pile.at(-1)!))).toHaveAttribute('aria-label', new RegExp(`^${i + 1}列目、`))
  }
})

test('山札をめくり、カードをドラッグで動かし、1手ずつ戻せる', async ({ page }) => {
  const start = await names(page)
  const game = playAll(solution.slice(0, firstMoveIndex))
  // 山札をめくる操作が最初になくても、1回はめくって確かめる
  await page.locator('#stock').click()
  await expect(page.locator('.card.down')).toHaveCount(44)
  await page.keyboard.press('z')
  expect(await names(page)).toEqual(start)

  for (let i = 0; i < firstMoveIndex; i++) await page.locator('#stock').click()
  const before = await names(page)
  await drag(page, game, firstMove)
  await expect(page.locator('#moves')).toHaveText(`${firstMoveIndex + 1}手`)
  expect(await names(page)).not.toEqual(before)

  await page.locator('#undo').click()
  expect(await names(page)).toEqual(before)
  for (let i = 0; i < firstMoveIndex; i++) await page.locator('#undo').click()
  await expect(page.locator('#undo')).toBeDisabled()
  expect(await names(page)).toEqual(start)
})

test('置けない場所で離すと、元の場所に戻る', async ({ page }) => {
  const start = await names(page)
  const pile = tableOf(first).piles[TABLEAU + 3]
  const top = page.locator(card(pile.at(-1)!))
  const box = (await top.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + 150, { steps: 4 })
  await expect(top).toHaveClass(/held/)
  expect((await top.boundingBox())!.x).toBeCloseTo(box.x + 50, 0)
  await page.mouse.up()
  await expect.poll(() => top.boundingBox()).toEqual(box)
  expect(await names(page)).toEqual(start)
  await expect(page.locator('#moves')).toHaveText('0手')
})

test('山札がなくなったら、めくった札を山札に戻せる', async ({ page }) => {
  const stock = page.locator('#stock')
  for (let i = 0; i < tableOf(first).piles[STOCK].length; i++) await stock.click()
  await expect(stock).toHaveText('↻')
  await stock.click()
  await expect(page.locator('.card.down')).toHaveCount(45)
})

test('最後の1枚を組札に重ねるとクリアになり、新しく配れる', async ({ page }) => {
  const game = playAll(solution.slice(0, -1))
  await resume(page, game, 65_000)
  const panel = page.getByRole('dialog', { name: 'クリア！' })
  await expect(panel).toBeHidden()
  await drag(page, game, solution.at(-1) as Exclude<Move, 'draw'>)
  await expect(panel).toContainText(`1分05秒、${solution.length}手`)
  await page.clock.runFor(5000)
  await expect(page.locator('#time'), 'クリアしたら時計が止まる').toHaveText('1分05秒')

  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  await expect(page.locator('#moves')).toHaveText('0手')
  await expect(page.locator('.card.down')).toHaveCount(45)
})

test('時計は最初の1手から進み、開き直しても続きから遊べて、戻せる', async ({ page }) => {
  await page.clock.runFor(3000)
  await expect(page.locator('#time')).toHaveText('0秒')
  const start = await names(page)
  await page.locator('#stock').click()
  await page.clock.runFor(5300)
  await expect(page.locator('#time')).toHaveText('5秒')
  const before = await names(page)

  await reload(page)
  expect(await names(page)).toEqual(before)
  await expect(page.locator('#time')).toHaveText('5秒')
  await page.locator('#undo').click()
  expect(await names(page)).toEqual(start)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指でめくり、ドラッグで動かし、直後にボタンで戻せる', async ({ page }) => {
    const finger = await createFinger(page)
    const tap = async (selector: string) => {
      await finger.down(await centerOf(page, selector))
      await finger.up()
    }
    for (let i = 0; i < firstMoveIndex; i++) await tap('#stock')
    const before = await names(page)
    const { start, end } = await pointsOf(page, playAll(solution.slice(0, firstMoveIndex)), firstMove)
    await finger.swipe(start, end.x - start.x, end.y - start.y)
    await expect(page.locator('#moves')).toHaveText(`${firstMoveIndex + 1}手`)
    await tap('#undo')
    await expect(page.locator('#moves')).toHaveText(`${firstMoveIndex}手`)
    expect(await names(page)).toEqual(before)
  })
})
