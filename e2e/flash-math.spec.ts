import type { Page } from '@playwright/test'
import { PHONE, expect, hidePage, openGame, reload, spoken, test } from './support.ts'

/** 数字が全部出終わるまで時計を進め、画面に出た数字の合計を返す。 */
async function watch(page: Page): Promise<number> {
  await page.evaluate(() => {
    const target = document.querySelector('#number')!
    const seen: number[] = []
    Object.assign(window, { seen })
    new MutationObserver((records) => {
      for (const { addedNodes } of records) for (const node of addedNodes) if (/^\d+$/.test(node.textContent ?? '')) seen.push(Number(node.textContent))
    }).observe(target, { childList: true })
  })
  for (let i = 0; i < 40 && (await key(page, '1').isDisabled()); i++) await page.clock.runFor(500)
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
  await expect(spoken(page, '#question')).toContainText(`数字は${seen.length}個`)
  return seen.reduce((sum, number) => sum + number, 0)
}

const key = (page: Page, name: string) => page.locator(`#keypad button[data-key="${name}"]`)
const start = async (page: Page, level = 'やさしい') => {
  await page.locator('#chooser label', { hasText: level }).click()
  await page.locator('#start').click()
}
const answer = async (page: Page, value: number) => {
  await page.keyboard.type(String(value))
  await page.keyboard.press('Enter')
}
const records = (page: Page, where: 'result' | 'chooser') => spoken(page, `#${where}-records`)

test.beforeEach(({ page }) => openGame(page, 'flash-math'))

test('出た数字の合計を答えると正解になり、次の問題へ進む', async ({ page }) => {
  await start(page, 'ふつう')
  for (let cleared = 1; cleared <= 3; cleared++) {
    await answer(page, await watch(page))
    await expect(spoken(page, '#message')).toHaveText('正解')
    await expect(spoken(page, '#cleared')).toHaveText(`正解 ${cleared}問`)
    await page.clock.runFor(1000)
  }
  // 2問正解するごとに、数字が増える
  await expect(spoken(page, '#question')).toHaveText('数字は4個')
})

test('まちがえて、ジョーカーを使わずに終わると、最高記録に載る', async ({ page }) => {
  await start(page)
  await answer(page, await watch(page))
  await page.clock.runFor(1000)
  const total = await watch(page)
  await answer(page, total + 1)
  await expect(spoken(page, '#message')).toHaveText('ちがいます')
  await expect(page.locator('#keypad')).toBeHidden()
  await page.locator('#give-up').click()
  await expect(spoken(page, '#result-sum')).toContainText(`= ${total}、入れた答えは${total + 1}`)
  await expect(records(page, 'result')).toHaveText('最高記録: 1位 1問。直近の記録: 1問')
  await expect(page.locator('#result-records .now')).toHaveCount(2)
  // もう一度は、0問で終える
  await page.locator('#again').click()
  await answer(page, (await watch(page)) + 1)
  await page.locator('#give-up').click()
  await expect(records(page, 'result')).toHaveText('最高記録: 1位 1問。直近の記録: 0問、1問')
  await reload(page)
  await expect(records(page, 'chooser')).toHaveText('最高記録: 1位 1問。直近の記録: 0問、1問')
  // 記録は難しさごとに分かれる
  await page.locator('#chooser label', { hasText: 'ふつう' }).click()
  await expect(records(page, 'chooser')).toHaveText('最高記録: なし。直近の記録: なし')
})

test('ジョーカーは確かめてから使い、同じ問題をゆっくり見直せる。最高記録には載らない', async ({ page }) => {
  await start(page)
  await expect(page.locator('#joker')).toBeDisabled()
  const total = await watch(page)
  const dialog = page.getByRole('dialog', { name: 'ジョーカー' })
  await page.locator('#joker').click()
  await expect(dialog).toContainText('最高記録に載りません')
  await dialog.getByRole('button', { name: 'やめる' }).click()
  await expect(key(page, '1')).toBeEnabled()
  await page.locator('#joker').click()
  await dialog.getByRole('button', { name: 'ジョーカーを使う' }).click()
  await expect(spoken(page, '#question')).toHaveText('ジョーカーで見直し、数字は3個')
  expect(await watch(page)).toBe(total)
  await answer(page, total)
  await page.clock.runFor(1000)
  // 使えるのは1回だけ。次にまちがえると終わる
  const next = await watch(page)
  await expect(page.locator('#joker')).toBeDisabled()
  await answer(page, next + 1)
  await expect(records(page, 'result')).toHaveText('最高記録: なし。直近の記録: 1問（ジョーカー）')
})

test('まちがえた後でも、ジョーカーで続けられる', async ({ page }) => {
  await start(page)
  const total = await watch(page)
  await answer(page, total + 1)
  await page.locator('#rescue-joker').click()
  expect(await watch(page)).toBe(total)
  await answer(page, total)
  await expect(spoken(page, '#cleared')).toHaveText('正解 1問')
})

test('見ている途中で別のタブへ移ると止まり、別の問題で続けられる', async ({ page }) => {
  await start(page, 'むずかしい')
  await page.clock.runFor(1900)
  const first = await page.locator('#number').textContent()
  expect(first).toMatch(/^\d{3}$/)
  await hidePage(page)
  await page.clock.runFor(30_000)
  await expect(key(page, '1')).toBeDisabled()
  await page.locator('#go').click()
  await page.clock.runFor(1900)
  expect(await page.locator('#number').textContent()).not.toBe(first)
})

test('答えている途中で難しさの画面を開いても、戻って続けられる', async ({ page }) => {
  await start(page)
  const total = await watch(page)
  await page.keyboard.type('9')
  await page.locator('#new').click()
  // 後ろの答えは変わらない
  await page.keyboard.type('9')
  await page.locator('#close').click()
  await expect(page.locator('#number')).toHaveText('9')
  await page.keyboard.press('Backspace')
  await answer(page, total)
  await expect(spoken(page, '#message')).toHaveText('正解')
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で答えを入れて、消して、答えられる', async ({ page }) => {
    await page.locator('#start').tap()
    const total = String(await watch(page))
    await key(page, '0').tap()
    await key(page, 'delete').tap()
    for (const digit of total) await key(page, digit).tap()
    await expect(page.locator('#number')).toHaveText(total)
    await key(page, 'enter').tap()
    await expect(spoken(page, '#message')).toHaveText('正解')
  })
})
