import type { Page } from '@playwright/test'
import { HOLD_MS, ROWS, SCROLL_MS, VISIBLE } from '../games/amidakuji/kuji.ts'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, centerOf, endingOf, expect, openGame, readRecords, reload, test } from './support.ts'

/** いちばん長い道でも、着くまでの時間。次のくじが出る前に止まる長さ。 */
const TRACE_MS = 6000
const NEXT_MS = 1500
/** はずれてから、得点を数え終わるまで。 */
const ENDING_MS = 1800 + COUNT_MS + 100

const message = (page: Page) => page.locator('#message')
const streak = (page: Page) => page.locator('#streak b')
const again = (page: Page) => page.getByRole('button', { name: 'もう一度' })
const lines = (page: Page) => page.locator('#lines path').count()

/** 線を見せる流れを、選べるところまで進める。 */
const look = (page: Page) => page.clock.runFor(HOLD_MS + SCROLL_MS + 50)
async function begin(page: Page) {
  await page.getByRole('button', { name: 'はじめる' }).click()
  await look(page)
}

/** 着いたところで時間を止める。 */
async function pick(page: Page, lane: number) {
  await page.locator('.start').nth(lane).click()
  for (let passed = 0; passed < TRACE_MS; passed += 200) {
    await page.clock.runFor(200)
    if ((await message(page).textContent()) !== '') return
  }
}

/** はずれるまで選び続け、続けて当てた回数を返す。 */
async function playToEnd(page: Page): Promise<number> {
  for (let hits = 0; hits < 30; hits++) {
    await expect(streak(page)).toHaveText(String(hits))
    await pick(page, hits % 5)
    if ((await message(page).textContent()) === 'はずれ…') return hits
    await expect(message(page)).toHaveText('あたり！')
    await expect(streak(page)).toHaveText(String(hits + 1))
    await page.clock.runFor(NEXT_MS)
    await look(page)
  }
  throw new Error('30回続けて当たった')
}

test.beforeEach(({ page }) => openGame(page, 'amidakuji'))

test('当たると次へ進み、はずれると終わって、続けて当てた回数が記録に残り、すぐやり直せる', async ({ page }) => {
  await begin(page)
  await expect(message(page)).toHaveText('上から1つ選ぶ')
  await expect(page.locator('.goal.hit')).toHaveCount(4)
  const played: number[] = []
  for (let i = 0; i < 3; i++) {
    const hits = await playToEnd(page)
    played.unshift(hits)
    await page.clock.runFor(ENDING_MS)
    expect((await endingOf(page)).score).toBe(`${hits}回`)
    await expect(again(page)).toBeFocused()
    await again(page).click()
    await look(page)
    await expect(streak(page)).toHaveText('0')
    await expect(page.locator('.goal.hit')).toHaveCount(4)
    await expect(page.locator('#panel')).toBeHidden()
  }
  expect(Math.max(...played), '1回も当たらない乱数では、確かめたことにならない').toBeGreaterThan(0)
  const [records] = await readRecords(page)
  expect(records).toContain(`最高記録: 1位 ${Math.max(...played)}回`)
  expect(records).toContain(`前回 ${played[0]}回、2回前 ${played[1]}回、3回前 ${played[2]}回`)
})

test('おもちゃは線の先に着き、そこに書いてあるとおりの結果になる', async ({ page }) => {
  await begin(page)
  await pick(page, 2)
  const runner = await centerOf(page, '#runner .toy')
  const goal = await centerOf(page, '.goal.chosen')
  expect(Math.abs(runner.x - goal.x)).toBeLessThan(2)
  expect(await message(page).innerText()).toContain(await page.locator('.goal.chosen').innerText())
})

test('下の当たりを見せてから上へ動き、上に着いたら選べて、おもちゃを追って下りる', async ({ page }) => {
  /** 紙の見えている所に、少しでも入っているか。 */
  const shown = (selector: string) =>
    page.locator(selector).first().evaluate((element) => {
      const [box, paper] = [element, document.querySelector('#paper')!].map((target) => target.getBoundingClientRect())
      return box.bottom > paper.top && box.top < paper.bottom
    })
  const empty = await lines(page)
  expect(await shown('.goal')).toBe(true)
  await page.getByRole('button', { name: 'はじめる' }).click()
  await expect(message(page)).toHaveText('よく見て！')
  const all = await lines(page)
  expect(all).toBeGreaterThan(empty)
  await page.clock.runFor(HOLD_MS - 100)
  expect(await shown('.goal')).toBe(true)
  expect(await shown('.start')).toBe(false)
  await page.clock.runFor(100 + SCROLL_MS / 2)
  expect(await shown('.goal')).toBe(false)
  // 動いている間は、まだ選べない
  await page.locator('.start').nth(3).dispatchEvent('click')
  await expect(page.locator('#runner .toy')).toHaveCount(0)
  await page.clock.runFor(SCROLL_MS / 2 + 50)
  await expect(message(page)).toHaveText('上から1つ選ぶ')
  expect(await shown('.start')).toBe(true)
  expect(await shown('.goal')).toBe(false)
  // 通り過ぎた線は、ページのどこにも残さない。見えている所の線は、欠けていない
  const left = await lines(page)
  expect(left).toBeGreaterThan(empty)
  expect(left).toBeLessThan(all)
  const paper = (await page.locator('#paper').boundingBox())!
  const lanes = (await page.locator('#lanes').boundingBox())!
  expect(paper.y + paper.height).toBeLessThan(lanes.y + (lanes.height * (VISIBLE + 0.5)) / (ROWS + 1))

  await page.locator('.start').nth(0).click()
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(400)
    expect(await shown('#runner .toy')).toBe(true)
  }
  // 着くまでは、ほかを選び直せない
  await page.locator('.start').nth(3).dispatchEvent('click')
  await expect(page.locator('.start.picked')).toHaveAccessibleName('ビー玉')
  for (let i = 0; i < 30 && (await message(page).textContent()) === ''; i++) await page.clock.runFor(200)
  expect(await shown('.goal.chosen')).toBe(true)
  expect(await lines(page)).toBe(all)
})

