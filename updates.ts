import { readFileSync } from 'node:fs'

export type Update = {
  /** 日本時間。「2027-01-01T14:12」の形。 */
  at: string
  /** 変わったゲームのフォルダの名前。空なら、全部のゲームに共通の変更。 */
  games: string[]
  text: string
  /** 遊ぶ人から見て何も変わらないので、出さない。 */
  hidden?: boolean
}

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')

/** 新しい順。 */
export const readUpdates = (): Update[] => JSON.parse(read('./updates.json'))

/** 一覧に書いてある、ゲームの名前。 */
export const readNames = (): Record<string, string> =>
  Object.fromEntries([...read('./index.html').matchAll(/<a href="\.\/games\/([^/"]+)\/index\.html">([^<]+)</g)].map(([, game, name]) => [game, name]))

/** 画面に出す、「2027/1/1」の形。時刻は並べる順番だけに使い、出さない。 */
export const dayOf = (at: string): string => at.split('T')[0].split('-').map(Number).join('/')
