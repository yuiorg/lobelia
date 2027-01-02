import type { Page } from '@playwright/test'
import { PHONE, expect, test } from './support.ts'

test('引き出しは、はじめは閉まっていて、押すと開き、ゲームから戻っても開いている', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  const game = page.getByRole('link', { name: 'リバーシ' })
  await expect(front).toHaveAttribute('aria-expanded', 'false')
  await expect(front).toHaveText('ひらく', { useInnerText: true })
  await expect(game).toBeHidden()
  await expect(front).toBeInViewport({ ratio: 1 })

  await front.click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(front).toHaveText('しめる', { useInnerText: true })
  await expect(game).toBeVisible()

  await game.click()
  await page.getByRole('link', { name: 'ゲーム一覧' }).click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(game).toBeVisible()
})

test('閉めると、次に開いたときも閉まっている', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  await front.click()
  await front.click()
  await expect(page.locator('.drawer')).toBeHidden()
  await page.reload()
  await expect(front).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.drawer')).toBeHidden()
  expect(await page.locator('.drawer').evaluate((drawer) => drawer.clientHeight)).toBe(0)
})

test('お気に入りを付けても、引き出しは閉まらない', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  await front.click()
  await page.getByRole('button', { name: 'リバーシをお気に入りにする' }).click()
  await expect(front).toHaveAttribute('aria-expanded', 'true')
})

test('キーボードでも開け閉めでき、閉まっている間は中のゲームを選ばない', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  for (const name of ['記録', '更新情報']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name })).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(front).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(front).toHaveAttribute('aria-expanded', 'true')
  await expect(front).toBeFocused()
  await page.keyboard.press('Space')
  await expect(front).toHaveAttribute('aria-expanded', 'false')
})

test('机の下の物は、引き出しを開けると見えなくなり、閉めると戻る', async ({ page }) => {
  await page.goto('')
  const front = page.getByRole('button', { name: '引き出し' })
  const things = page.locator('.under')
  await expect(things).toBeVisible()
  await front.click()
  await expect(things).toBeHidden()
  await front.click()
  await expect(things).toBeVisible()
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('床に置いてある物は、押すとそれぞれ動いて元に戻り、引き出しは開かない', async ({ page }) => {
    await page.goto('')
    for (const name of ['satchel', 'books', 'ball', 'bag', 'rug']) {
      const thing = page.locator(`.under .${name}`)
      await thing.tap()
      const moving = () => thing.evaluate((element) => element.getAnimations({ subtree: true }).length)
      expect(await moving(), name).toBeGreaterThan(0)
      await expect.poll(moving).toBe(0)
      await expect(thing).not.toHaveClass(/poked/)
    }
    await expect(page.getByRole('button', { name: '引き出し' })).toHaveAttribute('aria-expanded', 'false')
  })

  test('床に置いてある物の上からスワイプしても、引き出しが開く', async ({ page }) => {
    for (const name of ['satchel', 'ball']) {
      await page.goto('')
      await page.evaluate(() => localStorage.removeItem('drawer'))
      await page.reload()
      const box = (await page.locator(`.under .${name}`).boundingBox())!
      await swipe(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 0, 120)
      expect(await state(page), name).toBe('true')
      await expect(page.locator(`.under .${name}`)).not.toHaveClass(/poked/)
    }
  })

  test('指で開け閉めでき、閉めると、閉まった引き出しが見えている', async ({ page }) => {
    await page.goto('')
    const front = page.getByRole('button', { name: '引き出し' })
    await front.tap()
    await expect(page.getByRole('link', { name: 'ブロック崩し' })).toBeVisible()
    await front.tap()
    await expect(page.locator('.drawer')).toBeHidden()
    await expect(front).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
  })

  /** 離したあとの惰性のスクロールが止まるまで待ってから、下の端から gap だけ上へ移る。 */
  async function scrollToEnd(page: Page, gap = 0) {
    await page.evaluate(async (gap) => {
      for (let last = -1; last !== scrollY; await new Promise((done) => setTimeout(done, 150))) last = scrollY
      scrollTo(0, document.documentElement.scrollHeight - innerHeight - gap)
      await new Promise((done) => setTimeout(done, 400))
    }, gap)
  }

  /** 指を置いて動かし、離す。 */
  async function swipe(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
    const lift = await drag(page, from, dx, dy)
    await lift()
  }

  /** 指を置いて動かす。返した関数で離す。 */
  async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await send('touchStart', from.x, from.y)
    for (let i = 1; i <= 8; i++) await send('touchMove', from.x + (dx * i) / 8, from.y + (dy * i) / 8)
    return () => send('touchEnd')
  }

  const knobOf = async (page: Page) => {
    const box = (await page.getByRole('button', { name: '引き出し' }).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const state = (page: Page) => page.getByRole('button', { name: '引き出し' }).getAttribute('aria-expanded')
  const settle = (page: Page) =>
    page.locator('.drawer').evaluate((drawer) => Promise.allSettled(drawer.getAnimations().map(({ finished }) => finished)))

  test('板や床を下へスワイプすると、指について開き、少しだけなら戻る', async ({ page }) => {
    await page.goto('')
    const knob = await knobOf(page)
    await swipe(page, knob, 0, 24)
    expect(await state(page)).toBe('false')
    await settle(page)
    await expect(page.locator('.drawer')).toBeHidden()

    const lift = await drag(page, { x: 180, y: 480 }, 10, 160)
    expect(await page.locator('.drawer').evaluate((drawer) => drawer.clientHeight)).toBe(160)
    await lift()
    expect(await state(page)).toBe('true')
    await settle(page)
    await expect(page.getByRole('link', { name: 'ブロック崩し' })).toBeVisible()
    await page.reload()
    expect(await state(page)).toBe('true')
  })

  test('閉まっているとき、横や上へのスワイプと、天板からのスワイプでは開かない', async ({ page }) => {
    await page.goto('')
    const knob = await knobOf(page)
    await swipe(page, knob, 120, 40)
    await swipe(page, { x: 180, y: 600 }, 0, -200)
    await swipe(page, { x: 180, y: 30 }, 0, 200)
    expect(await state(page)).toBe('false')
  })

  test('開いているとき、一覧のスクロールでは閉まらず、下で取っ手を上へスワイプすると閉まる', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('drawer', 'open'))
    await page.goto('')
    await swipe(page, { x: 180, y: 600 }, 0, -300)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
    expect(await state(page)).toBe('true')

    // 下に着く途中で取っ手に触れても、スクロールのまま
    await scrollToEnd(page, 30)
    await swipe(page, await knobOf(page), 0, -120)
    expect(await state(page)).toBe('true')

    await scrollToEnd(page)
    const knob = await knobOf(page)
    // 取っ手から離れた板の端と、下へのスワイプ（上へ戻るスクロール）では閉まらない
    await swipe(page, { x: 30, y: knob.y }, 0, -120)
    expect(await state(page)).toBe('true')
    await swipe(page, knob, 0, 80)
    await expect.poll(() => page.evaluate(() => scrollY + innerHeight - document.documentElement.scrollHeight)).toBeLessThan(-40)
    expect(await state(page)).toBe('true')

    await scrollToEnd(page)
    await swipe(page, await knobOf(page), 0, -80)
    expect(await state(page)).toBe('false')
    await settle(page)
    await expect(page.locator('.drawer')).toBeHidden()
  })
})