test('はずれたら、くじの全体を見せる', async ({ page }) => {
  await reopen(page, false, 0)
  await expect(page.locator('#paper')).toHaveClass(/whole/)
  const paper = (await page.locator('#paper').boundingBox())!
  for (const selector of ['.start', '.goal']) {
    const { y, height } = (await page.locator(selector).first().boundingBox())!
    expect(y).toBeGreaterThanOrEqual(paper.y)
    expect(y + height).toBeLessThanOrEqual(paper.y + paper.height)
  }
})

/** hits 回当てたあとのくじで、0番目を選んですぐ閉じ、開き直したことにする。 */
async function reopen(page: Page, hit: boolean, hits: number) {
  await page.evaluate(
    ({ hit, hits }) => {
      const misses = Math.min(4, 1 + Math.floor(hits / 2))
      const row = [0, 1, 2, 3, 4].map((slot) => (hit ? slot < 5 - misses : slot >= misses))
      localStorage.setItem('amidakuji-game', JSON.stringify({ kuji: { bars: [], hits: row }, streak: hits, picked: 0, phase: 'moving' }))
    },
    { hit, hits },
  )
  await reload(page)
}

test('2回当てるごとに、はずれが増えたことを知らせる', async ({ page }) => {
  await reopen(page, true, 1)
  await expect(streak(page)).toHaveText('2')
  await expect(page.locator('.goal.hit')).toHaveCount(3)
  await page.getByRole('button', { name: 'はじめる' }).click()
  await expect(message(page)).toHaveText('はずれが増えた！ よく見て！')
  await look(page)
  await expect(message(page)).toHaveText('上から1つ選ぶ')
})

test('選んだあとに閉じても、選び直せず、はずれなら1回だけ記録する', async ({ page }) => {
  // 選んだところで保存される
  await begin(page)
  await page.locator('.start').nth(2).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('amidakuji-game')!))).toMatchObject({ picked: 2, phase: 'moving' })

  await reopen(page, false, 5)
  for (let i = 0; i < 2; i++) {
    await page.clock.runFor(ENDING_MS)
    await expect(again(page)).toBeVisible()
    expect(await endingOf(page)).toMatchObject({ score: '5回', ranking: ['1位 今回 5回', '2位 なし', '3位 なし'] })
    expect(await readRecords(page)).toEqual(['最高記録: 1位 5回。直近3回: 前回 5回'])
    await reload(page)
  }
})

test('選ぶ前に開き直すと、回数はそのままで、新しいくじになる', async ({ page }) => {
  await reopen(page, true, 3)
  await begin(page)
  const saved = () => page.evaluate(() => localStorage.getItem('amidakuji-game'))
  await expect(streak(page)).toHaveText('4')
  const shown = () => page.locator('#lines').innerHTML()
  const before = await shown()
  // 乱数の順番が同じだと同じくじになるので、ずらす
  await page.addInitScript(() => Math.random())
  await reload(page)
  await begin(page)
  await expect(streak(page)).toHaveText('4')
  expect(await shown()).not.toBe(before)
  expect(await saved()).toContain('"streak":4')
})

test('保存が読めない値でも遊べ、前に書いた名前は消す', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('amidakuji-setup', '{"names":["たろう"]}')
    localStorage.setItem('amidakuji-game', '{"kuji":5}')
  })
  await reload(page)
  await expect(streak(page)).toHaveText('0')
  expect(await page.evaluate(() => localStorage.getItem('amidakuji-setup'))).toBe('')
})

test('動きを減らす設定では、待たずに結果が出る', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await begin(page)
  await page.locator('.start').nth(1).click()
  await page.clock.runFor(100)
  await expect(page.locator('.goal.chosen')).toHaveCount(1)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で選べて、終わったあとのボタンまで1画面に収まる', async ({ page }) => {
    await page.getByRole('button', { name: 'はじめる' }).tap()
    await look(page)
    await page.locator('.start').nth(0).tap()
    await expect(page.locator('.start.picked')).toHaveCount(1)
    await reopen(page, false, 0)
    const { y, height } = (await again(page).boundingBox())!
    expect(y + height).toBeLessThanOrEqual(PHONE.viewport.height)
    await again(page).tap()
    await look(page)
    await expect(message(page)).toHaveText('上から1つ選ぶ')
  })
})
