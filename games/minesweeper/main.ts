import { playNotes, unlockSound } from '../../src/sound.ts'
import { isFaster, parseBest } from './best.ts'
import { setUpEnding } from '../../src/ending.ts'
import { recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import {
  LEVELS,
  type Board,
  type BoardSize,
  type Level,
  createBoard,
  isCleared,
  isExploded,
  openAround,
  openCell,
  remainingMines,
  toggleFlag,
} from './board.ts'
import { SOUNDS, eventBetween } from './events.ts'
import { placeSolvableMines } from './solver.ts'
import { clockTime, formatTime } from '../../src/time.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const main = document.querySelector<HTMLElement>('main')!
const levels = document.querySelector<HTMLFieldSetElement>('#levels')!
const boardElement = document.querySelector<HTMLDivElement>('#board')!
const message = document.querySelector<HTMLParagraphElement>('#message')!
const time = document.querySelector<HTMLParagraphElement>('#time')!
const restart = document.querySelector<HTMLButtonElement>('#restart')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!

const SOUND_KEY = 'minesweeper-sound'
/** 保存が禁止されているブラウザでは、読み書きが失敗する。そのときは毎回オンから始める。 */
function loadSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

let soundOn = loadSoundOn()

showSound(soundButton, soundOn)

soundButton.addEventListener('click', () => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  try {
    localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off')
  } catch {
    // 保存できなくても、開いている間は切り替わる
  }
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

const ending = setUpEnding(document.querySelector<HTMLElement>('#panel')!, { sound: () => soundOn })
/** クリアした盤面を見せてから、結果を出すまでの時間（ミリ秒）。 */
const LOOK_MS = 1800

/** 動きを減らす設定の人には、演出を出さない。 */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

let level: Level = 'beginner'
let size: BoardSize = LEVELS[level]
let board = createBoard(size)
let buttons: HTMLButtonElement[] = []
/** 最初の1手を開いた時刻。まだなら null で、地雷も置いていない。 */
let startedAt: number | null = null
/** 終わるまでにかかったミリ秒。遊んでいる間は null */
let finalTime: number | null = null
/** 今の難しさの、今までの最短時間（ミリ秒）。まだクリアしていなければ null */
let best: number | null = null

const bestKey = (of: Level) => `minesweeper-best-${of}`

/** 読み書きが禁止されているブラウザでも、開いている間は覚えておく。 */
const bestInMemory: Partial<Record<Level, number>> = {}

function loadBest(of: Level): number | null {
  try {
    return parseBest(localStorage.getItem(bestKey(of))) ?? bestInMemory[of] ?? null
  } catch {
    return bestInMemory[of] ?? null
  }
}

function recordTime(milliseconds: number) {
  // 別のタブで縮めた記録を上書きしないように、読み直してから比べる
  best = loadBest(level)
  const played = recordPlay(recordBook(level), milliseconds)
  if (!isFaster(milliseconds, best)) return played
  best = milliseconds
  bestInMemory[level] = milliseconds
  try {
    localStorage.setItem(bestKey(level), String(milliseconds))
  } catch {
    // 保存できなくても、開いている間は表示する
  }
  return played
}

const LEVEL_NAMES: [Level, string][] = [['beginner', '初級'], ['intermediate', '中級'], ['expert', '上級']]

const timeView = { speak: (time: number) => formatTime(time, 1), format: (time: number) => clockTime(time, 1) }

/** 前からある最短時間には、ミリ秒より細かい端数がある */
function recordBook(of: Level): RecordBook {
  const best = loadBest(of)
  return { key: `minesweeper-records-${of}`, lowerIsBetter: true, oldBest: best === null ? null : Math.max(1, Math.round(best)) }
}

/** 今の難しさで、新しい盤面を始める。 */
function start() {
  board = createBoard(size)
  startedAt = null
  finalTime = null
  best = loadBest(level)
  ending.close()
  // 前の盤面の演出が残っていれば止める
  for (const animation of boardElement.getAnimations({ subtree: true })) animation.cancel()
  render()
}

/** 難しさを変え、マスのボタンを並べ直して始める。 */
function changeLevel(next: Level) {
  level = next
  size = LEVELS[level]
  buttons = Array.from({ length: size.columns * size.rows }, (_, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.addEventListener('click', (event) => {
      // 長押しの後に指を離すと届くクリックでは開かない。キー操作のクリックは detail が 0
      if (longPressed && event.detail > 0) return
      open(index)
    })
    button.addEventListener('focus', () => setTabStop(index))
    return button
  })
  main.style.setProperty('--columns', String(size.columns))
  main.style.setProperty('--rows', String(size.rows))
  boardElement.replaceChildren(...buttons)
  setTabStop(0)
  start()
}

/** Tabキーでは盤面に1回だけ止まり、中は矢印キーで動く。 */
function setTabStop(index: number) {
  buttons.forEach((button, i) => (button.tabIndex = i === index ? 0 : -1))
}

function open(index: number) {
  if (finalTime !== null || board.cells[index].flagged) return
  const before = board
  if (startedAt === null) {
    board = placeSolvableMines(board, index)
    startedAt = performance.now()
  }
  board = board.cells[index].open ? openAround(board, index) : openCell(board, index)
  if (isExploded(board) || isCleared(board)) finalTime = Math.max(1, Math.round(performance.now() - startedAt))
  const played = finalTime !== null && isCleared(board) ? recordTime(finalTime) : null
  render()
  respond(before, index)
  if (!played) return
  ending.start(LOOK_MS, {
    label: 'かかった時間',
    score: finalTime!,
    heading: `最短時間 ${LEVEL_NAMES.find(([of]) => of === level)![1]}`,
    ...played,
    ...timeView,
    celebrate: true,
  })
  celebrate(index)
}

function flag(index: number) {
  if (finalTime !== null) return
  const before = board
  board = toggleFlag(board, index)
  render()
  respond(before, index)
}

/** 1手で変わったマスに、音と演出を付ける。演出は、操作した index から外へ順に広げる。 */
function respond(before: Board, index: number) {
  const event = eventBetween(before, board)
  if (!event) return
  // 旗は、指を離す前の長押しでも立つ。そのときは音がすぐに動き出さないことがある
  if (soundOn) playNotes(SOUNDS[event], event !== 'flag' && event !== 'unflag')
  if (reducedMotion.matches) return

  if (event === 'exploded') boardElement.animate(SHAKE_FRAMES, { duration: 450, easing: 'ease-out' })
  board.cells.forEach((cell, i) => {
    const old = before.cells[i]
    const flagAppears = cell.flagged ? !old.flagged : event === 'cleared' && cell.mine
    const revealed = cell.open ? !old.open : event === 'exploded' && cell.mine && !cell.flagged
    if (!flagAppears && !revealed) return
    const distance = Math.hypot(
      (i % size.columns) - (index % size.columns),
      Math.floor(i / size.columns) - Math.floor(index / size.columns),
    )
    buttons[i].animate(flagAppears ? FLAG_FRAMES : REVEAL_FRAMES, {
      delay: Math.min(distance * 25, 400),
      duration: 180,
      easing: 'ease-out',
      // 順番が来るまでは、閉じたマスのままに見せる
      fill: 'backwards',
    })
  })
}

/** クリアしたら、最後に開いたマスから外へ、マスが順に跳ねる。 */
function celebrate(index: number) {
  if (reducedMotion.matches) return
  buttons.forEach((button, i) => {
    const distance = Math.hypot((i % size.columns) - (index % size.columns), Math.floor(i / size.columns) - Math.floor(index / size.columns))
    button.animate([{ translate: '0 0' }, { translate: '0 -28%', offset: 0.4 }, { translate: '0 0' }], {
      delay: 500 + Math.min(distance * 60, 800),
      duration: 360,
      easing: 'ease-out',
    })
  })
}

/** 地雷が爆発して、盤面が揺れる。 */
const SHAKE_FRAMES = ['0 0', '-10px 4px', '9px -4px', '-6px 3px', '4px -2px', '0 0'].map((translate) => ({ translate }))

const REVEAL_FRAMES = [
  { backgroundColor: 'var(--closed)', color: 'transparent', transform: 'scale(1)' },
  { transform: 'scale(0.8)', offset: 0.4 },
  { transform: 'scale(1)' },
]
const FLAG_FRAMES = [{ backgroundSize: '0%' }, { backgroundSize: '90%', offset: 0.6 }, { backgroundSize: '72%' }]

function render() {
  const exploded = isExploded(board)
  const cleared = isCleared(board)
  buttons.forEach((button, index) => {
    const cell = board.cells[index]
    const place = `${Math.floor(index / size.columns) + 1}行${(index % size.columns) + 1}列`
    button.className = ''
    button.textContent = ''
    delete button.dataset.count
    // クリアしたら、残った地雷にも旗を立てて見せる
    if (cell.flagged || (cleared && cell.mine)) {
      // 終わったら、地雷のないマスに立てた旗がわかるようにする
      const wrong = exploded && !cell.mine
      button.className = wrong ? 'flag wrong' : 'flag'
      button.ariaLabel = `${place} ${wrong ? '間違った旗' : '旗'}`
    } else if (cell.mine && exploded) {
      button.className = cell.open ? 'mine exploded' : 'mine'
      button.ariaLabel = `${place} 地雷`
    } else if (cell.open) {
      button.className = 'open'
      button.ariaLabel = `${place} ${cell.count === 0 ? '空白' : cell.count}`
      if (cell.count > 0) {
        button.textContent = String(cell.count)
        button.dataset.count = String(cell.count)
      }
    } else {
      button.ariaLabel = `${place} 閉じたマス`
    }
  })
  boardElement.classList.toggle('finished', exploded || cleared)
  message.dataset.result = cleared ? 'cleared' : exploded ? 'exploded' : ''
  if (cleared) showSign(message, icon('trophy'), 'クリアしました！')
  else if (exploded) showSign(message, icon('boom') + icon('dizzy'), '地雷を開いてしまいました。')
  else showSign(message, `${icon('mine')}${remainingMines(board)}`, `残りの地雷: ${remainingMines(board)}`)
  renderTime()
}

/** 遊び方か記録を開いた時刻。閉じている間は null */
let helpOpenedAt: number | null = null
const stopClock = {
  onOpen: () => (helpOpenedAt = performance.now()),
  onClose: () => {
    // 読んでいた時間は数えない
    if (startedAt !== null && helpOpenedAt !== null) startedAt += performance.now() - helpOpenedAt
    helpOpenedAt = null
  },
}
setUpHelp(stopClock)
setUpRecords(
  () => LEVEL_NAMES.map(([of, name]) => ({ book: recordBook(of), name })),
  timeView,
  stopClock,
)

/** 遊んでいる間は秒まで、終わったら小数第1位まで出す。 */
function renderTime() {
  const elapsed = finalTime ?? (startedAt === null ? 0 : (helpOpenedAt ?? performance.now()) - startedAt)
  const digits = finalTime === null ? 0 : 1
  showSign(
    time,
    `${icon('clock')}${clockTime(elapsed, digits)}${best === null ? '' : `<small>${icon('crown')}${clockTime(best, 1)}</small>`}`,
    `時間: ${formatTime(elapsed, digits)}${best === null ? '' : `（最短 ${formatTime(best, 1)}）`}`,
  )
}

boardElement.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  if (event.key.toLowerCase() === 'f') {
    // 押し続けたときに、旗が付いたり消えたりしないようにする
    if (!event.repeat) flag(index)
    return
  }
  const x = index % size.columns
  let next = index
  if (event.key === 'ArrowLeft') next = x > 0 ? index - 1 : index
  else if (event.key === 'ArrowRight') next = x < size.columns - 1 ? index + 1 : index
  else if (event.key === 'ArrowUp') next = index - size.columns
  else if (event.key === 'ArrowDown') next = index + size.columns
  else return
  event.preventDefault()
  buttons[next]?.focus()
})

