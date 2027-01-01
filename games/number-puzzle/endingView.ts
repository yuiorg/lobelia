import { RECORD_COUNT, scoreOf, undosOf } from '../../src/records.ts'
import type { Records } from '../../src/records.ts'
import { undosPicture } from '../../src/recordsView.ts'
import { sign } from '../../src/signs.ts'

/** 1位から3位までを、いつも3行で並べる。rank の行は、今回の記録として目立たせる。 */
export function rankingRows({ best }: Records, rank: number): string {
  return Array.from({ length: RECORD_COUNT }, (_, i) => {
    const entry = best[i]
    const current = i === rank
    const now = current ? '今回' : ''
    const score = entry === undefined ? '-' : `${scoreOf(entry)}${undosPicture(undosOf(entry))}`
    const picture = `<b class="medal">${i + 1}</b><b class="now">${now}</b><span class="rank-score">${score}</span>`
    const text = entry === undefined ? `${i + 1}位 なし` : `${i + 1}位 ${now} ${scoreOf(entry)}点 戻した回数${undosOf(entry)}`
    return `<li${current ? ' class="current"' : ''} style="--i: ${i}">${sign(picture, text)}</li>`
  }).join('')
}

const CONFETTI_COLORS = ['#d6337f', '#d9691b', '#f5bd3d', '#4f9a2a', '#15857f', '#2f6fc4']
const CONFETTI_COUNT = 36
const CONFETTI_MS = 2600

/** 盤面の上から紙吹雪を降らせる。散らばり方は番号で決まり、乱数は使わない。 */
export function showConfetti(stage: HTMLElement) {
  hideConfetti(stage)
  const confetti = document.createElement('div')
  confetti.className = 'confetti'
  confetti.setAttribute('aria-hidden', 'true')
  confetti.innerHTML = Array.from({ length: CONFETTI_COUNT }, (_, i) => {
    const spread = (kind: number) => Math.abs(Math.sin(i * 12.9898 + kind * 78.233) * 43758.5453) % 1
    const styles = [
      `left: ${Math.round(spread(1) * 100)}%`,
      `background: ${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}`,
      `--delay: ${Math.round(spread(2) * 800)}ms`,
      `--drift: ${Math.round((spread(3) - 0.5) * 120)}px`,
      `--turn: ${Math.round(360 + spread(4) * 720)}deg`,
    ]
    return `<i style="${styles.join('; ')}"></i>`
  }).join('')
  stage.append(confetti)
  setTimeout(() => confetti.remove(), CONFETTI_MS)
}

export function hideConfetti(stage: HTMLElement) {
  stage.querySelector('.confetti')?.remove()
}
