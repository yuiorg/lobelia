import type { Page } from '@playwright/test'
import { PHONE, centerOf, expect, openGame, reload, test } from './support.ts'

/** いちばん長い道でも、たどり終わる時間。 */
const TRACE_MS = 9000

const starts = (page: Page) => page.locator('.start')
const message = (page: Page) => page.locator('#message')
const own = (page: Page) => page.locator('#own path')
const people = (page: Page) => page.locator('#people')

const trace = async (page: Page, lane: number) => {
  await starts(page).nth(lane).click()
  await page.clock.runFor(TRACE_MS)
}
/** 全員の「→」のあとの結果。 */
const summary = (page: Page) => page.locator('#summary b').allTextContents()
/** 下に並ぶ結果。 */
const goals = (page: Page) => page.locator('.goal .text').allTextContents()

test.beforeEach(({ page }) => openGame(page, 'amidakuji'))

test('何も入力しなくても、1人ずつたどれて、残りをまとめてたどると全員の結果が出る', async ({ page }) => {
  await expect(starts(page)).toHaveCount(4)
  await expect(message(page)).toHaveText('上から1つ選ぶ')
  await starts(page).nth(1).click()
  await page.clock.runFor(600)
  await expect(message(page)).toHaveText('')
  await expect(page.locator('.goal.arrived')).toHaveCount(0)
  await page.clock.runFor(TRACE_MS)
  await expect(message(page)).toHaveText(/^どんぐり → (あたり|はずれ)$/)
  await expect(page.locator('.goal.arrived')).toHaveCount(1)
  const first = (await message(page).innerText()).split(' → ')[1]
  await expect(page.locator('#summary')).toBeHidden()

  await page.getByRole('button', { name: '残りもたどる' }).click()
  await page.clock.runFor(TRACE_MS)
  const results = await summary(page)
  expect(results.toSorted()).toEqual(['あたり', 'はずれ', 'はずれ', 'はずれ'])
  expect(results[1]).toBe(first)
  await expect(page.locator('#all')).toBeHidden()

  await page.getByRole('button', { name: 'もう一度' }).click()
  await expect(message(page)).toHaveText('上から1つ選ぶ')
  await expect(page.locator('#runners .toy')).toHaveCount(0)
  await expect(page.locator('#trails path')).toHaveCount(0)
  await expect(page.locator('#all')).toBeFocused()
})

test('たどった人は、線の先の結果の所に着く', async ({ page }) => {
  await trace(page, 0)
  const runner = await centerOf(page, '#runners .toy')
  const goal = await centerOf(page, '.goal.arrived')
  expect(Math.abs(runner.x - goal.x)).toBeLessThan(2)
  await expect(message(page)).toHaveText(`ビー玉 → ${await page.locator('.goal.arrived .text').innerText()}`)
})

test('隠れた線は、全員がたどり終わるまで、ページのどこにも出さない', async ({ page }) => {
  const count = () => page.locator('#lines path').count()
  const before = await count()
  await trace(page, 0)
  expect(await count()).toBe(before)
  await page.locator('#all').click()
  await page.clock.runFor(TRACE_MS)
  expect(await count()).toBeGreaterThan(before)
})

test('間を押すと線が増え、もう一度押すと消え、たどり始めたら足せない', async ({ page }) => {
  const gap = page.locator('.gap').nth(1)
  await expect(page.locator('#cover')).toHaveText('間を押すと線が増える')
  await gap.click({ position: { x: 20, y: 120 } })
  await expect(own(page)).toHaveCount(1)
  await expect(page.locator('#cover')).toHaveText('')
  await gap.click({ position: { x: 20, y: 60 } })
  await expect(own(page)).toHaveCount(2)
  await gap.click({ position: { x: 20, y: 120 } })
  await expect(own(page)).toHaveCount(1)
  // キーボードでも足せる
  await page.locator('.gap').nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(own(page)).toHaveCount(2)
  await trace(page, 0)
  await expect(gap).toBeHidden()
  await expect(own(page)).toHaveCount(2)
})

test('人数は2人から8人まで変えられる', async ({ page }) => {
  for (let i = 0; i < 4; i++) await page.locator('#more').click()
  await expect(people(page)).toHaveText('8人')
  await expect(page.locator('#more')).toBeDisabled()
  await expect(starts(page)).toHaveCount(8)
  await page.locator('#all').click()
  await page.clock.runFor(TRACE_MS)
  expect((await summary(page)).filter((text) => text === 'あたり')).toHaveLength(1)
  for (let i = 0; i < 6; i++) await page.locator('#fewer').click()
  await expect(people(page)).toHaveText('2人')
  await expect(page.locator('#fewer')).toBeDisabled()
  await expect(starts(page)).toHaveCount(2)
})

test('名前と結果を書きかえられ、次に開いたときも残る。外へは何も送らない', async ({ page }) => {
  const sent: string[] = []
  // 絵は data: で入っていて、アイコンの読み込みだけがある
  page.on('request', (request) => /^data:|\/assets\/icon-[\w-]+\.svg$/.test(request.url()) || sent.push(request.url()))
  await page.locator('#edit-button').click()
  await page.getByLabel('ビー玉の名前').fill('<b>たろう</b>')
  await page.getByLabel('どんぐりの名前').fill('はなこ')
  await page.getByRole('button', { name: '1番、2番…' }).click()
  await page.getByLabel('結果1').fill('そうじ')
  await page.keyboard.press('Enter')
  await expect(page.locator('#edit')).toBeHidden()
  expect((await goals(page)).toSorted()).toEqual(['2番', '3番', '4番', 'そうじ'])
  await expect(starts(page).nth(0)).toHaveText('<b>たろう</b>')
  await trace(page, 1)
  await expect(message(page)).toHaveText(/^はなこ → /)
  expect(sent).toEqual([])

  const before = await goals(page)
  const said = await message(page).innerText()
  await reload(page)
  await expect(message(page)).toHaveText(said)
  expect(await goals(page)).toEqual(before)
  await expect(page.locator('#runners .toy')).toHaveCount(1)
  await expect(starts(page).nth(1)).toHaveAttribute('aria-disabled', 'true')
})

test('保存が読めない値でも遊べる', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('amidakuji-setup', '{')
    localStorage.setItem('amidakuji-round', '{"bars":5}')
  })
  await reload(page)
  await trace(page, 0)
  await expect(message(page)).toHaveText(/^ビー玉 → /)
})

test('動きを減らす設定では、待たずに結果が出る', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#all').click()
  await page.clock.runFor(100)
  await expect(page.locator('#summary li')).toHaveCount(4)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('8人でも指で押せる大きさで、横にはみ出さない', async ({ page }) => {
    for (let i = 0; i < 4; i++) await page.locator('#more').tap()
    for (const start of await starts(page).all()) expect((await start.boundingBox())!.width).toBeGreaterThanOrEqual(40)
    await page.locator('.gap').nth(6).tap()
    await expect(own(page)).toHaveCount(1)
    await starts(page).nth(7).tap()
    await page.clock.runFor(TRACE_MS)
    await expect(message(page)).toHaveText(/^鉛筆 → /)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
  })

  test('はじめの画面は、下のボタンまで1画面に収まる', async ({ page }) => {
    const { y, height } = (await page.locator('#all').boundingBox())!
    expect(y + height).toBeLessThanOrEqual(PHONE.viewport.height)
  })
})
