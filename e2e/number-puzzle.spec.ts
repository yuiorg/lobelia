import type { Page } from '@playwright/test'
import { hasReachedGoal, isStuck } from '../games/number-puzzle/board.ts'
import type { Board } from '../games/number-puzzle/board.ts'
import { LOOK_MS } from '../games/number-puzzle/ending.ts'
import { COUNT_MS } from '../src/ending.ts'
import { createGame, play } from '../games/number-puzzle/game.ts'
import type { Game } from '../games/number-puzzle/game.ts'
import { PHONE, centerOf, createFinger, expect, openGame, readRecords, reload, seededRandom, spoken, test, todayOf } from './support.ts'

/** 動きがすべて終わるまでの時間。 */
const MOTION_MS = 300

/** 画面にある数字を、上の行から順に返す。 */
async function tiles(page: Page) {
  const all = await page.locator('#board .tile').evaluateAll((elements) =>
    (elements as HTMLElement[]).map((element) => ({
      value: Number(element.textContent),
      x: Number(element.style.getPropertyValue('--x')),
      y: Number(element.style.getPropertyValue('--y')),
    })),
  )
  return all.toSorted((a, b) => a.y - b.y || a.x - b.x)
}

/** 達成したときや終わったときの演出を、結果の画面がそろうまで進める。 */
const finishEnding = (page: Page) => page.clock.runFor(LOOK_MS + COUNT_MS + 100)

const sum = (board: { value: number }[]) => board.reduce((total, { value }) => total + value, 0)

/** 合わさるまで動かし、合わさった直後（動きの途中）で止める。 */
async function moveUntilMerged(page: Page) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press(['ArrowLeft', 'ArrowDown'][i % 2])
    if ((await page.locator('.merged').count()) > 0) return
    await page.clock.runFor(MOTION_MS)
  }
  throw new Error('数字が合わさらなかった')
}

