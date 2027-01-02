import type { Page } from '@playwright/test'
import { replay } from '../games/warehouse/game.ts'
import { LEVELS } from '../games/warehouse/levels.ts'
import { parseLevel } from '../games/warehouse/rules.ts'
import type { State } from '../games/warehouse/rules.ts'
import { solve } from '../games/warehouse/solver.ts'
import type { Direction } from '../src/swipe.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, centerOf, createFinger, endingOf, expect, openGame, readRecords, reload, resultRows, spoken, test } from './support.ts'

const KEYS: Record<Direction, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
/** クリアの知らせが出るまでの時間。 */
const PANEL_MS = 1200 + COUNT_MS + 100
/** 続けて動くときの、1歩ごとの間と、押し続けて動き出すまでの時間。 */
const STEP_MS = 110
const HOLD_MS = 350

const level = (number: number) => parseLevel(LEVELS[number - 1].rows)
const after = (number: number, moves: Direction[]) => replay(level(number), moves)!.state

/** 画面の部品の場所から読み取った、人と荷物のマス。 */
function shown(page: Page, number: number): Promise<State> {
  return page.evaluate((width) => {
    const cells = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)].map(
        ({ style }) => Number(style.getPropertyValue('--y')) * width + Number(style.getPropertyValue('--x')),
      )
    return { player: cells('.player')[0], boxes: cells('.box') }
  }, level(number).width)
}

async function solveLevel(page: Page, number: number) {
  for (const direction of solve(level(number))!) await page.keyboard.press(KEYS[direction])
  await page.clock.runFor(PANEL_MS)
}

/** マスの中央の、画面上の場所。 */
async function pointOf(page: Page, number: number, cell: number) {
  const { width, height } = level(number)
  const box = (await page.locator('#board').boundingBox())!
  const size = { x: box.width / width, y: box.height / height }
  return { x: box.x + ((cell % width) + 0.5) * size.x, y: box.y + (Math.floor(cell / width) + 0.5) * size.y }
}

test.beforeEach(({ page }) => openGame(page, 'warehouse'))

test('矢印キーで荷物を押し、クリアすると次の面へ進める', async ({ page }) => {
  expect(await shown(page, 1)).toEqual(level(1).start)
  await page.keyboard.press('ArrowRight')
  expect(await shown(page, 1)).toEqual(after(1, ['right']))
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.box.placed')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.box.placed')).toHaveCount(1)
  await expect(page.locator('#panel')).toBeHidden()
  await page.clock.runFor(PANEL_MS)
  await expect(page.locator('#panel-title')).toHaveText('クリア！')
  // 初めてのクリアは必ず1位なので、新記録とは言わない
  expect(await endingOf(page)).toEqual({ score: '3手', record: false, ranking: ['1位 今回 3手', '2位 なし', '3位 なし'] })
  expect(await resultRows(page)).toEqual(['いちばん短い手数 3手'])
  expect(await readRecords(page)).toEqual(['最高記録: 1位 3手。直近3回: 前回 3手'])
  await page.locator('#other').click()
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#close').click()
  await page.locator('#next').focus()
  // クリアしたあとは動かない
  await page.keyboard.press('ArrowLeft')
  await expect(spoken(page, '#moves')).toHaveText('3手')
  await page.keyboard.press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(spoken(page, '#level')).toHaveText('2面')
  expect(await shown(page, 2)).toEqual(level(2).start)
})

test('1手ずつ最初まで戻せて、やり直しも取り消せる', async ({ page }) => {
  const undo = page.locator('#undo')
  await expect(undo).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await page.locator('#restart').click()
  expect(await shown(page, 1)).toEqual(level(1).start)
  await expect(spoken(page, '#moves')).toHaveText('0手')
  await undo.click()
  expect(await shown(page, 1)).toEqual(after(1, ['right', 'up']))
  await undo.click()
  expect(await shown(page, 1)).toEqual(after(1, ['right']))
  await page.keyboard.press('z')
  expect(await shown(page, 1)).toEqual(level(1).start)
  await expect(undo).toBeDisabled()
})

test('「1手戻す」を押し続けると、続けて戻る', async ({ page }) => {
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key)
  const { x, y } = await centerOf(page, '#undo')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await expect(spoken(page, '#moves')).toHaveText('4手')
  await page.clock.runFor(HOLD_MS + STEP_MS)
  await expect(spoken(page, '#moves')).toHaveText('2手')
  await page.mouse.up()
  await page.clock.runFor(1000)
  await expect(spoken(page, '#moves')).toHaveText('2手')
})

test('床を押すとそこまで歩き、隣の荷物を押すと動く', async ({ page }) => {
  const { width, start } = level(1)
  const click = async (cell: number) => {
    const { x, y } = await pointOf(page, 1, cell)
    await page.mouse.click(x, y)
    await page.clock.runFor(1000)
  }
  // 荷物の向こう側へ回り込む
  await click(start.boxes[0] + 1)
  expect(await shown(page, 1)).toEqual({ player: start.boxes[0] + 1, boxes: start.boxes })
  await expect(spoken(page, '#moves')).toHaveText('5手')
  await click(start.boxes[0])
  expect(await shown(page, 1)).toEqual({ player: start.boxes[0], boxes: [start.boxes[0] - 1] })
  // 隣にない荷物と、壁は、押しても何も起きない
  await click(start.boxes[0] + width)
  const moves = await spoken(page, '#moves').textContent()
  await click(start.boxes[0] - 1)
  await click(0)
  await expect(spoken(page, '#moves')).toHaveText(moves!)
})

