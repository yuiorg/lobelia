import type { Page } from '@playwright/test'
import { createGame, play, tableOf } from '../games/solitaire/game.ts'
import type { Game } from '../games/solitaire/game.ts'
import { JOKER } from '../games/solitaire/cards.ts'
import { JOKER_HOME, STOCK, TABLEAU, canPlace } from '../games/solitaire/rules.ts'
import type { Move } from '../games/solitaire/rules.ts'
import { autoMove, finishMoves } from '../games/solitaire/auto.ts'
import { formatGame } from '../games/solitaire/saved.ts'
import { shuffleSolvable, solve } from '../games/solitaire/solver.ts'
import { PHONE, centerOf, createFinger, endingOf, expect, openGame, readRecords, reload, resultRows, seededRandom, spoken, test } from './support.ts'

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
  // ページを離れるときの保存で上書きされないように、開く直前に1回だけ書き込む
  await page.addInitScript((saved) => {
    if (!sessionStorage.getItem('resumed')) localStorage.setItem('solitaire-game-1', saved)
    sessionStorage.setItem('resumed', 'yes')
  }, formatGame({ game, elapsed }))
  await reload(page)
}

// 動きは実際の時間で進むので、動きを確かめるテストのほかでは、すぐ結果が出る設定にする
test.use({ contextOptions: { reducedMotion: 'reduce' } })

test.beforeEach(({ page }) => openGame(page, 'solitaire'))

test('28枚を配り、列の上だけが表になる', async ({ page }) => {
  await expect(page.locator('.card'), 'ジョーカーも入れて53枚').toHaveCount(53)
  await expect(page.locator('.card.down')).toHaveCount(45)
  for (const [i, pile] of tableOf(first).piles.slice(TABLEAU, JOKER_HOME).entries()) {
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
  await expect(spoken(page, '#moves')).toHaveText(`${firstMoveIndex + 1}手`)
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
  await expect(spoken(page, '#moves')).toHaveText('0手')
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
  await page.clock.runFor(1000)
  await expect(panel, '少しの間、盤面を見せる').toBeHidden()
  await page.clock.runFor(5000)
  await expect(panel).toBeVisible()
  expect(await resultRows(page)).toEqual([`手数 ${solution.length}手`])
  const result = { score: '1分05秒', record: true, ranking: ['1位 今回 1分05秒', '2位 なし', '3位 なし'] }
  expect(await endingOf(page)).toEqual(result)
  await expect(spoken(page, '#time'), 'クリアしたら時計が止まる').toHaveText('1分05秒')

  expect(await readRecords(page)).toEqual(['最高記録: 1位 1分05秒。直近3回: 前回 1分05秒', '最高記録: なし。直近3回: なし'])
  await reload(page)
  expect(await endingOf(page), '開き直しても結果が残る').toEqual(result)
  await expect(page.locator('#again')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(spoken(page, '#best')).toHaveText('最短 1分05秒')
  await expect(panel).toBeHidden()
  await expect(spoken(page, '#moves')).toHaveText('0手')
  await expect(page.locator('.card.down')).toHaveCount(45)
})

test('時計は最初の1手から進み、開き直しても続きから遊べて、戻せる', async ({ page }) => {
  await page.clock.runFor(3000)
  await expect(spoken(page, '#time')).toHaveText('0秒')
  const start = await names(page)
  await page.locator('#stock').click()
  await page.clock.runFor(5300)
  await expect(spoken(page, '#time')).toHaveText('5秒')
  const before = await names(page)

  await reload(page)
  expect(await names(page)).toEqual(before)
  await expect(spoken(page, '#time')).toHaveText('5秒')
  await page.locator('#undo').click()
  expect(await names(page)).toEqual(start)
})

test('遊び方を読んでいる間は、時間を数えない', async ({ page }) => {
  await page.locator('#stock').click()
  await page.clock.runFor(2000)
  await page.locator('#help-button').click()
  await page.clock.runFor(5000)
  await expect(spoken(page, '#time')).toHaveText('2秒')
  await page.keyboard.press('Escape')
  await page.clock.runFor(1300)
  await expect(spoken(page, '#time')).toHaveText('3秒')
})

test('最短より遅いクリアでは、記録を変えない。開き直しても結果が残る', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('solitaire-best-1', '60000'))
  const game = playAll(solution.slice(0, -1))
  await resume(page, game, 65_000)
  await drag(page, game, solution.at(-1) as Exclude<Move, 'draw'>)
  await page.clock.runFor(3000)
  expect(await endingOf(page)).toEqual({ score: '1分05秒', record: false, ranking: ['1位 1分00秒', '2位 今回 1分05秒', '3位 なし'] })
  expect((await readRecords(page))[0]).toBe('最高記録: 1位 1分00秒、2位 1分05秒。直近3回: 前回 1分05秒')
  await expect(spoken(page, '#best')).toHaveText('最短 1分00秒')
})

