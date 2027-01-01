import type { Page } from '@playwright/test'
import { PHONE, expect, openGame, reload, spoken, test } from './support.ts'

/** 幕が閉じて開くまで。 */
const CURTAIN_MS = 600
/** 当てた子が喜んでから、次の幕が開くまで。 */
const NEXT_MS = 1100

const names = (page: Page) =>
  page.locator('#crowd button').evaluateAll((all) => all.map((button) => button.getAttribute('aria-label')!))
const person = (page: Page, name: string) => page.locator(`#crowd button[aria-label="${name}"]`)
const start = async (page: Page) => {
  await page.locator('#start').click()
  await page.clock.runFor(CURTAIN_MS)
}

/** 名前を覚えておき、初めて見る子を押す。 */
async function findNewcomer(page: Page, seen: Set<string>) {
  const unknown = (await names(page)).filter((name) => !seen.has(name))
  expect(unknown).toHaveLength(1)
  await person(page, unknown[0]).click()
  seen.add(unknown[0])
}

test.beforeEach(({ page }) => openGame(page, 'newcomer'))

test('3人を覚えて始め、初めて見る子を押すと1点になり、次の新入りが来る', async ({ page }) => {
  const seen = new Set(await names(page))
  expect(seen.size).toBe(3)
  await start(page)
  await expect(page.locator('#start')).toBeHidden()
  for (let score = 1; score <= 20; score++) {
    await findNewcomer(page, seen)
    await expect(spoken(page, '#message')).toHaveText('当たり！')
    await expect(spoken(page, '#score')).toHaveText(`見つけた数 ${score}`)
    await page.clock.runFor(NEXT_MS)
    // 20人を超えたら、何人かは休む
    await expect(page.locator('#crowd button')).toHaveCount(Math.min(score + 4, 20))
  }
})

test('前からいた子を押すと終わり、どの子が新入りだったかがわかり、もう一度遊べる', async ({ page }) => {
  const [old] = await names(page)
  await start(page)
  await person(page, old).click()
  await expect(spoken(page, '#message')).toHaveText('前からいた子でした')
  await expect(page.locator('#crowd .wrong')).toHaveAccessibleName(`${old}（前からいた）`)
  await expect(page.locator('#crowd .new')).toHaveAccessibleName(/（新入り）$/)
  await page.locator('#crowd .new').click({ force: true })
  await expect(spoken(page, '#score')).toHaveText('見つけた数 0')
  await start(page)
  await expect(page.locator('#crowd button')).toHaveCount(3)
  await expect(spoken(page, '#message')).toHaveText('この3人を覚えたら、始めてください')
})

test('幕が動いている間は選べない', async ({ page }) => {
  await page.locator('#start').click()
  await page.clock.runFor(300)
  await page.locator('#crowd button').first().click({ force: true })
  await expect(spoken(page, '#message')).toHaveText('初めて見る子を選んでください')
  await expect(page.locator('#crowd button[aria-disabled="false"]')).toHaveCount(0)
  await page.clock.runFor(CURTAIN_MS)
  await expect(page.locator('#crowd button[aria-disabled="false"]')).toHaveCount(4)
})

test('閉じても続きから遊べる。終わったあとは、新しく始まる', async ({ page }) => {
  const seen = new Set(await names(page))
  await start(page)
  await findNewcomer(page, seen)
  await page.clock.runFor(NEXT_MS)
  const before = await names(page)
  await reload(page)
  expect(await names(page)).toEqual(before)
  await expect(spoken(page, '#score')).toHaveText('見つけた数 1')
  // 当てた直後に閉じても、その点は残り、次へ進む
  await findNewcomer(page, seen)
  await reload(page)
  await page.clock.runFor(NEXT_MS)
  await expect(spoken(page, '#score')).toHaveText('見つけた数 2')
  await expect(page.locator('#crowd button')).toHaveCount(6)
  await person(page, [...seen][0]).click()
  await reload(page)
  await expect(page.locator('#crowd button')).toHaveCount(3)
})

test('ジョーカーは3人に絞る。使った回は、直近の記録にだけ載る', async ({ page }) => {
  const seen = new Set(await names(page))
  await expect(spoken(page, '#records')).toHaveText('最高記録: なし。直近の記録: なし')
  await start(page)
  for (let i = 0; i < 2; i++) {
    await findNewcomer(page, seen)
    await page.clock.runFor(NEXT_MS)
  }
  await person(page, [...seen][0]).click()
  await expect(spoken(page, '#records')).toHaveText('最高記録: 1位 2人。直近の記録: 2人')
  await expect(page.locator('#joker')).toBeHidden()

  await start(page)
  seen.clear()
  for (const name of await names(page)) seen.add(name)
  await start(page)
  const joker = page.locator('#joker')
  const dialog = page.getByRole('dialog', { name: 'ジョーカー' })
  // やめれば、何も変わらない
  await joker.click()
  await dialog.getByRole('button', { name: 'やめる' }).click()
  await expect(page.locator('#note')).toBeHidden()
  await expect(page.locator('#crowd .out')).toHaveCount(0)
  await joker.click()
  await dialog.getByRole('button', { name: 'ジョーカーを使う' }).click()
  await expect(page.locator('#crowd button:not(.out)')).toHaveCount(3)
  await expect(page.locator('#note')).toBeVisible()
  await expect(spoken(page, '#jokers')).toHaveText('ジョーカーは残り2つ')
  await expect(joker).toBeDisabled()
  // 閉じて開き直しても、使ったことは消えない
  await reload(page)
  await expect(page.locator('#crowd button:not(.out)')).toHaveCount(3)
  for (let i = 0; i < 3; i++) {
    await findNewcomer(page, seen)
    await page.clock.runFor(NEXT_MS)
  }
  await expect(joker).toBeEnabled()
  await person(page, [...seen][0]).click()
  const result = '最高記録: 1位 2人。直近の記録: 3人（ジョーカー）、2人'
  await expect(spoken(page, '#records')).toHaveText(result)
  await reload(page)
  await expect(spoken(page, '#records')).toHaveText(result)
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('指で選べて、20人並んでも1画面に収まり、舞台の大きさは変わらない', async ({ page }) => {
    const seen = new Set(await names(page))
    const stage = await page.locator('#stage').boundingBox()
    await page.locator('#start').tap()
    await page.clock.runFor(CURTAIN_MS)
    for (let i = 0; i < 17; i++) {
      const name = (await names(page)).find((name) => !seen.has(name))!
      await person(page, name).tap()
      seen.add(name)
      await page.clock.runFor(NEXT_MS)
    }
    await expect(page.locator('#crowd button')).toHaveCount(20)
    expect(await page.locator('#stage').boundingBox()).toEqual(stage)
    const sizes = await page.locator('#crowd button').evaluateAll((all) => all.map((button) => button.getBoundingClientRect()))
    for (const { width, height, bottom } of sizes) {
      expect(Math.min(width, height)).toBeGreaterThan(60)
      expect(bottom).toBeLessThanOrEqual(PHONE.viewport.height)
    }
  })
})
