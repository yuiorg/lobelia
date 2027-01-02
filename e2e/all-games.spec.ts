import { readdirSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { PHONE, expect, test } from './support.ts'

/** games/ に置いたゲームは、ここのテストの対象に自動で入る。 */
const games = readdirSync('games')

// 一覧は、引き出しを開けておいた状態で調べる。開け閉めは drawer.spec.ts にある
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('drawer', 'open')))

test('一覧ページから、すべてのゲームを開いて戻れる', async ({ page }) => {
  // ゲームが増えるほどページを開く回数が増えるので、待つ時間も本数に合わせる
  test.setTimeout(games.length * 3000)
  await page.goto('')
  await expect(page.locator('li a')).toHaveCount(games.length)
  for (const game of games) {
    const link = page.locator(`a[href="./games/${game}/index.html"]`)
    const name = (await link.locator('.name').textContent())!
    await link.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page).toHaveTitle(name)
    await page.getByRole('link', { name: 'ゲーム一覧' }).click()
    await expect(page.locator('li a')).toHaveCount(games.length)
  }
})

test('一覧に、ゲームごとのアイコンと更新日が出る', async ({ page }) => {
  await page.goto('')
  const icons = await page.locator('li img').evaluateAll((all) =>
    all.map((img) => ({ src: (img as HTMLImageElement).src, drawn: (img as HTMLImageElement).naturalWidth > 0 })),
  )
  expect(icons.filter(({ drawn }) => drawn)).toHaveLength(games.length)
  expect(new Set(icons.map(({ src }) => src)).size).toBe(games.length)
  const times = await page.locator('li time').allTextContents()
  expect(times).toHaveLength(games.length)
  for (const time of times) expect(time).toMatch(/^20\d\d\/\d{1,2}\/\d{1,2} 更新$/)
})

test('一覧でゲームを押すと反応が見え、戻ってきたときには残らない', async ({ page }) => {
  await page.goto('')
  // 開く途中の様子を調べられるように、ページは移らないようにする
  await page.evaluate(() => addEventListener('click', (event) => event.preventDefault()))
  await page.getByRole('link', { name: 'ソリティア' }).click()
  const link = page.getByRole('link', { name: 'リバーシ' })
  await link.click()
  await expect(link).toHaveClass('chosen')
  await expect(page.locator('li a.chosen')).toHaveCount(1)
  expect(await link.locator('img').evaluate((img) => getComputedStyle(img).animationName)).toBe('hop')

  // ブラウザが、離れる前の画面をそのまま出したとき
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(page.locator('li a.chosen')).toHaveCount(0)
})

test('更新情報と記録との行き来のリンクは、押すと弾み、下線は出ない', async ({ page }) => {
  for (const [path, name] of [['', '更新情報'], ['updates.html', 'ゲーム一覧'], ['', '記録'], ['history.html', 'ゲーム一覧']]) {
    await page.goto(path)
    await page.evaluate(() => addEventListener('click', (event) => event.preventDefault()))
    const link = page.getByRole('link', { name })
    await link.click()
    await expect(link).toHaveClass('chosen')
    await expect(link).toHaveCSS('animation-name', 'hop')
    await expect(link).toHaveCSS('text-decoration-line', 'none')
  }
})

const order = (page: Page) => page.locator('li .name').allTextContents()

test('ハートを押すとお気に入りが上に並び、次に開いたときも残り、外すと戻る', async ({ page }) => {
  await page.goto('')
  const original = await order(page)
  const heart = (name: string) => page.getByRole('button', { name: `${name}をお気に入りにする` })
  const marked = (names: string[]) => [...names, ...original.filter((name) => !names.includes(name))]

  // 付けた順ではなく、もとの順で並ぶ
  await heart('タイピング').click()
  await expect(heart('タイピング')).toHaveAttribute('aria-pressed', 'true')
  await expect(heart('タイピング')).toBeFocused()
  await heart('リバーシ').click()
  expect(await order(page)).toEqual(marked(['リバーシ', 'タイピング']))
  await expect(page).toHaveTitle('あそびのひきだし')

  await page.reload()
  expect(await order(page)).toEqual(marked(['リバーシ', 'タイピング']))
  await heart('リバーシ').click()
  await expect(heart('リバーシ')).toHaveAttribute('aria-pressed', 'false')
  expect(await order(page)).toEqual(marked(['タイピング']))
  await heart('タイピング').click()
  expect(await order(page)).toEqual(original)
  await page.reload()
  expect(await order(page)).toEqual(original)
})

test('お気に入りの保存が読めない値でも、一覧はもとの順で出る', async ({ page }) => {
  await page.goto('')
  const original = await order(page)
  for (const value of ['{', '["no-such-game"]', '5']) {
    await page.evaluate((value) => localStorage.setItem('favorite-games', value), value)
    await page.reload()
    expect(await order(page)).toEqual(original)
  }
})

