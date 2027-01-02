import type { Page } from '@playwright/test'
import { createGame, formatGame, parseGame } from '../games/texas-poker/game.ts'
import type { Game } from '../games/texas-poker/game.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, openGame, readRecords, reload, resultRows, seededRandom, test } from './support.ts'

const current = async (page: Page) => parseGame(await page.evaluate(() => localStorage.getItem('texas-poker-game')))!

// スペードは 0〜12、ハートは 13〜25、クラブは 26〜38、ダイヤは 39〜51。0 が A
const HANDS = [[0, 13], [12, 25], [11, 24], [1, 20]]
const DRY = [28, 43, 34, 48, 31]

/** あなたが A のペア、どんぐりが K のペアを持ち、みんなが10枚ずつ出した状態で始める。 */
async function openWith(page: Page, changes: Partial<Game>, stacks = [1000, 1000, 1000, 1000], hands = HANDS) {
  const used = [...hands.flat(), ...DRY]
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((card) => !used.includes(card))
  const board = [...(changes.board ?? [])]
  const game: Game = {
    ...createGame(seededRandom()),
    dealer: 3, turn: 0, bet: 0, raises: 0,
    ...changes,
    deck: [...DRY.slice(board.length), ...rest],
    players: hands.map((cards, i) => ({ stack: stacks[i] - 10, bet: 0, paid: 10, cards, folded: false, acted: false, last: null })),
  }
  const saved = formatGame(game)
  expect(parseGame(saved)).not.toBeNull()
  await page.evaluate((saved) => localStorage.setItem('texas-poker-game', saved), saved)
  await reload(page)
}

const move = (page: Page, name: string) => page.locator(`#controls [data-move="${name}"]`)
const message = (page: Page) => page.locator('#message')
const seat = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

/** どちらかのボタンが出るまで、少しずつ時間を進める。 */
async function waitFor(page: Page, selector: string) {
  for (let i = 0; i < 200 && (await page.locator(selector).count()) === 0; i++) await page.clock.runFor(300)
  await expect(page.locator(selector).first()).toBeVisible()
}

test.beforeEach(({ page }) => openGame(page, 'texas-poker'))

test('自分の番に、できることと今の役が出て、相手の札は裏向きのまま', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3) })
  await expect(message(page)).toContainText('賭けずに続けられます')
  await expect(page.locator('#controls button')).toHaveText(['賭けないチェック', '増やすレイズ'])
  await expect(page.locator('.role')).toContainText('ワンペア（A）')
  // 光るのは、役を作っている2枚だけ
  await expect(page.locator('.slot.bright')).toHaveCount(2)
  await expect(page.getByRole('img', { name: '裏向きのカード' })).toHaveCount(6)
})

test('レイズの数を選んで出し、もどることもできる', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3) })
  await move(page, 'choose').click()
  await move(page, 'back').click()
  await move(page, 'choose').click()
  await expect(move(page, 'raise').first()).toHaveText('少し20枚')
  await expect(move(page, 'raise').last()).toHaveText('全部990枚')
  await move(page, 'raise').first().click()
  expect((await current(page)).players[0]).toMatchObject({ stack: 970, bet: 20 })
  await expect(seat(page, 'あなた')).toContainText('増やした 20')
  await expect(message(page)).toContainText('どんぐりの番')
})

test('見せ合うと、誰がなぜ勝ったかが出て、次の勝負へ進む', async ({ page }) => {
  await openWith(page, { board: DRY })
  for (let i = 0; i < 5 && !(await page.locator('#next').isVisible()); i++) {
    await move(page, 'call').click()
    await waitFor(page, '#controls [data-move="call"], #next')
  }
  await expect(message(page)).toContainText('あなたの勝ち！')
  await expect(message(page)).toContainText('ワンペア（A）')
  await page.locator('#next').click()
  const game = await current(page)
  expect(game).toMatchObject({ hand: 2, result: null, wins: 1 })
})

test('全部を賭けたら、残りのカードを開くだけになり、合わせた相手の札が見える', async ({ page }) => {
  // 相手はチップが少なく、K のペアなら必ず合わせる
  await openWith(page, { board: DRY.slice(0, 3) }, [3940, 20, 20, 20])
  await move(page, 'choose').click()
  await move(page, 'raise').last().click()
  await waitFor(page, '#next, #finish')
  const { result, board } = await current(page)
  expect(board).toHaveLength(5)
  expect(result!.winners).toEqual([0])
  await expect(seat(page, 'どんぐり').getByRole('img', { name: 'スペードのK' })).toBeVisible()
})

test('降りたあとは、結果までとばせる', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3), bet: 20 })
  await move(page, 'fold').click()
  await expect(seat(page, 'あなた')).toContainText('降りた')
  await page.locator('#skip').click()
  await expect(page.locator('#next')).toBeVisible()
  await expect(message(page)).toContainText('の勝ち')
  expect((await current(page)).result!.gains[0]).toBe(0)
})

test('8回目が終わると結果が出て、1回だけ記録に載り、もう一度遊べる', async ({ page }) => {
  await openWith(page, { hand: 8, board: DRY, wins: 2 })
  for (let i = 0; i < 5 && !(await page.locator('#finish').isVisible()); i++) {
    await move(page, 'call').click()
    await waitFor(page, '#controls [data-move="call"], #finish')
  }
  const { stack } = (await current(page)).players[0]
  await page.locator('#finish').click()
  const chips = `${stack.toLocaleString('ja-JP')}枚`
  await page.clock.runFor(COUNT_MS)
  expect(await endingOf(page)).toEqual({ score: chips, record: true, ranking: [`1位 今回 ${chips}`, '2位 なし', '3位 なし'] })
  expect(await resultRows(page)).toEqual(['勝った勝負 3回 / 8回', 'いちばん強い役 ワンペア'])
  await reload(page)
  expect(await readRecords(page)).toEqual([`最高記録: 1位 ${chips}。直近3回: 前回 ${chips}`])
  await page.locator('#finish').click()
  await page.locator('#again').click()
  await expect(page.locator('#panel')).toBeHidden()
  expect(await current(page)).toMatchObject({ hand: 1, wins: 0, result: null })
})

