import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { readNames, readUpdates } from '../updates.ts'
import type { Update } from '../updates.ts'

const updates = readUpdates()
const games = readdirSync('games')

test('更新情報は、新しい順に、決まった形で書いてある', () => {
  for (const { at, text } of updates) {
    expect(at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    expect(Date.parse(`${at}+09:00`), `${at} が先の日時になっている`).toBeLessThan(Date.now() + 60 * 60 * 1000)
    expect(text).not.toBe('')
  }
  const times = updates.map(({ at }) => at)
  expect(times).toEqual(times.toSorted().reverse())
})

test('一覧にあるゲームと、更新情報のゲームが合っている', () => {
  expect(Object.keys(readNames()).toSorted()).toEqual(games.toSorted())
  const shown = updates.filter(({ hidden }) => !hidden).flatMap((update) => update.games)
  expect([...new Set(shown)].toSorted()).toEqual(games.toSorted())
})

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

/** 比べる前の版。作業中のブランチでは main から分かれた所、main では1つ前。 */
function previous(): string | undefined {
  try {
    const base = git('merge-base', 'HEAD', 'origin/main')
    return base === git('rev-parse', 'HEAD') && git('status', '--porcelain') === '' ? git('rev-parse', 'HEAD^') : base
  } catch {
    return undefined
  }
}

test('変えたゲームには、更新情報も足してある', ({ skip }) => {
  const base = previous()
  if (!base && process.env.CI) throw new Error('前の版がありません。checkout の fetch-depth を 0 にしてください')
  if (!base || git('ls-tree', base, 'updates.json') === '') skip('比べる前の版がない')
  const before = new Set((JSON.parse(git('show', `${base}:updates.json`)) as Update[]).map((update) => JSON.stringify(update)))
  const added = updates.filter((update) => !before.has(JSON.stringify(update)))
  const changed = git('diff', '--name-only', base!, '--', 'games')
    .split('\n')
    .filter((file) => file !== '' && !file.endsWith('.test.ts') && !file.endsWith('/icon.svg'))
    .map((file) => file.split('/')[1])
  const missing = [...new Set(changed)].filter((game) => games.includes(game) && !added.some((update) => update.games.length === 0 || update.games.includes(game)))
  expect(missing, 'updates.json に1行足す。書き方は README の「一覧のアイコンと更新情報」').toEqual([])
})
