import type { Page } from '@playwright/test'
import { placeable } from '../games/reversi/rules.ts'
import { parseMatch } from '../games/reversi/saved.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, openGame, readRecords, reload, resultRows, spoken, test } from './support.ts'

/** 相手が置くまでの時間と、パスのときの時間、結果が出るまでの時間。 */
const REPLY_MS = 800
const PASS_MS = 2600
const PANEL_MS = 2200 + COUNT_MS + 100

const cell = (page: Page, index: number) => page.locator('#board button').nth(index)
const discs = (page: Page) =>
  page.locator('#board button').evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.disc))

/** 保存された対局。画面の石も、同じ並びになっていることを確かめる。 */
async function current(page: Page) {
  const match = parseMatch(await page.evaluate(() => localStorage.getItem('reversi-match')))!
  expect(await discs(page)).toEqual(match.game.board.map((disc) => (disc === 0 ? '' : disc === 1 ? 'black' : 'white')))
  return match
}

/** 保存した対局から始める。 */
async function openMatch(page: Page, saved: string) {
  await page.evaluate((saved) => localStorage.setItem('reversi-match', saved), saved)
  await reload(page)
}

test.beforeEach(({ page }) => openGame(page, 'reversi'))

test('強さと色を選んで始め、置くと裏返り、相手が置き返す', async ({ page }) => {
  await expect(page.locator('#chooser')).toBeVisible()
  await page.locator('#chooser label', { hasText: 'つよい' }).click()
  await page.locator('#start').click()
  await expect(page.locator('#chooser')).toBeHidden()
  await expect(page.locator('#board [aria-disabled="false"]')).toHaveCount(4)
  // 置けないマスを押しても、何も起きない。Playwright が、押せるようになるのを待たないように force を付ける
  await cell(page, 0).click({ force: true })
  await expect(page.locator('#mine b')).toHaveText('2')
  await cell(page, 19).click()
  await expect(page.locator('#mine b')).toHaveText('4')
  await expect(page.locator('#theirs b')).toHaveText('1')
  await expect(spoken(page, '#message')).toHaveText('相手が考えています')
  // 相手の番には置けない
  await expect(page.locator('#board [aria-disabled="false"]')).toHaveCount(0)
  await cell(page, 18).click({ force: true })
  await expect(page.locator('#mine b')).toHaveText('4')
  await page.clock.runFor(REPLY_MS)
  await expect(spoken(page, '#message')).toHaveText('あなたの番です')
  const match = await current(page)
  expect(match).toMatchObject({ level: 'hard', color: 1 })
  expect(match.game.moves).toHaveLength(2)
})

test('白を選ぶと、相手が先に置く', async ({ page }) => {
  await page.locator('#chooser label', { hasText: '後に置く' }).click()
  await page.locator('#start').click()
  await expect(spoken(page, '#message')).toHaveText('相手が考えています')
  await page.clock.runFor(REPLY_MS)
  await expect(spoken(page, '#message')).toHaveText('あなたの番です')
  await expect(page.locator('#undo')).toBeDisabled()
  const { color, game } = await current(page)
  expect(color).toBe(-1)
  expect(game.moves).toHaveLength(1)
})

test('最後まで対局でき、結果と成績が出て、もう一度遊べる', async ({ page }) => {
  await page.locator('#chooser label', { hasText: 'やさしい' }).click()
  await page.locator('#start').click()
  while ((await page.locator('.score.turn').count()) > 0) {
    const { game } = await current(page)
    if (game.turn === 1) await cell(page, placeable(game.board, 1).at(-1)!).click()
    else await page.clock.runFor(REPLY_MS)
  }
  await expect(page.locator('#panel')).toBeHidden()
  await page.clock.runFor(PANEL_MS)
  await expect(page.locator('#panel-title')).toHaveText(/勝ち|引き分け/)
  const [mine, theirs] = await page.locator('.score b').allTextContents()
  expect((await resultRows(page)).slice(0, 3)).toEqual([`あなた ${mine}個`, `相手 ${theirs}個`, '戻した回数 0回'])
  const marks = Number(mine) > Number(theirs) ? '○1 ×0' : mine === theirs ? '○0 ×0 △1' : '○0 ×1'
  const record = Number(mine) > Number(theirs) ? '1勝0敗' : mine === theirs ? '0勝0敗1分け' : '0勝1敗'
  expect((await resultRows(page))[3]).toBe(`通算 ${record}`)
  const difference = Math.abs(Number(mine) - Number(theirs))
  const played = difference === 0 ? '引き分け' : `${difference}個差で${Number(mine) > Number(theirs) ? '勝ち' : '負け'}`
  const records = `最高記録: ${Number(mine) > Number(theirs) ? `1位 ${played} 戻した回数0` : 'なし'}。直近3回: 前回 ${played} 戻した回数0`
  const none = '最高記録: なし。直近3回: なし'
  expect(await readRecords(page)).toEqual([records, none, none])
  await page.locator('#change').click()
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#close').click()
  await page.locator('#look').click()
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#new').click()
  await expect(page.locator('#levels small').first()).toHaveText(marks)
  await page.locator('#start').click()
  await expect(page.locator('#mine b')).toHaveText('2')
  await expect(spoken(page, '#record')).toHaveText(`やさしい ${record}`)
})

