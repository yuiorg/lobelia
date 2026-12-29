import { LEVELS, type BoardSize, type Level, createBoard, isCleared, isExploded, openCell, remainingMines, toggleFlag } from './board.ts'
import { placeSolvableMines } from './solver.ts'
import { formatTime } from './time.ts'

const main = document.querySelector<HTMLElement>('main')!
const levels = document.querySelector<HTMLFieldSetElement>('#levels')!
const boardElement = document.querySelector<HTMLDivElement>('#board')!
const message = document.querySelector<HTMLParagraphElement>('#message')!
const time = document.querySelector<HTMLParagraphElement>('#time')!
const restart = document.querySelector<HTMLButtonElement>('#restart')!

let size: BoardSize = LEVELS.beginner
let board = createBoard(size)
let buttons: HTMLButtonElement[] = []
/** 最初の1手を開いた時刻。まだなら null で、地雷も置いていない。 */
let startedAt: number | null = null
/** 終わるまでにかかったミリ秒。遊んでいる間は null */
let finalTime: number | null = null
/** 最後に開いたマス。踏んだ地雷を目立たせるために使う。 */
let lastOpened = -1

/** 今の難しさで、新しい盤面を始める。 */
function start() {
  board = createBoard(size)
  startedAt = null
  finalTime = null
  lastOpened = -1
  render()
}

/** 難しさを変え、マスのボタンを並べ直して始める。 */
function changeLevel(level: Level) {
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
  if (startedAt === null) {
    board = placeSolvableMines(board, index)
    startedAt = performance.now()
  }
  board = openCell(board, index)
  if (isExploded(board) || isCleared(board)) finalTime = performance.now() - startedAt
  lastOpened = index
  render()
}

function flag(index: number) {
  if (finalTime !== null) return
  board = toggleFlag(board, index)
  render()
}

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
      button.className = index === lastOpened ? 'mine exploded' : 'mine'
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
  message.classList.toggle('cleared', cleared)
  if (cleared) message.textContent = 'クリアしました！'
  else if (exploded) message.textContent = '地雷を開いてしまいました。'
  else message.textContent = `残りの地雷: ${remainingMines(board)}`
  renderTime()
}

/** 遊んでいる間は秒まで、終わったら小数第1位まで出す。 */
function renderTime() {
  const text =
    finalTime !== null
      ? formatTime(finalTime, 1)
      : formatTime(startedAt === null ? 0 : performance.now() - startedAt)
  time.textContent = `時間: ${text}`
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

levels.addEventListener('change', (event) => {
  changeLevel((event.target as HTMLInputElement).value as Level)
})

// 再読み込みでは、ブラウザが前の選択を残すことがある
changeLevel(levels.querySelector<HTMLInputElement>('input:checked')!.value as Level)
// 秒が変わってから表示が追いつくまでの遅れが目立たない間隔にする
setInterval(renderTime, 100)