const KEYS = { left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', up: 'ArrowUp' }
const DIRECTIONS = ['left', 'down', 'right', 'up'] as const

/** たくさんの操作を、1回ずつ待たずに続けて送る。 */
async function pressAll(page: Page, keys: string[]) {
  await page.evaluate((keys) => {
    for (const key of keys) window.dispatchEvent(new KeyboardEvent('keydown', { key }))
  }, keys)
  await page.clock.runFor(MOTION_MS)
}

type Play = { game: Game; board: Board; score: number; keys: string[] }

/**
 * openGame と同じ順の乱数で遊び、done になるまでの操作と得点を返す。
 * 1回動かすごとに、rate の高い盤面を width 個だけ残して、その先を試す。
 */
function simulate(done: (board: Board) => boolean, width: number, rate: (play: Play) => number): Play {
  const start = createGame(4, seededRandom())
  let plays: Play[] = [{ game: start, board: start.board, score: 0, keys: [] }]
  while (plays.length > 0) {
    const next: Play[] = []
    for (const { game, keys } of plays) {
      for (const direction of DIRECTIONS) {
        const played = play(game, direction)
        if (!played) continue
        const { board, score } = played.game
        const result = { game: played.game, board, score, keys: [...keys, KEYS[direction]] }
        if (done(board)) return result
        next.push(result)
      }
    }
    plays = next.toSorted((a, b) => rate(b) - rate(a)).slice(0, width)
  }
  throw new Error('目的の盤面にならなかった')
}

/** 得点が高く、数字の数が少ないほど、高く評価する。長く続けられる。 */
const skillful = (play: Play) => play.score - play.board.tiles.length * 100

/** わざと数字を増やし、早く終わらせる。 */
const clumsy = (play: Play) => play.board.tiles.length * 1000 - play.score

test.beforeEach(({ page }) => openGame(page, 'number-puzzle'))

test('矢印キーで端に寄り、新しい数字が1つ出る。はじめからやり直せる', async ({ page }) => {
  const start = await tiles(page)
  expect(start).toHaveLength(2)
  await page.keyboard.press('ArrowDown')
  await page.clock.runFor(MOTION_MS)
  const next = await tiles(page)
  expect(next.filter(({ y }) => y === 3).length).toBeGreaterThan(0)
  expect([2, 4]).toContain(sum(next) - sum(start))

  await page.locator('#restart').click()
  expect(await tiles(page)).toHaveLength(2)
})

test('同じ数字が合わさると、元の2つは消えて、2倍の数字が残る', async ({ page }) => {
  await moveUntilMerged(page)
  const merged = page.locator('.merged').first()
  const value = Number(await merged.textContent())
  const [x, y] = await merged.evaluate((element) => ['--x', '--y'].map((name) => Number(element.style.getPropertyValue(name))))
  const here = async () => (await tiles(page)).filter((tile) => tile.x === x && tile.y === y).map((tile) => tile.value)
  expect(await here(), '滑っている間は、元の2つもある').toEqual([value / 2, value / 2, value])
  // ふくらむ途中でも、マスの中央からずれない
  const offset = await merged.evaluate((element) => {
    const pop = element.getAnimations()[0]
    pop.pause()
    pop.currentTime = 176
    const centerX = (target: Element) => {
      const { left, width } = target.getBoundingClientRect()
      return left + width / 2
    }
    const cell = [...document.querySelectorAll<HTMLElement>('.cell')].find((cell) =>
      ['--x', '--y'].every((name) => cell.style.getPropertyValue(name) === (element as HTMLElement).style.getPropertyValue(name)),
    )!
    return Math.abs(centerX(element) - centerX(cell))
  })
  expect(offset).toBeLessThan(1)
  await page.clock.runFor(MOTION_MS)
  expect(await here()).toEqual([value])
})

test('合わさると、増えた得点が浮かんで消える', async ({ page }) => {
  // 浮かぶ動きは実際の時間で進むので、消える前に、押した直後の表示をまとめて調べる
  const moves = await page.evaluate(() => {
    const score = () => Number(document.querySelector('#score .spoken')!.textContent!.replace('得点 ', ''))
    return Array.from({ length: 20 }, (_, i) => {
      const before = score()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowDown' : 'ArrowLeft' }))
      const shown = [...document.querySelectorAll('.gain')].map((element) => element.textContent)
      return { gained: score() - before, shown }
    })
  })
  const gains = moves.filter(({ gained }) => gained > 0)
  expect(gains.length).toBeGreaterThan(0)
  for (const { gained, shown } of gains) expect(shown).toEqual([`+${gained}`])
  await expect(page.locator('.gain')).toHaveCount(0)
})

test('2048を作ると達成を知らせ、そのまま続けられる', async ({ page }) => {
  const { keys, score } = simulate(hasReachedGoal, 40, skillful)
  const panel = page.getByRole('dialog', { name: '2048を達成！' })
  await pressAll(page, keys.slice(0, -1))
  await expect(panel).toBeHidden()
  await pressAll(page, keys.slice(-1))
  await expect(page.locator('.biggest')).toHaveText('2048')
  await expect(page.locator('.confetti')).toBeVisible()
  await expect(panel, '作った数字を見せてから知らせる').toBeHidden()
  await finishEnding(page)
  await expect(panel).toContainText(`得点${score}`)
  await expect(spoken(page, '#score')).toHaveText(`得点 ${score}`)

  const reached = await tiles(page)
  await pressAll(page, Object.values(KEYS))
  expect(await tiles(page), '選ぶまでは動かない').toEqual(reached)
  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  await pressAll(page, Object.values(KEYS))
  expect(await tiles(page)).not.toEqual(reached)
  await expect(panel, '知らせるのは1回だけ').toBeHidden()
  await reload(page)
  await expect(panel, '開き直しても、もう知らせない').toBeHidden()
})

test('閉じて開き直しても、同じ盤面と得点の続きから遊べる', async ({ page }) => {
  await pressAll(page, Array.from({ length: 30 }, (_, i) => DIRECTIONS[i % 3]).map((direction) => KEYS[direction]))
  const before = await tiles(page)
  const score = (await spoken(page, '#score').textContent())!
  expect(score).not.toBe('得点 0')
  await reload(page)
  expect(await tiles(page)).toEqual(before)
  await expect(spoken(page, '#score')).toHaveText(score)
  await pressAll(page, Object.values(KEYS))
  expect(await tiles(page)).not.toEqual(before)

  const played = await tiles(page)
  await page.locator('#restart').click()
  const asking = page.getByRole('dialog', { name: 'リトライ？' })
  await expect(asking).toBeVisible()
  await pressAll(page, Object.values(KEYS))
  await asking.getByRole('button', { name: '続ける' }).click()
  await expect(asking).toBeHidden()
  expect(await tiles(page), '続けるを選べば、盤面は変わらない').toEqual(played)

  await page.locator('#restart').click()
  await asking.getByRole('button', { name: 'はじめから' }).click()
  const restarted = await tiles(page)
  await reload(page)
  expect(await tiles(page), 'やり直したあとは、新しい盤面の続きになる').toEqual(restarted)
  await expect(spoken(page, '#score')).toHaveText('得点 0')
})

test('大きさを選べて、大きさごとに続きが残る', async ({ page }) => {
  const cells = page.locator('.cell')
  const goal = page.locator('#goal')
  await pressAll(page, Object.values(KEYS))
  const four = await tiles(page)
  await expect(cells).toHaveCount(16)
  await expect(goal).toContainText('2048')

  await page.getByText('3×3').click()
  await expect(cells).toHaveCount(9)
  await expect(goal).toContainText('256')
  expect(await tiles(page)).toHaveLength(2)
  await pressAll(page, ['ArrowRight', 'ArrowDown'])
  const three = await tiles(page)
  expect(three.some(({ x, y }) => x === 2 && y === 2), '右下の端まで動く').toBe(true)
  await expect(page.locator('[value="3"]'), '矢印キーで大きさは変わらない').toBeChecked()

  await reload(page)
  await expect(page.locator('[value="3"]')).toBeChecked()
  expect(await tiles(page)).toEqual(three)

  await page.getByText('4×4').click()
  expect(await tiles(page)).toEqual(four)
  await page.getByText('5×5').click()
  await expect(cells).toHaveCount(25)
  await page.locator('#restart').click()
  await expect(cells, 'やり直しても大きさは変わらない').toHaveCount(25)
})

test('最高得点が大きさごとに残る', async ({ page }) => {
  const best = spoken(page, '#best')
  const { keys, score } = simulate(isStuck, 4, clumsy)
  await pressAll(page, keys)
  await expect(best).toHaveText(`最高 ${score}`)
  await finishEnding(page)
  await expect(page.getByRole('dialog')).toContainText('新記録！')
  await expect(page.locator('.ending-record')).not.toHaveClass(/spoken/)

  await page.keyboard.press('Enter')
  await expect(spoken(page, '#score')).toHaveText('得点 0')
  await reload(page)
  await expect(best, 'やり直しても、開き直しても残る').toHaveText(`最高 ${score}`)

  await page.getByText('5×5').click()
  await expect(best).toHaveText('最高 0')
  await page.getByText('4×4').click()
  await expect(best).toHaveText(`最高 ${score}`)
})

test('最高得点に届かずに終わったら、最高得点とは知らせない', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('number-puzzle-best-4', '99999'))
  await pressAll(page, simulate(isStuck, 4, clumsy).keys)
  await finishEnding(page)
  await expect(page.getByRole('dialog')).toContainText('もう動かせません')
  await expect(page.locator('.ending-record')).toHaveText('2位')
  // 見ればわかることは、読み上げだけにする
  await expect(page.locator('.ending-record')).toHaveClass(/spoken/)
  await expect(page.locator('#result-title')).toHaveClass('spoken')
  await expect(page.locator('.ranking .current')).toContainText('2位 今回')
  await expect(page.locator('.confetti')).toHaveCount(0)
  expect((await readRecords(page))[1]).toMatch(/^最高記録: 1位 99999点 戻した回数0、2位 (\d+点 戻した回数0)。直近3回: 前回 \1$/)
  await expect(spoken(page, '#best')).toHaveText('最高 99999')
})

