import { existsSync } from 'node:fs'
import type { Plugin } from 'vite'
import { helpVersions } from './src/helpVersions.ts'
import { icon } from './src/icons.ts'
import { dayOf, readNames, readUpdates } from './updates.ts'
import type { Update } from './updates.ts'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function iconTag(game: string, size: number): string {
  if (!existsSync(new URL(`./games/${game}/icon.svg`, import.meta.url))) throw new Error(`games/${game}/icon.svg がありません`)
  return `<img src="./games/${game}/icon.svg" alt="" width="${size}" height="${size}" />`
}

/** 引き出しの底に転がっている物。飾りなので、読み上げない。 */
const clutter = () =>
  `<div class="clutter" aria-hidden="true">${CLUTTER.map((name) => `<img class="${name}" src="./src/site/${name}.svg" alt="" />`).join('')}</div>`
const CLUTTER = ['pencil', 'marble', 'acorn', 'clip', 'eraser', 'star', 'crayon', 'button']

/** タブのアイコン。ゲームのページには、そのゲームのアイコンを付ける。 */
function favicon(game: string | undefined): string {
  return `<link rel="icon" type="image/svg+xml" href="${game ? `/games/${game}/icon.svg` : '/src/site/favicon.svg'}" />
    <link rel="apple-touch-icon" href="/src/site/apple-touch-icon.png" />`
}

/** 遊び方のダイアログに、中身の目印を付ける。未読の印を出すかを src/help.ts が決めるのに使う。 */
function markHelp(html: string, game: string): string {
  const help = /(<dialog id="help")(.*?)(?=<form|<\/dialog>)/s
  if (!help.test(html)) throw new Error(`games/${game}/index.html に、遊び方の <dialog id="help"> がありません`)
  return html.replace(help, (_, open, items) => `${open} data-game="${game}" data-versions="${helpVersions(items).join(' ')}"${items}`)
}

/** 「デッキ構築カードゲーム」のような長い名前を、カタカナの言葉の前で折り返せるようにする。 */
const breakable = (name: string) => name.replace(/(?<=[\p{Script=Han}\p{Script=Hiragana}])(?=\p{Script=Katakana})/gu, '<wbr />')

/** 一覧の、ゲームの名前だけのリンクに、アイコンと更新日と、お気に入りのボタンを付ける。 */
function addToList(html: string, updates: readonly Update[]): string {
  let order = 0
  return html.replace(/(<a href="\.\/games\/([^/"]+)\/index\.html">)([^<]+)(<\/a>)/g, (_, open, game, name, close) => {
    const latest = updates.find(({ games }) => games.includes(game))
    if (!latest) throw new Error(`updates.json に ${game} の更新がありません`)
    return `${open}${iconTag(game, 84)}<span class="label"><span class="name">${breakable(name)}</span><time datetime="${latest.at.split('T')[0]}">${dayOf(latest.at)} 更新</time></span>${close}
            <button type="button" class="favorite" data-game="${game}" data-order="${order++}" aria-pressed="false" aria-label="${name}をお気に入りにする">${icon('heart')}</button>`
  })
}

/** 記録のページで使う、アイコンと名前の付いたリンク。どれを出すかは、端末の記録を読んで src/historyPage.ts が決める。 */
const gameLinks = () =>
  `<template id="games">${Object.entries(readNames())
    .map(([game, name]) => `<a href="./games/${game}/index.html" data-game="${game}">${iconTag(game, 56)}<span class="name">${breakable(name)}</span></a>`)
    .join('')}</template>`

/** 多いときは3件だけ出しておき、残りは「ほか○件」を押すと出す。1件だけは隠さない。 */
const shownCount = (all: number) => (all > 4 ? 3 : all)

/** 更新情報を日ごとに分け、同じゲームの更新を1枚のカードにまとめる。 */
function updatesHtml(updates: readonly Update[]): string {
  const names = readNames()
  const list = (items: readonly Update[]) => `<ul>${items.map(({ text }) => `<li>${escape(text)}</li>`).join('')}</ul>`
  const card = (items: readonly Update[]) => {
    const { games } = items[0]
    const rest = items.slice(shownCount(items.length))
    return `<article>
      <div class="icons">${games.length === 0 ? icon('grid') : games.map((game) => iconTag(game, games.length === 1 ? 56 : 40)).join('')}</div>
      <h3>${games.length === 0 ? '全体' : games.map((game) => names[game]).join('、')}</h3>
      ${list(items.slice(0, shownCount(items.length)))}
      ${rest.length === 0 ? '' : `<details><summary>ほか${rest.length}件</summary>${list(rest)}</details>`}
    </article>`
  }
  const day = (date: string, items: readonly Update[]) => {
    const [year, month, dayOfMonth] = date.split('-').map(Number)
    const cards = [...Map.groupBy(items, ({ games }) => games.join()).values()].map(card).join('')
    return `<section>
      <h2><time datetime="${date}"><small>${year}年</small> ${month}月${dayOfMonth}日</time></h2>
      <div class="cards">${cards}</div>
    </section>`
  }
  return [...Map.groupBy(updates, ({ at }) => at.slice(0, 10))].map(([date, items]) => day(date, items)).join('')
}

/** 一覧、更新情報、記録のページの、ゲームごとの中身を作る。 */
export function gameList(): Plugin {
  return {
    name: 'game-list',
    transformIndexHtml: {
      // アイコンも、ほかの画像と同じようにビルドの対象にする
      order: 'pre',
      handler(source, { path }) {
        const game = /^\/games\/([^/]+)\//.exec(path)?.[1]
        const html = source.replace('<link rel="icon" href="data:," />', () => favicon(game))
        if (game) return markHelp(html, game)
        const updates = readUpdates().filter(({ hidden }) => !hidden)
        if (path === '/index.html') return addToList(html, updates).replace('<!-- clutter -->', clutter)
        if (path === '/history.html') {
          return html.replace('<!-- games -->', gameLinks).replace('data-icon="home">', `data-icon="home">${icon('home')}`)
        }
        if (path === '/updates.html') {
          return html.replace('<!-- updates -->', () => updatesHtml(updates)).replace('data-icon="home">', `data-icon="home">${icon('home')}`)
        }
        return html
      },
    },
  }
}