test('閉じても、面と途中の操作が残り、1手戻せる', async ({ page }) => {
  await solveLevel(page, 1)
  await page.locator('#next').click()
  const moves = solve(level(2))!.slice(0, 4)
  for (const direction of moves) await page.keyboard.press(KEYS[direction])
  await reload(page)
  await expect(spoken(page, '#level')).toHaveText('2面')
  expect(await shown(page, 2)).toEqual(after(2, moves))
  await page.locator('#undo').click()
  expect(await shown(page, 2)).toEqual(after(2, moves.slice(0, -1)))
})

test('面を並べ替える前の記録と途中の操作が、同じ面に残る', async ({ page }) => {
  const number = LEVELS.findIndex(({ id }) => id === 11) + 1
  expect(number).not.toBe(11)
  await page.evaluate(() => {
    localStorage.setItem('warehouse-level', '11')
    localStorage.setItem('warehouse-moves-11', 'dl')
    localStorage.setItem('warehouse-best-11', '39')
  })
  await reload(page)
  await expect(spoken(page, '#level')).toHaveText(`${number}面`)
  expect(await shown(page, number)).toEqual(after(number, ['down', 'left']))
  await page.locator('#choose').click()
  await expect(page.locator('#levels button').nth(number - 1)).toHaveAttribute('aria-label', `${number}面、最短の手数でクリア済み`)
})

test('面を選べて、クリアした面には印が付く', async ({ page }) => {
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowDown')
  await solveLevel(page, 1)
  await expect(page.locator('#panel')).toBeVisible()
  expect((await endingOf(page)).score).toBe('5手')
  await page.locator('#other').click()
  const buttons = page.locator('#levels button')
  await expect(buttons).toHaveCount(LEVELS.length)
  await expect(buttons.nth(0)).toHaveAttribute('aria-label', '1面、5手でクリア済み')
  // 選んでいる間は、後ろの人を動かさない
  await buttons.nth(0).click()
  await solveLevel(page, 1)
  expect(await endingOf(page)).toEqual({ score: '3手', record: true, ranking: ['1位 今回 3手', '2位 5手', '3位 なし'] })
  await page.locator('#other').click()
  await expect(buttons.nth(0)).toHaveAttribute('aria-label', '1面、最短の手数でクリア済み')
  await expect(buttons.nth(1)).toHaveAttribute('aria-label', '2面')
  await buttons.nth(19).click()
  await expect(spoken(page, '#level')).toHaveText('20面')
  expect(await shown(page, 20)).toEqual(level(20).start)
  await page.locator('#choose').click()
  await page.keyboard.press('ArrowRight')
  await page.locator('#close').click()
  expect(await shown(page, 20)).toEqual(level(20).start)
})

test('最後の1面をクリアすると、全部のクリアを知らせる', async ({ page }) => {
  await page.evaluate((count) => {
    for (let i = 2; i <= count; i++) localStorage.setItem(`warehouse-best-${i}`, '999')
  }, LEVELS.length)
  await solveLevel(page, 1)
  await expect(page.locator('#panel-title')).toHaveText(`全${LEVELS.length}面クリア！`)
  await expect(page.locator('#next')).toBeVisible()

  // 最後の面では、次の面がないので「もう一度」を先に勧める
  await page.locator('#other').click()
  await page.locator('#levels button').last().click()
  await solveLevel(page, LEVELS.length)
  await expect(page.locator('.ending-best h3')).toHaveText(`最高記録${LEVELS.length}面目`)
  await expect(page.locator('#next')).toBeHidden()
  await expect(page.locator('#again')).toBeFocused()
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('スワイプで1歩動き、離さずにいると歩き続ける', async ({ page }) => {
    const finger = await createFinger(page)
    const from = await centerOf(page, '#board')
    await finger.swipe(from, 120, 0)
    await page.clock.runFor(1000)
    expect(await shown(page, 1)).toEqual(after(1, ['right']))

    await finger.down(from)
    await finger.move({ x: from.x, y: from.y - 40 })
    // 続けて送った動きは1つにまとめて届くことがあるので、1つずつ届くのを待つ
    await expect(spoken(page, '#moves')).toHaveText('2手')
    await finger.move({ x: from.x + 40, y: from.y - 40 })
    await expect(spoken(page, '#moves')).toHaveText('3手')
    expect(await shown(page, 1)).toEqual(after(1, ['right', 'up', 'right']))
    await page.clock.runFor(HOLD_MS + STEP_MS)
    expect(await shown(page, 1)).toEqual(after(1, ['right', 'up', 'right', 'right', 'right']))
    await finger.up()
    await page.clock.runFor(1000)
    await expect(spoken(page, '#moves')).toHaveText('5手')
  })

  test('指で床とボタンを押せて', async ({ page }) => {
    const { start } = level(1)
    const to = await pointOf(page, 1, start.player - level(1).width)
    await page.touchscreen.tap(to.x, to.y)
    expect(await shown(page, 1)).toEqual(after(1, ['up']))
    await page.locator('#undo').tap()
    expect(await shown(page, 1)).toEqual(start)
    await page.locator('#choose').tap()
    await page.locator('#levels button').nth(2).tap()
    await expect(spoken(page, '#level')).toHaveText('3面')
    await page.clock.runFor(1000)
    await expect(spoken(page, '#moves')).toHaveText('0手')
  })
})
