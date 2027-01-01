import { existsSync } from 'node:fs'
import type { Plugin } from 'vite'
import { icon } from './src/icons.ts'
import { readNames, readUpdates, splitTime } from './updates.ts'
import type { Update } from './updates.ts'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const timeTag = (at: string, text: string) => `<time datetime="${at}+09:00">${text}</time>`

function iconTag(game: string, size: number): string {
  if (!existsSync(new URL(`./games/${game}/icon.svg`, import.meta.url))) throw new Error(`games/${game}/icon.svg がありません`)
  return `<img src="./games/${game}/icon.svg" alt="" width="${size}" height="${size}" />`
}

/** 引き出しの底に転がっている物。飾りなので、読み上げない。 */
const clutter = () =>
  `<div class="clutter" aria-hidden="true">${CLUTTER.map((name) => `<img class="${name}" src="./src/site/${name}.svg" alt="" />`).join('')}</div>`
const CLUTTER = ['pencil', 'marble', 'acorn', 'clip', 'eraser', 'star', 'crayon', 'button']

/** タブのアイコン。ゲームのページには、そのゲームのアイコンを付ける。 */
function favicon(path: string): string {
  const game = /^\/games\/([^/]+)\//.exec(path)?.[1]
  return `<link rel="icon" type="image/svg+xml" href="${game ? `/games/${game}/icon.svg` : '/src/site/favicon.svg'}" />
    <link rel="apple-touch-icon" href="/src/site/apple-touch-icon.png" />`
}

/** 「デッキ構築カードゲーム」のような長い名前を、カタカナの言葉の前で折り返せるようにする。 */
const breakable = (name: string) => name.replace(/(?<=[\p{Script=Han}\p{Script=Hiragana}])(?=\p{Script=Katakana})/gu, '<wbr />')

/** 一覧の、ゲームの名前だけのリンクに、アイコンと更新の日時を付ける。 */
function addToList(html: string, updates: readonly Update[]): string {
  return html.replace(/(<a href="\.\/games\/([^/"]+)\/index\.html">)([^<]+)(<\/a>)/g, (_, open, game, name, close) => {
    const latest = updates.find(({ games }) => games.includes(game))
    if (!latest) throw new Error(`updates.json に ${game} の更新がありません`)
    const { day, time } = splitTime(latest.at)
    return `${open}${iconTag(game, 84)}<span class="label"><span class="name">${breakable(name)}</span>${timeTag(latest.at, `${day} ${time} 更新`)}</span>${close}`
  })
}

/** 更新情報を、日ごとに分けて並べる。 */
function updatesHtml(updates: readonly Update[]): string {
  const names = readNames()
  const item = ({ at, games, text }: Update) => `<li>
    <span class="icons">${games.length === 0 ? icon('grid') : games.map((game) => iconTag(game, 36)).join('')}</span>
    <span class="name">${games.length === 0 ? '全体' : games.map((game) => names[game]).join('、')}</span>
    ${timeTag(at, splitTime(at).time)}
    <p>${escape(text)}</p>
  </li>`
  return [...Map.groupBy(updates, ({ at }) => splitTime(at).day)]
    .map(([day, items]) => `<section><h2>${day}</h2><ul>${items.map(item).join('')}</ul></section>`)
    .join('')
}

/** 一覧と更新情報のページを、updates.json から作る。 */
export function gameList(): Plugin {
  return {
    name: 'game-list',
    transformIndexHtml: {
      // アイコンも、ほかの画像と同じようにビルドの対象にする
      order: 'pre',
      handler(source, { path }) {
        const html = source.replace('<link rel="icon" href="data:," />', () => favicon(path))
        const updates = readUpdates().filter(({ hidden }) => !hidden)
        if (path === '/index.html') return addToList(html, updates).replace('<!-- clutter -->', clutter)
        if (path === '/updates.html') {
          return html.replace('<!-- updates -->', () => updatesHtml(updates)).replace('data-icon="home">', `data-icon="home">${icon('home')}`)
        }
        return html
      },
    },
  }
}