test('結果を次の日まで開いたままにしても、終わった日の記録になる', async ({ page }) => {
  await pressAll(page, simulate(isStuck, 4, clumsy).keys)
  await finishEnding(page)
  const ended = await todayOf(page)
  await page.clock.setSystemTime(86_400_000 + 60_000)
  expect(await todayOf(page)).not.toBe(ended)
  await reload(page)
  await expect(page.locator('#result .current .record-date')).toHaveText(ended)
  await page.locator('#again').click()
  await page.locator('#records-button').click()
  await expect(page.locator('#records .record-date')).toHaveText([ended])
})

test('途中でやり直した回も記録する。前からの最高得点は、開き直したあとに超えても残る', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('number-puzzle-best-4', '4'))
  await page.locator('#restart').click()
  await pressAll(page, simulate(isStuck, 4, clumsy).keys.slice(0, 30))
  const score = (await spoken(page, '#score').textContent())!.slice(3)
  expect(Number(score)).toBeGreaterThan(4)
  await reload(page)
  await page.locator('#restart').click()
  await page.locator('#fresh').click()
  const none = '最高記録: なし。直近3回: なし'
  expect(await readRecords(page)).toEqual([none, `最高記録: 1位 ${score}点 戻した回数0、2位 4点 戻した回数0。直近3回: 前回 ${score}点 戻した回数0`, none])
})