test('カードを押すと、置ける場所へ動く。置けなければ動かない', async ({ page }) => {
  const table = tableOf(first)
  let moved = false
  for (let pile = TABLEAU; pile < JOKER_HOME; pile++) {
    const move = autoMove(table, pile, table.piles[pile].length - 1)
    await page.locator(card(table.piles[pile].at(-1)!)).click()
    await expect(spoken(page, '#moves')).toHaveText(move ? '1手' : '0手')
    if (!move) continue
    moved = true
    await page.locator('#undo').click()
  }
  expect(moved, 'この配り方では、どれかが動く').toBe(true)
})

test('キーボードだけで、めくって、選んで、動かせる', async ({ page }) => {
  await page.locator('#stock').focus()
  await page.keyboard.press('Enter')
  await expect(spoken(page, '#moves')).toHaveText('1手')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.card:focus')).toHaveAttribute('aria-label', /^めくった札、/)
  await page.keyboard.press('Control+z')

  const table = tableOf(first)
  const from = Array.from({ length: 7 }, (_, i) => TABLEAU + i).find((pile) => autoMove(table, pile, pile - TABLEAU))!
  await page.locator('#stock').focus()
  await page.keyboard.press('ArrowDown')
  for (let i = TABLEAU; i < from; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(spoken(page, '#moves')).toHaveText('1手')
  await expect(page.locator(card(table.piles[from].at(-1)!))).not.toHaveAttribute('aria-label', new RegExp(`^${from - TABLEAU + 1}列目`))
})

test('めくる枚数を選べて、枚数ごとに続きが残る', async ({ page }) => {
  await page.locator('#stock').click()
  const one = await names(page)
  await page.locator('#draw-count label', { hasText: '3枚' }).click()
  await expect(spoken(page, '#moves')).toHaveText('0手')
  await page.locator('#stock').click()
  await expect(page.locator('[aria-label^="めくった札"]')).toHaveCount(3)
  const three = await names(page)
  await reload(page)
  await expect(page.locator('[value="3"]')).toBeChecked()
  expect(await names(page)).toEqual(three)
  await page.locator('#draw-count label', { hasText: '1枚' }).click()
  expect(await names(page)).toEqual(one)
})

test('途中で新しく配るときは、聞いてから配る', async ({ page }) => {
  const start = await names(page)
  await page.locator('#stock').click()
  const before = await names(page)
  const panel = page.getByRole('dialog', { name: 'リトライ？' })
  await page.locator('#restart').click()
  await expect(panel).toBeVisible()
  await expect(page.locator('#panel-note'), '消えることを読み上げる').toContainText('戻れなくなります')
  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  expect(await names(page)).toEqual(before)

  await page.locator('#restart').click()
  await panel.getByRole('button', { name: '新しく配る' }).click()
  await expect(panel).toBeHidden()
  await expect(spoken(page, '#moves')).toHaveText('0手')
  expect(await names(page)).not.toEqual(start)
})

/** ジョーカーがなければ置けない、場札の列から列への操作。 */
const wildMove = (() => {
  const columns = Array.from({ length: 7 }, (_, i) => TABLEAU + i)
  const table = tableOf(first)
  const pairs = columns.flatMap((from) => columns.map((to) => ({ from, count: 1, to })))
  return pairs.find(({ from, to }) => from > TABLEAU && from !== to && !canPlace(table, to, table.piles[from].at(-1)!, 1))!
})()
const placeJoker: Exclude<Move, 'draw'> = { from: JOKER_HOME, count: 1, to: wildMove.to }

test('ジョーカーを列に置き、その上に好きなカードを置いて、最後に片付けられる', async ({ page }) => {
  const start = await names(page)
  const joker = page.locator(card(JOKER))
  await drag(page, first, wildMove)
  expect(await names(page), 'ジョーカーがなければ置けない').toEqual(start)

  await drag(page, first, placeJoker)
  const column = new RegExp(`^${wildMove.to - TABLEAU + 1}列目、`)
  await expect(joker).toHaveAttribute('aria-label', column)
  const moved = page.locator(card(tableOf(first).piles[wildMove.from].at(-1)!))
  await drag(page, play(first, placeJoker)!, wildMove)
  await expect(moved).toHaveAttribute('aria-label', column)
  const placed = await names(page)
  await reload(page)
  expect(await names(page)).toEqual(placed)

  await page.locator('#undo').click()
  await joker.click()
  await expect(joker).toHaveAttribute('aria-label', '使い終わったジョーカー')
  await joker.click()
  await expect(page.locator('.chosen'), '2回は使えない').toHaveCount(0)

  await page.locator('#undo').click()
  await page.locator('#undo').click()
  expect(await names(page), '戻すと、また使える').toEqual(start)
})

test('ジョーカーは、押してから列を押しても、キーボードでも置ける', async ({ page }) => {
  const joker = page.locator(card(JOKER))
  const target = page.locator(card(tableOf(first).piles[wildMove.to].at(-1)!))
  await joker.click()
  await expect(joker).toHaveClass(/chosen/)
  await joker.click()
  await expect(joker, 'もう一度押すとやめる').not.toHaveClass(/chosen/)
  await joker.click()
  await target.click()
  await expect(joker).toHaveAttribute('aria-label', /列目、ジョーカー$/)
  await expect(page.locator('.chosen')).toHaveCount(0)

  await page.locator('#undo').click()
  await joker.focus()
  await page.keyboard.press('Enter')
  await target.focus()
  await page.keyboard.press('Enter')
  await expect(joker).toHaveAttribute('aria-label', /列目、ジョーカー$/)
})

test('リトライの確認が出ている間は、ジョーカーを動かせない', async ({ page }) => {
  await page.locator('#stock').click()
  await page.locator('#restart').click()
  await page.locator(card(JOKER)).click()
  await expect(page.locator('.chosen')).toHaveCount(0)
})

test('ジョーカーを使ってクリアした回は、最高記録に載らない', async ({ page }) => {
  // 置いてすぐ片付けても、使ったことになる
  const moves = [placeJoker, { from: placeJoker.to, count: 1, to: JOKER_HOME }, ...solution]
  const game = playAll(moves.slice(0, -1))
  await resume(page, game, 65_000)
  await drag(page, game, moves.at(-1) as Exclude<Move, 'draw'>)
  await page.clock.runFor(3000)
  await expect(page.getByRole('dialog', { name: 'クリア！' })).toContainText('最高記録には載りません')
  expect(await endingOf(page)).toEqual({ score: '1分05秒', record: false, ranking: ['1位 なし', '2位 なし', '3位 なし'] })
  expect((await readRecords(page))[0]).toBe('最高記録: なし。直近3回: 前回 1分05秒')
})

test('裏向きのカードがなくなったら、残りを自動で片付けられる', async ({ page }) => {
  const count = solution.findIndex((_, i) => finishMoves(tableOf(playAll(solution.slice(0, i))), 1))
  const game = playAll(solution.slice(0, count))
  const button = page.getByRole('button', { name: '残りを片付ける' })
  await expect(button).toBeHidden()
  await resume(page, game, 1000)
  await button.click()
  await expect(button).toBeHidden()
  await page.clock.runFor(300)
  await page.locator('#undo').click()
  const stopped = await names(page)
  await page.clock.runFor(1000)
  expect(await names(page), '1手戻すと、片付けるのをやめる').toEqual(stopped)
  await button.click()
  await page.clock.runFor(20_000)
  await expect(page.getByRole('dialog', { name: 'クリア！' })).toBeVisible()
})

test.describe('動きのある設定', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('めくったカードは山札から滑り、途中で続けて操作しても、正しい場所に着く', async ({ page }) => {
    const stock = (await page.locator('#stock').boundingBox())!
    const top = page.locator(card(tableOf(first).piles[STOCK].at(-1)!))
    const middle = await top.evaluate((element) => {
      const stock = document.querySelector<HTMLElement>('#stock')!
      stock.click()
      const slide = element.getAnimations().find((animation) => animation instanceof CSSTransition)!
      slide.pause()
      slide.currentTime = 60
      const { left } = element.getBoundingClientRect()
      slide.play()
      return left
    })
    expect(middle).toBeGreaterThan(stock.x + 1)
    for (let i = 0; i < 5; i++) await page.locator('#stock').click()
    for (let i = 0; i < 6; i++) await page.keyboard.press('z')
    await page.clock.runFor(1000)
    await expect.poll(async () => (await top.boundingBox())!.x).toBeCloseTo(stock.x, 0)
    expect(await page.locator('.flip').count()).toBe(0)
    const order = await page.locator('.card').evaluateAll((all) => all.map((element) => Number((element as HTMLElement).style.zIndex)))
    expect(Math.max(...order), '手前に出したままのカードがない').toBeLessThanOrEqual(53)
  })
})