boardElement.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  // Androidでは指の長押しでも届く。旗は下の長押しの処理で立てる
  if (touch) return
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index >= 0) flag(index)
})

/** 旗を立てるまでの長押しの時間（ミリ秒） */
const LONG_PRESS = 400
/** 長押しの間に指がこれより動いたら、盤面を動かす操作とみなす（px） */
const MOVE_LIMIT = 10

/** 盤面に触れている指。timer は長押しを待つタイマー */
let touch: { id: number; x: number; y: number; timer: number } | null = null
/** 直前の操作が長押しだったか */
let longPressed = false

window.addEventListener('pointerdown', (event) => {
  longPressed = false
  // 2本目の指が触れたら、盤面の外でも、拡大などの操作とみなす
  if (touch) clearTimeout(touch.timer)
  if (event.pointerType === 'mouse' || !event.isPrimary) return
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  const timer = window.setTimeout(() => {
    longPressed = true
    flag(index)
    // 指で隠れて見えないので、対応する端末では振動でも知らせる
    navigator.vibrate?.(20)
  }, LONG_PRESS)
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY, timer }
})

window.addEventListener('pointermove', (event) => {
  if (event.pointerId !== touch?.id) return
  if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > MOVE_LIMIT) clearTimeout(touch.timer)
})

for (const type of ['pointerup', 'pointercancel'] as const) {
  window.addEventListener(type, (event) => {
    if (event.pointerId !== touch?.id) return
    clearTimeout(touch.timer)
    touch = null
  })
}

restart.addEventListener('click', start)
document.querySelector('#again')!.addEventListener('click', start)

levels.addEventListener('change', (event) => {
  changeLevel((event.target as HTMLInputElement).value as Level)
})

// 再読み込みでは、ブラウザが前の選択を残すことがある
changeLevel(levels.querySelector<HTMLInputElement>('input:checked')!.value as Level)
// 秒が変わってから表示が追いつくまでの遅れが目立たない間隔にする
setInterval(renderTime, 100)