test('1手ずつ最初まで戻せて、回数が残る。同じ向きなら、同じ数字が出る', async ({ page }) => {
  const undo = page.locator('#undo')
  const undos = spoken(page, '#undos')
  const score = spoken(page, '#score')
  const best = spoken(page, '#best')
  const look = async () => ({ tiles: await tiles(page), score: await score.textContent() })
  await expect(undo).toBeDisabled()
  const { keys } = simulate(isStuck, 4, clumsy)
  const looks = [await look()]
  for (const key of keys.slice(0, 20)) {
    await pressAll(page, [key])
    looks.push(await look())
  }
  await expect(best).toHaveText(looks[20].score!.replace('得点', '最高'))

  await undo.click()
  await page.clock.runFor(MOTION_MS)
  expect(await look()).toEqual(looks[19])
  await pressAll(page, [keys[19]])
  expect(await look(), '引き直しにならない').toEqual(looks[20])

  await reload(page)
  await expect(undos, '開き直しても、回数は残る').toHaveText('戻した回数 1')
  for (let i = 19; i >= 0; i--) {
    await page.keyboard.press('z')
    expect(await look()).toEqual(looks[i])
  }
  await expect(undos).toHaveText('戻した回数 21')
  await expect(best, 'この回で出した最高得点も戻る').toHaveText('最高 0')
  await expect(undo).toBeDisabled()
  await page.locator('#restart').click()
  await expect(undos).toHaveText('戻した回数 0')
})

test('合わさった数字は、戻すと元の場所へ分かれて滑る', async ({ page }) => {
  const before = async () => page.locator('#board .tile').evaluateAll((all) => all.map((tile) => getComputedStyle(tile).translate).toSorted())
  let places = await before()
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press(['ArrowLeft', 'ArrowDown'][i % 2])
    if ((await page.locator('.merged').count()) > 0) break
    await pressAll(page, [])
    places = await before()
  }
  const moving = await page.evaluate(() => {
    document.querySelector<HTMLElement>('#undo')!.click()
    const motions = [...document.querySelectorAll('#board .tile')].flatMap((tile) => tile.getAnimations())
    for (const motion of motions) motion.finish()
    return motions.length
  })
  expect(moving).toBeGreaterThan(0)
  expect(await before()).toEqual(places)
})

test('終わったあとも戻せて、記録は1回ぶんだけ、戻した回数と一緒に残る', async ({ page }) => {
  const { keys, score } = simulate(isStuck, 4, clumsy)
  const panel = page.locator('#result')
  await pressAll(page, keys)
  const four = async () => (await readRecords(page))[1]
  const recorded = (undos: number) =>
    `最高記録: 1位 ${score}点 戻した回数${undos}。直近3回: 前回 ${score}点 戻した回数${undos}`
  expect(await four()).toBe(recorded(0))
  await finishEnding(page)

  await panel.getByRole('button', { name: '1手戻す' }).click()
  await expect(panel).toBeHidden()
  expect(await four(), '続けられるので、まだ終わった記録にしない').toBe('最高記録: なし。直近3回: なし')
  await pressAll(page, keys.slice(-1))
  await finishEnding(page)
  await expect(panel).toContainText('戻した回数1回')
  expect(await four()).toBe(recorded(1))
  await page.locator('#size').getByText('3×3').click()
  expect(await four(), '別の大きさに移っても見える').toBe(recorded(1))
  await page.locator('#size').getByText('4×4').click()
  await page.locator('#again').click()
  expect(await four()).toBe(recorded(1))
  await reload(page)
  expect(await four()).toBe(recorded(1))
})