test('タブのアイコンが、一覧とゲームのページで表示できる', async ({ page }) => {
  for (const path of ['index.html', 'updates.html', 'history.html', ...games.map((game) => `games/${game}/index.html`)]) {
    await page.goto(path)
    const drawn = await page.locator('link[rel=icon], link[rel=apple-touch-icon]').evaluateAll((all) =>
      Promise.all(all.map(async (link) => {
        const img = new Image()
        img.src = (link as HTMLLinkElement).href
        await img.decode()
        return img.naturalWidth > 0
      })),
    )
    expect(drawn, path).toEqual([true, true])
  }
})

test('更新情報を一覧から開いて戻れ、一覧の更新日と同じ日に載っている', async ({ page }) => {
  await page.goto('')
  const inList = await page.locator('li a').evaluateAll((all) =>
    all.map((link) => ({ name: link.querySelector('.name')!.textContent!, day: link.querySelector('time')!.dateTime })),
  )
  await page.getByRole('link', { name: '更新情報' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('更新情報')
  for (const { name, day } of inList) {
    // いちばん新しい更新が、一覧と同じ日にある
    const latest = page.locator('section').filter({ has: page.getByRole('heading', { level: 3, name }) }).first()
    await expect(latest.locator('h2 time'), name).toHaveAttribute('datetime', day)
  }
  await page.getByRole('link', { name: 'ゲーム一覧' }).click()
  await expect(page.locator('li a')).toHaveCount(games.length)
})

test('更新情報は、日ごとにゲームを1枚のカードにまとめ、隠れた分も押すと出る', async ({ page }) => {
  await page.goto('updates.html')
  for (const day of await page.locator('section').all()) {
    const names = await day.getByRole('heading', { level: 3 }).allTextContents()
    expect(names).not.toContain('')
    expect(new Set(names).size).toBe(names.length)
  }
  const more = page.locator('details').first()
  const hidden = more.locator('li')
  await expect(hidden.first()).toBeHidden()
  const count = await hidden.count()
  await more.getByText(`ほか${count}件`).click()
  await expect(hidden.last()).toBeVisible()
})

for (const game of games) {
  test(`${game}: 音のボタンがあれば、選んだ設定が次に開いたときも残る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const button = page.locator('#sound')
    test.skip((await button.count()) === 0, '音のボタンがない')
    await expect(button).toHaveAccessibleName('音 オン')
    await button.click()
    await expect(button).toHaveAccessibleName('音 オフ')
    await page.reload()
    await expect(button).toHaveAccessibleName('音 オフ')
    await button.click()
    await expect(button).toHaveAccessibleName('音 オン')
  })
}

for (const game of games) {
  test(`${game}: 開いただけでは遊んだことにならず、画面を押すと、最近遊んだゲームに載る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    await page.getByRole('heading', { level: 1 }).click()
    const played = () => page.evaluate(() => localStorage.getItem('played-games'))
    expect(await played()).toBeNull()
    await page.locator('main').dispatchEvent('pointerdown')
    expect(Object.keys(JSON.parse((await played())!))).toEqual([game])
    await page.goto('history.html')
    await expect(page.locator('#played a')).toHaveAttribute('href', new RegExp(`/${game}/`))
  })
}

for (const game of games) {
  test(`${game}: 絵だけのボタンにも、読み上げの名前がある`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const nameless = await page.locator('button:has(.icon), a:has(.icon)').evaluateAll((all) =>
      all.filter((element) => !element.getAttribute('aria-label')).map((element) => element.outerHTML),
    )
    expect(nameless).toEqual([])
  })
}

