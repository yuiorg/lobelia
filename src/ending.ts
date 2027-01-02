import './ending.css'
import { hideConfetti, showConfetti } from './confetti.ts'
import { icon } from './icons.ts'
import { RECORD_COUNT, scoreOf, undosOf } from './records.ts'
import type { Records } from './records.ts'
import { datePicture, dateSpoken, undosPicture } from './recordsView.ts'
import { sign } from './signs.ts'
import { playNotes } from './sound.ts'
import type { Note } from './sound.ts'

/** 得点を数え上げる時間（ミリ秒）。 */
export const COUNT_MS = 900
const TICK_MS = 30
/** 指がこの距離（px）より動いたら、押したのではなく、スワイプとみなす。 */
const TAP_DISTANCE = 10

/** 結果の画面で、3位までに入ったときと、1位になったとき。 */
export const ENDING_NOTES: Record<'ranked' | 'record', readonly Note[]> = {
  ranked: [
    { frequency: 659, seconds: 0.12 },
    { frequency: 880, at: 0.12, seconds: 0.35 },
  ],
  record: [
    { frequency: 659, seconds: 0.1 },
    { frequency: 659, at: 0.12, seconds: 0.1 },
    { frequency: 784, at: 0.24, seconds: 0.14 },
    { frequency: 1047, at: 0.4, seconds: 0.6 },
  ],
}

/** 数え始めて elapsed ミリ秒後に見せる得点。だんだんゆっくりになる。 */
export function countedScore(score: number, elapsed: number): number {
  const rest = 1 - Math.min(elapsed / COUNT_MS, 1)
  return Math.round(score * (1 - rest ** 3))
}

type ScoreView = {
  /** 読み上げの言い方。 */
  speak: (score: number) => string
  /** 画面での見せ方。なければ、数をそのまま出す。 */
  format?: (score: number) => string
  /** 戻した回数も見せるか。 */
  undos?: boolean
}

/** 1位から3位までを、いつも3行で並べる。rank の行は、今回の記録として目立たせる。ol.ranking に入れる。 */
export function rankingRows({ best }: Records, rank: number, { speak, format = String, undos = false }: ScoreView): string {
  return Array.from({ length: RECORD_COUNT }, (_, i) => {
    const entry = best[i]
    const current = i === rank
    const now = current ? '今回' : ''
    const score = entry === undefined ? '-' : format(scoreOf(entry)) + (undos ? undosPicture(undosOf(entry)) : '')
    const picture = `<b class="medal">${i + 1}</b><b class="now">${now}</b>${entry === undefined ? '' : datePicture(entry)}<span class="rank-score">${score}</span>`
    const spoken = entry === undefined ? 'なし' : `${now} ${speak(scoreOf(entry))}${undos ? ` 戻した回数${undosOf(entry)}` : ''}${dateSpoken(entry)}`.trim()
    return `<li${current ? ' class="current"' : ''} style="--i: ${i}">${sign(picture, `${i + 1}位 ${spoken}`)}</li>`
  }).join('')
}

export type Outcome = ScoreView & {
  /** 大きく出す数と、その見出し。 */
  label: string
  score: number
  /** ほかの成績。見出しと値を1組ずつ並べる。 */
  details?: readonly (readonly [label: string, value: string])[]
  /** 記録を難しさや面で分けているゲームの、今回の分け方。「最高記録」の横に添える。 */
  group?: string
  records: Records
  /** 今回が最高記録の何番目か。0 が1位で、入らなければ -1。 */
  rank: number
  /** 「新記録！」と祝うか。なければ、1位のときに祝う。 */
  isRecord?: boolean
  /** 勝ったときやクリアしたときのように、終わった瞬間から紙吹雪で祝うか。 */
  celebrate?: boolean
}

type Options = {
  /** 音を鳴らすか。途中で切り替えられるように、鳴らすたびに確かめる。 */
  sound: () => boolean
  /** 余韻を見せる場所。data-ending が look の間、ゲームごとの動きを付ける。なければ panel の親。 */
  stage?: HTMLElement
  /** 続けて打ったり押したりするゲームで、その勢いで結果まで飛ばさないように、終わってから押しても何もしない時間（ミリ秒）。 */
  deafMs?: number
}

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** 音の設定や遊び方は、演出の途中でも使える。 */
const isOutside = ({ target }: Event) => target instanceof Element && target.closest('header, dialog') !== null

/** 押したら skip を呼ぶ。その操作が、ゲームや結果の画面のボタンに届かないようにする。返した関数でやめる。 */
function skipOnPress(skip: () => void): () => void {
  let press: { id: number; x: number; y: number } | null = null
  const listening = new AbortController()
  const options = { capture: true, signal: listening.signal }

  window.addEventListener('pointerdown', (event) => {
    press = null
    if (!event.isPrimary || isOutside(event)) return
    press = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.stopPropagation()
  }, options)
  window.addEventListener('pointerup', (event) => {
    // 終わる前から触れていた指を離したときは、ゲームに任せる
    if (press?.id !== event.pointerId) return
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    press = null
    event.stopPropagation()
    swallowClick()
    if (moved <= TAP_DISTANCE) skip()
  }, options)
  window.addEventListener('keydown', (event) => {
    if (!['Enter', ' ', 'Escape'].includes(event.key) || isOutside(event)) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) skip()
  }, options)
  return () => listening.abort()
}