test('チップがなくなると終わり、直近の記録にだけ載る', async ({ page }) => {
  await openWith(page, { board: DRY }, [20, 3940, 20, 20], [HANDS[3], HANDS[0], HANDS[1], HANDS[2]])
  await move(page, 'choose').click()
  await move(page, 'raise').last().click()
  await waitFor(page, '#finish')
  await page.locator('#finish').click()
  await expect(page.getByRole('dialog', { name: 'チップがなくなった' })).toBeVisible()
  await reload(page)
  expect(await readRecords(page)).toEqual(['最高記録: なし。直近3回: 前回 0枚'])
})

test('役の一覧に今の役の印が付き、開いている間は相手が待つ', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3), turn: 1 })
  await page.getByRole('button', { name: '役の一覧' }).click()
  await expect(page.locator('#hand-list li')).toHaveCount(9)
  await expect(page.locator('#hand-list [aria-current]')).toContainText('ワンペア')
  await page.clock.runFor(10_000)
  expect((await current(page)).turn).toBe(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#hands')).toBeHidden()
  await waitFor(page, '#controls [data-move="call"]')
})

test('遊び方で、知っている人向けの言葉に切り替えられ、次に開いたときも残る', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3), bet: 20 })
  const before = await current(page)
  const names = page.locator('#controls button b')
  await expect(names).toHaveText(['降りる', '20枚出す', '増やす'])
  await page.locator('#help-button').click()
  await page.getByRole('button', { name: '知っている人向け' }).click()
  await expect(page.locator('#help .items:visible')).toContainText('SB / BB')
  await page.keyboard.press('Escape')
  await expect(names).toHaveText(['フォールド', 'コール', 'レイズ'])
  await expect(page.locator('#pot')).toContainText('ポット')
  expect(await current(page), '切り替えても、勝負は進まない').toEqual(before)
  await reload(page)
  await expect(names).toHaveText(['フォールド', 'コール', 'レイズ'])
})

test('相手の番に言葉を切り替えても、相手は1回だけ動く', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3), turn: 1 })
  await page.locator('#help-button').click()
  await page.getByRole('button', { name: '知っている人向け' }).click()
  await page.clock.runFor(5000)
  expect((await current(page)).turn).toBe(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#help')).toBeHidden()
  await expect
    .poll(async () => {
      await page.clock.runFor(100)
      return (await current(page)).turn
    }, { intervals: [10], timeout: 5000 })
    .toBe(2)
})

test('持っているチップが、数と山で見える', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3) }, [1010, 510, 2470, 10])
  for (const [name, chips] of [['あなた', '1,000枚'], ['どんぐり', '500枚'], ['ほし', '0枚']] as const) {
    await expect(seat(page, name).locator('.stack')).toContainText(chips)
    const drawn = await seat(page, name).locator('.stack .chip').evaluateAll((all) => all.reduce((sum, chip) => sum + Number((chip as SVGElement).dataset.value), 0))
    expect(`${drawn.toLocaleString('ja-JP')}枚`).toBe(chips)
  }
})

test('途中で開き直しても、同じ所から続けられる', async ({ page }) => {
  await openWith(page, { board: DRY.slice(0, 3) })
  const before = await current(page)
  await reload(page)
  expect(await current(page)).toEqual(before)
  await expect(move(page, 'call')).toBeVisible()
})

test('キーボードだけで、次の勝負まで進める', async ({ page }) => {
  await openWith(page, { board: DRY })
  await move(page, 'call').focus()
  for (let i = 0; i < 6 && (await current(page)).hand === 1; i++) {
    await page.keyboard.press('Enter')
    if ((await current(page)).hand === 1) await waitFor(page, '#controls [data-move="call"], #next')
    // 続けるために出す数があるときは、最初のボタンが「降りる」になる
    if (await move(page, 'fold').isVisible()) await page.keyboard.press('Tab')
  }
  expect((await current(page)).hand).toBe(2)
})

for (const [name, height] of [['高い', 740], ['低い', 600]] as const) for (const wording of ['easy', 'expert']) {
  test.describe(`スマホ（${name}画面、${wording}）`, () => {
    test.use({ ...PHONE, viewport: { width: 360, height } })

    test('全部が1画面に収まり、重ならず、指で賭けられる', async ({ page }) => {
      await page.evaluate((wording) => localStorage.setItem('texas-poker-wording', wording), wording)
      await openWith(page, { board: DRY, bet: 20 })
      const check = async () => {
        const boxes = await page.locator('#rivals, .center, #message, #you, #controls').evaluateAll((all) => all.map((element) => element.getBoundingClientRect().toJSON()))
        for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom)
        expect(boxes.at(-1)!.bottom).toBeLessThanOrEqual(height)
        const cut = await page.locator('#controls button, .seat, .last').evaluateAll((all) => all.filter((element) => element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight + 1).map((element) => element.outerHTML))
        expect(cut).toEqual([])
      }
      await check()
      await move(page, 'choose').tap()
      await check()
      await move(page, 'raise').first().tap()
      await waitFor(page, '#controls [data-move="call"], #next')
      await check()
    })
  })
}