for (const game of games) for (const name of ['遊び方', '記録']) {
  test(`${game}: ${name}はダイアログで出し、閉じるとゲームに戻る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const help = page.getByRole('dialog', { name })
    const button = page.getByRole('button', { name, exact: true })
    await expect(help).toBeHidden()

    await button.click()
    await expect(help).toBeVisible()
    await help.getByRole('button', { name: '閉じる' }).click()
    await expect(help).toBeHidden()

    // 枠の中を押しても閉じず、外を押すと閉じる
    await button.click()
    await help.getByRole('heading', { level: 2 }).click()
    await expect(help).toBeVisible()
    await page.mouse.click(3, 3)
    await expect(help).toBeHidden()

    // キーボードだけでも開いて閉じられ、元のボタンに戻る
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(help).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help).toBeHidden()
    await expect(button).toBeFocused()
  })
}

for (const game of games) {
  test(`${game}: 遊び方に未読の印が付き、開くと消えて、中身が変わると戻る`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    const button = page.locator('#help-button')
    const mark = () => button.evaluate((element) => getComputedStyle(element, '::after').content)
    await expect(button).toHaveAccessibleDescription('未読')
    expect(await mark()).toBe('""')
    await button.click()
    await page.keyboard.press('Escape')
    await expect(button).toHaveAccessibleDescription('遊び方')
    expect(await mark()).toBe('none')
    await page.reload()
    await expect(button).toHaveAccessibleDescription('遊び方')

    // 前に見たのが、今とは違う中身だったとき
    await page.evaluate((key) => localStorage.setItem(key, '前の中身'), `${game}-help-seen`)
    await page.reload()
    await expect(button).toHaveAccessibleDescription('未読')
  })
}

/** 難しさを選ぶゲーム。棒の絵では伝わらなかったので、画面に見える言葉で出す。 */
const LEVEL_WORDS: Record<string, string[]> = {
  minesweeper: ['初級', '中級', '上級'],
  reversi: ['やさしい', 'ふつう', 'つよい'],
  ...Object.fromEntries(['flash-math', 'typing'].map((game) => [game, ['やさしい', 'ふつう', 'むずかしい']])),
}
for (const [game, words] of Object.entries(LEVEL_WORDS)) {
  test(`${game}: 難しさを、選ぶ所でも記録でも言葉で見せる`, async ({ page }) => {
    await page.goto(`games/${game}/index.html`)
    /** 読み上げだけの文を除いた、画面に見える文字。 */
    const seen = (selector: string) =>
      page.locator(selector).evaluateAll((all) =>
        all.map((element) => {
          const copy = element.cloneNode(true) as HTMLElement
          for (const hidden of copy.querySelectorAll('.spoken, small, b')) hidden.remove()
          return copy.textContent!.trim()
        }),
      )
    expect(await seen('label:has([name=level], [name=difficulty])')).toEqual(words)
    await page.locator('#records-button').click()
    expect(await seen('#records h3')).toEqual(words)
  })
}

test.describe('スマホ', () => {
  test.use(PHONE)

  test('お気に入りのハートは、指で押せる大きさで、どのゲームでも札の右の端にあり、名前に重ならない', async ({ page }) => {
    await page.goto('')
    const places = await page.locator('li').evaluateAll((all) =>
      all.map((item) => {
        // 傾ける前の位置で比べる
        item.style.rotate = '0deg'
        const box = (selector: string) => item.querySelector(selector)!.getBoundingClientRect()
        const [button, label, name] = [box('.favorite'), box('.label'), box('.name')]
        return {
          size: Math.min(button.width, button.height),
          fromEdge: Math.abs(button.right - label.right),
          fromTop: button.top - label.top,
          fromBottom: button.bottom - label.bottom,
          gap: button.left - name.right,
        }
      }),
    )
    for (const { size, fromEdge, fromTop, fromBottom, gap } of places) {
      expect(size).toBeGreaterThanOrEqual(44)
      expect(fromEdge).toBeLessThanOrEqual(2)
      expect(Math.abs(fromTop)).toBeLessThanOrEqual(1)
      expect(Math.abs(fromBottom)).toBeLessThanOrEqual(1)
      expect(gap).toBeGreaterThanOrEqual(0)
    }
    await page.getByRole('button', { name: '今日のおみくじをお気に入りにする' }).tap()
    await expect(page.locator('li .name').first()).toHaveText('今日のおみくじ')
  })

  for (const path of ['index.html', 'updates.html', 'history.html']) {
    test(`${path}: 横にはみ出さない`, async ({ page }) => {
      await page.goto(path)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
    })
  }

  // 実際の再読み込みはスマホのChromeの機能で、ここでは起きないので、止める指定がページに効いているかを調べる
  for (const [path, expected] of [['index.html', 'auto'], ['updates.html', 'auto'], ['history.html', 'auto'], ...games.map((game) => [`games/${game}/index.html`, 'none'])]) {
    test(`${path}: 下に引いたときの再読み込みを、${expected === 'none' ? '止める' : '止めない'}`, async ({ page }) => {
      await page.goto(path)
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe(expected)
    })
  }

  for (const game of games) {
    test(`${game}: 横にはみ出さない`, async ({ page }) => {
      await page.goto(`games/${game}/index.html`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.viewport.width)
    })

    for (const name of ['遊び方', '記録']) test(`${game}: ${name}を指で開いて閉じられ、1画面に収まる`, async ({ page }) => {
      await page.goto(`games/${game}/index.html`)
      const help = page.getByRole('dialog', { name })
      await page.getByRole('button', { name, exact: true }).tap()
      await expect(help).toBeVisible()
      expect(await help.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true)
      await help.getByRole('button', { name: '閉じる' }).tap()
      await expect(help).toBeHidden()
    })
  }
})
