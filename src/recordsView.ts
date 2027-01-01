import { icon } from './icons.ts'
import { RECORD_COUNT } from './records.ts'
import type { Records } from './records.ts'
import { showSign } from './signs.ts'

type Options = {
  /** 読み上げの言い方。(score) => `${score}問` など。 */
  speak: (score: number) => string
  /** 画面での見せ方。時間なら clockTime を使う。icon() の絵も混ぜられる。なければ、数をそのまま出す。 */
  format?: (score: number) => string
  /** 今終わった回が最高記録の何番目か（recordPlay の rank）。結果の画面で渡すと、今回の記録に色が付く。 */
  rank?: number
}

/** 最高記録と直近の記録を、左右に並べて出す。記録がない所は「-」にする。 */
export function showRecords(element: HTMLElement, { best, recent }: Records, { speak, format = String, rank }: Options) {
  const slots = Array.from({ length: RECORD_COUNT }, (_, i) => i)
  const row = (now: boolean, mark: string, score: number | undefined) =>
    `<span class="record${now ? ' now' : ''}"><small>${mark}</small>${score === undefined ? '-' : format(score)}</span>`
  const bestRows = slots.map((i) => row(i === rank, String(i + 1), best[i]))
  const recentRows = slots.map((i) => row(rank !== undefined && i === 0, recent[i]?.joker ? icon('joker') : '', recent[i]?.score))
  const bestText = best.map((score, i) => `${i + 1}位 ${speak(score)}`).join('、')
  const recentText = recent.map(({ score, joker }) => `${speak(score)}${joker ? '（ジョーカー）' : ''}`).join('、')
  element.classList.add('records')
  showSign(
    element,
    `<span class="record-list">${icon('crown')}${bestRows.join('')}</span><span class="record-list">${icon('history')}${recentRows.join('')}</span>`,
    `最高記録: ${bestText || 'なし'}。直近の記録: ${recentText || 'なし'}`,
  )
}
