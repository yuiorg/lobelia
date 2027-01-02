import { test as base, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { seededRandom } from '../src/random.ts'

export { expect, seededRandom }

/** ページの中でエラーが出たら失敗にする、共通の test。ゲームのテストでは、必ずこれを使う。 */
export const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      await use()
      expect(errors, 'ページの中で出たエラー').toEqual([])
    },
    { auto: true },
  ],
})

/** スマホの画面と指の操作。test.use(PHONE) で使う。 */
export const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }

/**
 * ゲームを開く。乱数を固定し、時計を止める。
 * 時間は page.clock.runFor(ミリ秒) で進める。実際には待たないので、すぐ終わり、結果も毎回同じになる。
 */
export async function openGame(page: Page, name: string) {
  await page.addInitScript(`Math.random = (${seededRandom})()`)
  await page.addInitScript(recordDrawing)
  await page.clock.install({ time: 0 })
  await page.goto(`games/${name}/index.html`)
  await page.clock.pauseAt(60_000)
  await page.clock.runFor(100)
}

/** 再読み込みして、最初の画面が出るまで進める。 */
export async function reload(page: Page) {
  await page.reload()
  await page.clock.runFor(100)
}

type Call = { name: string; args: unknown[] }

/** canvas に描いた内容を、最後の1画面ぶんだけ記録する。画面は clearRect から描き始める。 */
function recordDrawing() {
  const calls: Call[] = []
  Object.assign(window, { drawing: calls })
  const context = CanvasRenderingContext2D.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
  for (const name of ['clearRect', 'fillText', 'roundRect', 'arc', 'lineTo']) {
    const original = context[name]
    context[name] = function (...args) {
      if (name === 'clearRect') calls.length = 0
      calls.push({ name, args })
      return original.apply(this, args)
    }
  }
}

/** 今の画面で、canvas の命令 name に渡された値の一覧。 */
export function drawn(page: Page, name: 'roundRect' | 'arc' | 'lineTo'): Promise<number[][]> {
  return page.evaluate(
    (name) => (window as unknown as { drawing: Call[] }).drawing.filter((c) => c.name === name).map((c) => c.args as number[]),
    name,
  )
}

/** 今の画面で、canvas に書かれている文。 */
export function drawnTexts(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as { drawing: Call[] }).drawing.filter((c) => c.name === 'fillText').map((c) => String(c.args[0])),
  )
}

type Point = { x: number; y: number }

/** 要素の中央の、画面上の位置。 */
export async function centerOf(page: Page, selector: string): Promise<Point> {
  const box = (await page.locator(selector).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** 本物の指と同じ順番でイベントが届くように、ブラウザに直接タッチを送る。 */
export async function createFinger(page: Page) {
  const browser = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) =>
    browser.send('Input.dispatchTouchEvent', { type, touchPoints })
  const finger = {
    down: (point: Point) => send('touchStart', [point]),
    move: (point: Point) => send('touchMove', [point]),
    up: () => send('touchEnd', []),
    async swipe(from: Point, dx: number, dy: number) {
      await finger.down(from)
      for (let i = 1; i <= 5; i++) await finger.move({ x: from.x + (dx * i) / 5, y: from.y + (dy * i) / 5 })
      await finger.up()
    },
  }
  return finger
}

/** 別のタブへ移ったことにする。 */
export async function hidePage(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

/** 終わった画面の結果を、「得点 120」のような1行ずつの文にする。 */
export const resultRows = (page: Page) =>
  page.locator('.ending-details > div').evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent).join(' ')))

/** ページの時計で今日の、記録に付く日付。「2027/1/2」の形。 */
export const todayOf = (page: Page) => page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`
  })

/**
 * 読み上げの文から、記録を出した日を除く。テストの時計の日付は端末の時間帯で変わるので、得点と順位だけを比べる。
 * 日付そのものは、ブロック崩しのテストで確かめる。
 */
const withoutDates = (texts: string[]) => texts.map((text) => text.replace(/（\d+年\d+月\d+日）/g, ''))

/** 終わった画面の、大きい得点と、「新記録！」と、1位から3位まで。読み上げの文で返す。今回の行には「今回」が付く。 */
export async function endingOf(page: Page) {
  const ending = page.locator('.ending')
  await expect(ending).toBeVisible()
  return {
    score: await ending.locator('.ending-score .spoken').textContent(),
    record: await ending.locator('.ending-record:not(.spoken)').count() === 1,
    ranking: withoutDates(await ending.locator('.ranking .spoken').allTextContents()),
  }
}

/** 絵で見せている所の、読み上げの文。画面の絵と同じことを伝えている。 */
export const spoken = (page: Page, selector: string) => page.locator(`${selector} .spoken`)

/** 記録のダイアログを開いて、難しさなどで分かれた記録の読み上げの文を読み、閉じる。 */
export async function readRecords(page: Page): Promise<string[]> {
  await page.locator('#records-button').click()
  await expect(page.getByRole('dialog', { name: '記録' })).toBeVisible()
  const texts = await spoken(page, '#records .records').allTextContents()
  await page.locator('#records form button').click()
  await expect(page.locator('#records')).toBeHidden()
  return withoutDates(texts)
}