test('置ける場所がないと、知らせてからパスになる', async ({ page }) => {
  await openMatch(page, 'normal black e6f6g6g7d3h6h8f8')
  await expect(spoken(page, '#message')).toHaveText('あなたは置けないのでパスです')
  // 盤面の上にも大きく出し、相手が置いたら消す
  await page.clock.runFor(REPLY_MS)
  await expect(page.locator('#pass')).toBeVisible()
  await expect(page.locator('#pass')).toHaveText('パス')
  expect((await current(page)).game.moves).toHaveLength(8)
  await page.clock.runFor(PASS_MS - REPLY_MS)
  expect((await current(page)).game.moves).toHaveLength(9)
  await expect(page.locator('#pass')).toBeHidden()
})

test('相手がパスしたときも盤面の上に出し、出ている間も置ける', async ({ page }) => {
  await openMatch(page, 'normal white e6f6g6g7d3h6h8f8')
  await expect(spoken(page, '#message')).toHaveText('相手はパス。あなたの番です')
  await expect(page.locator('#message .sign'), '画面には「パス」だけを出す').toHaveText('パス')
  await page.clock.runFor(REPLY_MS)
  await expect(page.locator('#pass')).toHaveText('パス')
  const { game } = await current(page)
  await cell(page, placeable(game.board, -1)[0]).click()
  expect((await current(page)).game.moves).toHaveLength(9)
  await expect(page.locator('#pass')).toBeHidden()
})

test('1手戻すと、自分が前に置く直前に戻る', async ({ page }) => {
  await openMatch(page, 'normal black d3c3c4')
  // 相手が考えている間に戻したら、相手は置かない
  await page.locator('#undo').click()
  expect((await current(page)).game.moves).toEqual([19, 18])
  await page.clock.runFor(PASS_MS)
  expect((await current(page)).game.moves).toEqual([19, 18])
  await page.locator('#undo').click()
  await expect(page.locator('#undo')).toBeDisabled()
  expect((await current(page)).game.moves).toEqual([])
})

test('戻した回数を数え、開き直しても残り、新しい対局で0に戻る', async ({ page }) => {
  const undos = spoken(page, '#undos')
  await openMatch(page, 'easy black d3c3')
  await expect(undos, '回数を残していなかったころの対局').toHaveText('戻した回数 0')
  const answer = async () => {
    await cell(page, 26).click()
    await page.clock.runFor(REPLY_MS)
    return (await current(page)).game.moves
  }
  const first = await answer()
  for (let i = 1; i <= 5; i++) {
    await page.locator('#undo').click()
    await expect(undos).toHaveText(`戻した回数 ${i}`)
    expect(await answer(), '同じ手には、相手も同じ手を返す').toEqual(first)
  }
  await reload(page)
  await expect(undos).toHaveText('戻した回数 5')
  await page.locator('#new').click()
  await page.locator('#start').click()
  await expect(undos).toHaveText('戻した回数 0')
})

test('戻した回数を記録に残し、同じ石の差なら少ないほうを最高記録にする', async ({ page }) => {
  // 黒があと1手で白の石をなくす対局
  const finish = async (undos: number) => {
    await openMatch(page, `normal black e6f4e3f6g5d6e7f5 ${undos} 0`)
    await cell(page, 34).click()
    await page.clock.runFor(PANEL_MS)
    await expect(page.locator('#panel')).toBeVisible()
    expect((await resultRows(page)).slice(0, 3)).toEqual(['あなた 13個', '相手 0個', `戻した回数 ${undos}回`])
    return (await readRecords(page))[1]
  }
  const won = (undos: number) => `13個差で勝ち 戻した回数${undos}`
  expect(await finish(3)).toBe(`最高記録: 1位 ${won(3)}。直近3回: 前回 ${won(3)}`)
  expect(await finish(4)).toBe(`最高記録: 1位 ${won(3)}。直近3回: 前回 ${won(4)}、2回前 ${won(3)}`)
  expect(await finish(1)).toBe(`最高記録: 1位 ${won(1)}。直近3回: 前回 ${won(1)}、2回前 ${won(4)}、3回前 ${won(3)}`)
  expect(await endingOf(page)).toEqual({ score: '13個差で勝ち', record: true, ranking: [`1位 今回 ${won(1)}`, '2位 なし', '3位 なし'] })
})

test('閉じても、続きから遊べる', async ({ page }) => {
  await openMatch(page, 'hard white d3c3')
  await expect(page.locator('#chooser')).toBeHidden()
  await page.clock.runFor(REPLY_MS)
  const { game } = await current(page)
  expect(game.moves).toHaveLength(3)
  await reload(page)
  expect((await current(page)).game).toEqual(game)
  await expect(spoken(page, '#record')).toHaveText('つよい')
})

test('対局の途中で「新しい対局」を開いても、閉じれば続けられる', async ({ page }) => {
  await openMatch(page, 'hard black d3c3')
  await page.locator('#new').click()
  await page.locator('#chooser label', { hasText: 'やさしい' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#chooser')).toBeHidden()
  const match = await current(page)
  expect(match.level).toBe('hard')
  expect(match.game.moves).toEqual([19, 18])
})

test('キーボードだけで置ける', async ({ page }) => {
  await page.locator('#start').focus()
  await page.keyboard.press('Enter')
  await cell(page, 19).focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  expect((await current(page)).game.moves).toEqual([26])
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で置ける', async ({ page }) => {
    await page.locator('#start').tap()
    await cell(page, 19).tap()
    await page.clock.runFor(REPLY_MS)
    expect((await current(page)).game.moves).toHaveLength(2)
  })
})
