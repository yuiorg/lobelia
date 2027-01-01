import type { Page } from '@playwright/test'
import { LEVELS, createBoard, neighbors, openCell } from '../games/minesweeper/board.ts'
import { placeSolvableMines } from '../games/minesweeper/solver.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, createFinger, endingOf, expect, openGame, readRecords, reload, seededRandom, spoken, test } from './support.ts'

/** 最初に開くマス。盤面の中央。 */
const FIRST = 40
/** ページの中と同じ乱数で作った、同じ盤面。地雷の場所を知るために使う。 */
const board = placeSolvableMines(createBoard(LEVELS.beginner), FIRST, seededRandom())
const { size, cells } = board
/** クリアしてから、時間を数え始めるまで。 */
const LOOK_MS = 1800 + 100
const MINE = cells.findIndex((cell) => cell.mine)

const cell = (page: Page, index: number) => page.locator('#board button').nth(index)
const message = (page: Page) => spoken(page, '#message')

test.beforeEach(({ page }) => openGame(page, 'minesweeper'))

test('地雷のないマスをすべて開くとクリアになり、最短時間が残る', async ({ page }) => {
  // 前からの最短時間には端数がある
  await page.evaluate(() => localStorage.setItem('minesweeper-best-beginner', '9123.4'))
  await reload(page)
  await cell(page, FIRST).click()
  await expect(cell(page, FIRST)).toHaveClass('open')
  await page.clock.runFor(5000)
  await expect(spoken(page, '#time')).toHaveText('時間: 5秒（最短 9.1秒）')

  for (const [index, { mine }] of cells.entries()) if (!mine) await cell(page, index).click()
  await expect(message(page)).toHaveText('クリアしました！')
  await expect(spoken(page, '#time')).toHaveText('時間: 5.0秒（最短 5.0秒）')
  await expect(page.locator('#board .flag')).toHaveCount(size.mines)
  const none = '最高記録: なし。直近3回: なし'
  expect(await readRecords(page)).toEqual(['最高記録: 1位 5.0秒、2位 9.1秒。直近3回: 前回 5.0秒', none, none])

  await page.clock.runFor(LOOK_MS + COUNT_MS)
  expect(await endingOf(page)).toEqual({ score: '5.0秒', record: true, ranking: ['1位 今回 5.0秒', '2位 9.1秒', '3位 なし'] })
  await page.locator('#again').click()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator('#board .open')).toHaveCount(0)

  await reload(page)
  await expect(spoken(page, '#time')).toHaveText('時間: 0秒（最短 5.0秒）')
})

test('遊び方を読んでいる間は、時間を数えない', async ({ page }) => {
  await cell(page, FIRST).click()
  await page.clock.runFor(2000)
  await page.locator('#help-button').click()
  await page.clock.runFor(5000)
  await expect(spoken(page, '#time')).toHaveText('時間: 2秒')
  // 閉じた知らせは少し遅れて届くので、届いてから時計を進める
  const help = page.locator('#help')
  await help.evaluate((element) => element.addEventListener('close', () => element.setAttribute('data-closed', '')))
  await page.keyboard.press('Escape')
  await expect(help).toHaveAttribute('data-closed')
  await page.clock.runFor(1000)
  await expect(spoken(page, '#time')).toHaveText('時間: 3秒')
})

test('地雷を開くと終わり、新しい盤面でやり直せる', async ({ page }) => {
  await cell(page, FIRST).click()
  await cell(page, MINE).click()
  await expect(message(page)).toHaveText('地雷を開いてしまいました。')
  await expect(cell(page, MINE)).toHaveClass('mine exploded')
  await expect(page.locator('#board .mine')).toHaveCount(size.mines)

  await page.getByRole('button', { name: '新しい盤面' }).click()
  await expect(message(page)).toHaveText('残りの地雷: 10')
  await expect(page.locator('#board .open, #board .mine')).toHaveCount(0)
})

test('右クリックで旗を立て、数字を押すと周りをまとめて開く', async ({ page }) => {
  // 最初の1手で開く数字のうち、周りに地雷が1つと、まだ閉じているマスがあるもの
  const opened = openCell(board, FIRST).cells
  const closedAround = (index: number) => neighbors(size, index).filter((i) => !opened[i].open && !cells[i].mine)
  const number = opened.findIndex((cell, i) => cell.open && cell.count === 1 && closedAround(i).length > 0)
  const mine = neighbors(size, number).find((i) => cells[i].mine)!

  await expect(page.locator('.hint:visible')).toHaveText('右クリック')
  await cell(page, FIRST).click()
  await cell(page, mine).click({ button: 'right' })
  await expect(cell(page, mine)).toHaveClass('flag')
  await expect(message(page)).toHaveText('残りの地雷: 9')
  await cell(page, mine).click()
  await expect(cell(page, mine), '旗のマスは開かない').toHaveClass('flag')

  for (const index of closedAround(number)) await expect(cell(page, index)).not.toHaveClass('open')
  await cell(page, number).click()
  for (const index of closedAround(number)) await expect(cell(page, index)).toHaveClass('open')
})

test('キーボードだけで、移動して、旗を立て、開ける', async ({ page }) => {
  await cell(page, 0).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, size.columns + 1)).toBeFocused()
  await page.keyboard.press('f')
  await expect(cell(page, size.columns + 1)).toHaveClass('flag')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await expect(cell(page, size.columns + 2)).toHaveClass('open')
})

test('難しさを変えると、盤面の大きさと地雷の数が変わる', async ({ page }) => {
  for (const [name, { columns, rows, mines }] of [
    ['中級', LEVELS.intermediate],
    ['上級', LEVELS.expert],
    ['初級', LEVELS.beginner],
  ] as const) {
    await page.locator('#levels label', { hasText: name }).click()
    await expect(page.locator('#board button')).toHaveCount(columns * rows)
    await expect(message(page)).toHaveText(`残りの地雷: ${mines}`)
  }
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('長押しで旗を立て、タップで開く', async ({ page }) => {
    const hint = page.locator('.hint:visible')
    await expect(hint).toHaveText('長押し')
    const finger = await createFinger(page)
    const box = (await cell(page, 0).boundingBox())!
    await finger.down({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    await page.clock.runFor(500)
    await finger.up()
    await expect(cell(page, 0)).toHaveClass('flag')
    await expect(message(page)).toHaveText('残りの地雷: 9')

    await cell(page, FIRST).tap()
    await expect(cell(page, FIRST)).toHaveClass('open')
    await expect(hint, '遊んでいる間も、案内を出しておく').toHaveText('長押し')
  })
})