test('前からある、より高い最高得点は、戻しても変わらない', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('number-puzzle-best-4', '4'))
  await page.locator('#restart').click()
  const { keys } = simulate(isStuck, 4, clumsy)
  await pressAll(page, keys.slice(0, 30))
  await expect(spoken(page, '#best')).not.toHaveText('最高 4')
  await pressAll(page, Array.from({ length: 30 }, () => 'z'))
  await expect(spoken(page, '#score')).toHaveText('得点 0')
  await expect(spoken(page, '#best')).toHaveText('最高 4')
})

test('保存が禁止されていても遊べる', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
  })
  await reload(page)
  const start = await tiles(page)
  expect(start).toHaveLength(2)
  await pressAll(page, Object.values(KEYS))
  expect(await tiles(page)).not.toEqual(start)
})

test('終わると、盤面を見せてから得点を数え上げ、順位を出す。途中で押すと、結果まで飛ぶ', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('number-puzzle-best-4', '99999')
    localStorage.setItem('number-puzzle-records-4', '{"best":[99999,88888,77777],"recent":[]}')
  })
  const { keys, score, board } = simulate(isStuck, 4, clumsy)
  const biggest = String(Math.max(...board.tiles.map(({ value }) => value)))
  const panel = page.locator('#result')
  const again = page.locator('#again')
  await pressAll(page, keys)
  await expect(panel).toBeHidden()
  await expect(page.locator('.biggest')).toHaveText(biggest)

  await page.clock.runFor(LOOK_MS + COUNT_MS / 3)
  const counted = Number(await page.locator('.ending-score [aria-hidden]').textContent())
  expect(counted).toBeGreaterThan(0)
  expect(counted).toBeLessThan(score)
  await expect(again).toBeHidden()
  await page.clock.runFor(COUNT_MS)
  await expect(page.locator('.ending-score [aria-hidden]')).toHaveText(String(score))
  await expect(page.locator('.ending .tile')).toHaveText(biggest)
  const { x, y } = await centerOf(page, '.biggest')
  const front = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)!.closest('#result') !== null, [x, y])
  expect(front, '目立たせた数字が、結果の画面に重ならない').toBe(true)
  for (const id of ['#undo', '#restart']) await expect(page.locator(id), '同じボタンを2つ出さない').toBeHidden()
  await expect(page.locator('.ending-record')).toHaveText('')
  await expect(page.locator('.ending-record')).toHaveClass(/spoken/)
  await expect(page.locator('.ranking li .spoken')).toHaveText([
    '1位 99999点 戻した回数0',
    '2位 88888点 戻した回数0',
    '3位 77777点 戻した回数0',
  ])

  await page.keyboard.press('z')
  await expect(panel).toBeHidden()
  await expect(page.locator('.biggest')).toHaveCount(0)
  await expect(page.locator('#restart')).toBeVisible()
  await pressAll(page, keys.slice(-1))
  await expect(panel).toBeHidden()
  await page.keyboard.press('Enter')
  await expect(again, '飛ばしただけで、次のゲームは始まらない').toBeFocused()
  await expect(panel).toContainText('戻した回数1回')
  await page.clock.runFor(5000)
  await expect(again, '押すまで結果の画面に留まる').toBeVisible()
})

test('動かせなくなると終わりを知らせ、はじめからやり直せる', async ({ page }) => {
  const { keys, score } = simulate(isStuck, 4, clumsy)
  const panel = page.getByRole('dialog', { name: 'もう動かせません' })
  await pressAll(page, keys)
  await finishEnding(page)
  await expect(spoken(page, '.ending-score')).toHaveText(`${score}点`)
  await expect(page.getByRole('button', { name: '続ける' })).toBeHidden()

  await reload(page)
  await expect(panel, '開き直しても、終わった結果が見える').toContainText(String(score))
  await page.keyboard.press('Enter')
  await expect(panel).toBeHidden()
  await expect(spoken(page, '#score')).toHaveText('得点 0')
  expect(await tiles(page)).toHaveLength(2)
})

