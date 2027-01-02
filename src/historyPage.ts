import { setUpChosen } from './chosen.ts'
import { shortDate } from './date.ts'
import { newBests, recentPlays } from './history.ts'
import type { LastPlay, NewBest } from './history.ts'
import { loadPlayed } from './played.ts'

/** 「最近」として出す数。 */
const SHOWN = 6
/** 1つのゲームで出す記録の数。面の多いゲームだけで、画面が埋まらないようにする。 */
const SHOWN_BESTS = 3

const element = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!

/** アイコンと名前の付いたリンク。一覧にあるゲームの分を、ビルドのときに gameList.ts が作る。 */
const links = new Map(
  [...document.querySelector<HTMLTemplateElement>('#games')!.content.querySelectorAll('a')].map((link) => [link.dataset.game!, link]),
)
const games = [...links.keys()]

const time = (date: string) => `<time datetime="${date}">${shortDate(date)}</time>`
const bestRow = ({ name, score, date }: NewBest) => `<span class="best">${name && `<small>${name}</small>`}<strong>${score}</strong>${time(date)}</span>`

function fill<T extends LastPlay>(target: HTMLElement, plays: readonly T[], detail: (play: T) => string) {
  if (plays.length === 0) {
    target.innerHTML = '<p>まだありません</p>'
    return
  }
  const list = document.createElement('ul')
  for (const play of plays.slice(0, SHOWN)) {
    const link = links.get(play.game)!.cloneNode(true) as HTMLAnchorElement
    link.insertAdjacentHTML('beforeend', detail(play))
    const item = document.createElement('li')
    item.append(link)
    list.append(item)
  }
  target.replaceChildren(list)
}

function render() {
  const played = loadPlayed()
  fill(element('played'), recentPlays(games, played), ({ date }) => time(date))
  fill(element('bests'), newBests(games, played), ({ bests }) => `<span class="bests">${bests.slice(0, SHOWN_BESTS).map(bestRow).join('')}</span>`)
  setUpChosen([...document.querySelectorAll<HTMLAnchorElement>('main a, .desk a')])
}
render()
// 遊んでから「戻る」で帰ってくると、ブラウザが前の画面をそのまま出すことがあるので、読み直す
addEventListener('pageshow', ({ persisted }) => persisted && render())