test.describe('クリアしたあと', () => {
  test.use({ ...PHONE, contextOptions: { reducedMotion: 'no-preference' } })

  test('カードが飛び出す間に押すと、結果まで飛ぶだけで、次のゲームは始まらない', async ({ page }) => {
    const game = playAll(solution.slice(0, -1))
    await resume(page, game, 65_000)
    const finger = await createFinger(page)
    const { start, end } = await pointsOf(page, game, solution.at(-1) as Exclude<Move, 'draw'>)
    await finger.swipe(start, end.x - start.x, end.y - start.y)
    const again = page.locator('#again')
    await page.clock.runFor(500)
    await expect(again).toBeHidden()
    const middle = await centerOf(page, '#restart')
    await finger.down(middle)
    await finger.up()
    await expect(again).toBeVisible()
    expect((await endingOf(page)).ranking[0]).toBe('1位 今回 1分05秒')
    await finger.down({ x: middle.x, y: middle.y + 60 })
    await finger.up()
    await page.clock.runFor(3000)
    await expect(again, 'ボタンのほかを押しても、結果に留まる').toBeVisible()
    await finger.down(await centerOf(page, '#again'))
    await finger.up()
    await expect(page.locator('#result')).toBeHidden()
    await expect(spoken(page, '#moves')).toHaveText('0手')
  })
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
    await expect(spoken(page, '#moves')).toHaveText(`${firstMoveIndex + 1}手`)
    await tap('#undo')
    await expect(spoken(page, '#moves')).toHaveText(`${firstMoveIndex}手`)
    expect(await names(page)).toEqual(before)
  })
})