/** 離した直後に届く click を捨てる。次に押したときの click は通す。 */
function swallowClick() {
  const listening = new AbortController()
  const options = { capture: true, signal: listening.signal }
  window.addEventListener('pointerdown', () => listening.abort(), options)
  window.addEventListener('click', (event) => {
    listening.abort()
    if (event.detail === 0) return
    event.preventDefault()
    event.stopPropagation()
  }, options)
}

/** 結果の画面の中身。どのゲームでも、得点、新記録、ほかの成績、順位の順に並べる。 */
export function outcomeHtml({ label, score, details = [], group, records, rank, isRecord = rank === 0, ...view }: Outcome): string {
  const rankText = isRecord ? '新記録！' : rank >= 0 ? `${rank + 1}位` : ''
  return `
    <p class="ending-score"><small>${label}</small>${sign(`<b>${(view.format ?? String)(score)}</b>`, view.speak(score))}</p>
    <p class="ending-record${isRecord ? '' : ' spoken'}">${rankText}</p>
    <dl class="ending-details"${details.length === 0 ? ' hidden' : ''}>${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="ending-best">
      <h3>${icon('crown')}最高記録${group ? `<small>${group}</small>` : ''}</h3>
      <ol class="ranking">${rankingRows(records, rank, view)}</ol>
    </div>`
}

/**
 * 終わった瞬間の余韻から、結果の画面までを受け持つ。
 * panel は、中に .ending-result と、ボタンを入れた .actions を置いた .ending の要素。最初のボタンに焦点を移す。
 * 途中で押すと結果まで飛び、ボタンを押すまで結果に留まる。
 */
export function setUpEnding(panel: HTMLElement, { sound, stage = panel.parentElement!, deafMs = 0 }: Options) {
  const result = panel.querySelector<HTMLElement>('.ending-result')!
  let timer = 0
  let stopListening = () => {}

  // 押したままのキーで、次のゲームまで進まないようにする
  panel.addEventListener('keydown', (event) => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
  })

  // 結果の余白を押しても、焦点をボタンに残して、キーボードで次へ進めるようにする
  panel.addEventListener('mousedown', (event) => {
    if (!(event.target as Element).closest('button')) event.preventDefault()
  })

  function setPart(part: 'look' | 'count' | 'done') {
    stage.dataset.ending = part
    panel.dataset.ending = part
    panel.hidden = part === 'look'
  }

  const fill = (outcome: Outcome) => (result.innerHTML = outcomeHtml(outcome))

  function count(outcome: Outcome) {
    fill(outcome)
    setPart('count')
    const number = result.querySelector('.ending-score b')!
    const startedAt = performance.now()
    const tick = () => {
      const elapsed = performance.now() - startedAt
      if (elapsed >= COUNT_MS) return finish(outcome)
      number.innerHTML = (outcome.format ?? String)(countedScore(outcome.score, elapsed))
      timer = window.setTimeout(tick, TICK_MS)
    }
    tick()
  }

  /** 結果を全部見せて、次の操作を待つ。 */
  function finish(outcome: Outcome, quietly = false) {
    clearTimeout(timer)
    stopListening()
    fill(outcome)
    setPart('done')
    panel.querySelector<HTMLElement>('.actions button:not([hidden])')?.focus({ preventScroll: true })
    const { rank, isRecord = rank === 0 } = outcome
    if (quietly) return
    // 小さいスマホで下にはみ出していたら、ボタンまで見せる
    panel.querySelector('.actions')?.scrollIntoView({ block: 'nearest' })
    if (isRecord && !isStill()) showConfetti(stage)
    if (sound() && rank >= 0) playNotes(isRecord ? ENDING_NOTES.record : ENDING_NOTES.ranked)
  }

  function close() {
    clearTimeout(timer)
    stopListening()
    hideConfetti(stage)
    panel.hidden = true
    delete stage.dataset.ending
  }

  return {
    /** lookMs の間は盤面だけを見せてから、得点を数え上げ、結果を出す。 */
    start(lookMs: number, outcome: Outcome) {
      close()
      setPart('look')
      const startedAt = performance.now()
      stopListening = skipOnPress(() => performance.now() - startedAt >= deafMs && finish(outcome))
      if (outcome.celebrate && !isStill()) showConfetti(stage)
      const next = () => (isStill() || outcome.score === 0 ? finish(outcome) : count(outcome))
      if (lookMs > 0) timer = window.setTimeout(next, lookMs)
      else next()
    },
    /** 終わったあとに開き直したときなど、演出なしで結果だけを出す。 */
    show(outcome: Outcome) {
      close()
      finish(outcome, true)
    },
    /** 次のゲームを始めるときに片付ける。 */
    close,
  }
}