test('数字は、元の場所から次の場所まで滑る', async ({ page }) => {
  const tile = page.locator('#board .tile').first()
  const before = (await tile.boundingBox())!
  // 途中の位置を確かめられるように、動き始めたところで止める
  const middle = await tile.evaluate((element) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
    const slide = element.getAnimations().find((animation) => animation instanceof CSSTransition)!
    slide.pause()
    slide.currentTime = 40
    const { top } = element.getBoundingClientRect()
    slide.finish()
    return top
  })
  const after = (await tile.boundingBox())!
  expect(middle).toBeGreaterThan(before.y)
  expect(middle).toBeLessThan(after.y)
})

test('滑っている途中で別の向きへ動かしても、斜めに進まない', async ({ page }) => {
  const lefts = await page.locator('#board .tile').first().evaluate((element) => {
    const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    press('ArrowRight')
    const column = () => element.getBoundingClientRect().left
    press('ArrowDown')
    const first = column()
    for (const animation of element.getAnimations()) animation.finish()
    return [first, column()]
  })
  expect(lefts[0]).toBeCloseTo(lefts[1], 1)
})

test('動いている途中で続けて操作しても、数字が重なって残らない', async ({ page }) => {
  for (let i = 0; i < 40; i++) await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'][i % 4])
  await page.clock.runFor(MOTION_MS)
  const board = await tiles(page)
  expect(new Set(board.map(({ x, y }) => `${x},${y}`)).size).toBe(board.length)
})

test.describe('動きを減らす設定', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('滑らずに、すぐ結果が出る', async ({ page }) => {
    await page.keyboard.press('ArrowDown')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  })
})

test.describe('スマホ', () => {
  test.use(PHONE)

  test('1回のスワイプで1回だけ動く', async ({ page }) => {
    const finger = await createFinger(page)
    const start = await tiles(page)
    await finger.swipe(await centerOf(page, '#board'), 0, 150)
    await page.clock.runFor(MOTION_MS)
    const next = await tiles(page)
    expect(next.filter(({ y }) => y === 3).length).toBeGreaterThan(0)
    expect([2, 4]).toContain(sum(next) - sum(start))
  })

  test('スワイプの直後でも、指で大きさを選べる', async ({ page }) => {
    const finger = await createFinger(page)
    await finger.swipe(await centerOf(page, '#board'), 0, 150)
    await finger.down(await centerOf(page, 'label:has([value="5"])'))
    await finger.up()
    await expect(page.locator('.cell')).toHaveCount(25)
    await expect(page.locator('[value="5"]')).toBeChecked()
  })

  test('スワイプの直後でも、指で1手ずつ戻せる', async ({ page }) => {
    const start = await tiles(page)
    const finger = await createFinger(page)
    await finger.swipe(await centerOf(page, '#board'), 0, 150)
    await finger.swipe(await centerOf(page, '#board'), 150, 0)
    for (const count of [1, 2]) {
      await finger.down(await centerOf(page, '#undo'))
      await finger.up()
      await expect(spoken(page, '#undos')).toHaveText(`戻した回数 ${count}`)
    }
    expect(await tiles(page)).toEqual(start)
  })

  test('終わったあと、指でやり直せる', async ({ page }) => {
    const { keys } = simulate(isStuck, 4, clumsy)
    await pressAll(page, keys)
    const finger = await createFinger(page)
    const final = page.locator('#result')
    await finger.swipe(await centerOf(page, '#board'), 0, 150)
    await expect(final, '続けてスワイプしても、演出は飛ばない').toBeHidden()
    await finger.down(await centerOf(page, '#restart'))
    await finger.up()
    await expect(page.locator('#again'), '演出の途中で押しても、結果まで飛ぶだけ').toBeVisible()
    await expect(final).toBeVisible()
    await finger.down(await centerOf(page, '.ending-score'))
    await finger.up()
    await expect(final, '結果の画面は、ボタンを押すまで閉じない').toBeVisible()
    await finger.down(await centerOf(page, '#again'))
    await finger.up()
    await expect(page.locator('#result')).toBeHidden()
    expect(await tiles(page)).toHaveLength(2)
  })
})
