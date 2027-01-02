import type { Page } from '@playwright/test'
import { COUNT_MS } from '../src/ending.ts'
import { PHONE, endingOf, expect, hidePage, openGame, readRecords, reload, spoken, test } from './support.ts'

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
/** まちがえてから、得点を数え始めるまで。 */
const MISSED_MS = 1500 + 100
const NO_RECORD = '最高記録: なし。直近3回: なし'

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

test('まちがえると終わり、最高記録と直近の記録に載る', async ({ page }) => {
  await start(page)
  await answer(page, await watch(page))
  await page.clock.runFor(1000)
  const total = await watch(page)
  await answer(page, total + 1)
  await expect(spoken(page, '#message')).toHaveText('ちがいます')
  await page.clock.runFor(MISSED_MS + COUNT_MS)
  expect(await endingOf(page)).toEqual({ score: '1問', record: true, ranking: ['1位 今回 1問', '2位 なし', '3位 なし'] })
  await expect(page.locator('#result h3').last()).toHaveText('まちがえた問題')
  const numbers = (await page.locator('#result-numbers').textContent())!.split(' + ').map(Number)
  expect(numbers.reduce((sum, number) => sum + number, 0)).toBe(total)
  await expect(page.locator('#result-answers')).toHaveText(`正しい答え${total}あなたの答え${total + 1}`)
  expect(await readRecords(page)).toEqual(['最高記録: 1位 1問。直近3回: 前回 1問', NO_RECORD, NO_RECORD])
  // もう一度は、0問で終える
  await page.locator('#again').click()
  await answer(page, (await watch(page)) + 1)
  // 知らせている間に別のタブへ移っても、記録は残る
  await hidePage(page)
  await reload(page)
  expect(await readRecords(page)).toEqual(['最高記録: 1位 1問。直近3回: 前回 0問、2回前 1問', NO_RECORD, NO_RECORD])
})

test('結果の画面から、難しさを変えて始められる', async ({ page }) => {
  await start(page)
  await answer(page, (await watch(page)) + 1)
  await page.clock.runFor(MISSED_MS + COUNT_MS)
  await page.locator('#change').click()
  await expect(page.locator('#result')).toBeHidden()
  await start(page, 'むずかしい')
  await page.clock.runFor(2900)
  await expect(page.locator('#number')).toHaveText(/^\d{3}$/)
})

test('見ている途中で別のタブへ移ると止まり、別の問題で続けられる', async ({ page }) => {
  await start(page, 'むずかしい')
  await page.clock.runFor(2900)
  const first = await page.locator('#number').textContent()
  expect(first).toMatch(/^\d{3}$/)
  await hidePage(page)
  await page.clock.runFor(30_000)
  await expect(key(page, '1')).toBeDisabled()
  await page.locator('#go').click()
  await page.clock.runFor(2900)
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

  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 667, height: 375 }]) {
    test(`3桁の数字が15個あっても、結果が1画面に収まる（${viewport.width}×${viewport.height}）`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await start(page, 'むずかしい')
      for (let i = 0; i < 24; i++) {
        await answer(page, await watch(page))
        await page.clock.runFor(1000)
      }
      await answer(page, (await watch(page)) + 1)
      await page.clock.runFor(MISSED_MS + COUNT_MS)
      await expect(page.locator('#result-numbers span')).toHaveCount(15)
      const result = page.locator('#result')
      expect(await result.evaluate((box) => [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight])).toEqual([0, 0])
      for (const part of ['.ending-score', '#result-answers', '#again']) await expect(result.locator(part)).toBeInViewport({ ratio: 1 })
    })
  }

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
