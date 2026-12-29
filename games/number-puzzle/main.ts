import { swipeDirection } from '../../src/swipe.ts'
import type { Direction } from '../../src/swipe.ts'
import { SIZE, addTile, createBoard, slide } from './board.ts'
import type { Board, Tile } from './board.ts'

const KEYS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const boardElement = document.querySelector<HTMLElement>('#board')!
const restartButton = document.querySelector<HTMLButtonElement>('#restart')!

/** 動きがすべて終わるまでの時間（ミリ秒）。style.css の --slide と --pop の合計より長くする。 */
const MOTION_MS = 300

function createSquare(className: string, x: number, y: number): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  place(element, x, y)
  return element
}

function place(element: HTMLElement, x: number, y: number) {
  element.style.setProperty('--x', String(x))
  element.style.setProperty('--y', String(y))
}

let board: Board
/** 数字の番号ごとの、画面の部品。同じ部品を動かし続けると、場所の変化が滑る動きになる。 */
const elements = new Map<number, HTMLElement>()
/** 合わさって消える途中の部品。 */
let leaving: HTMLElement[] = []
let motionTimer = 0

/** まだ画面にない数字を出す。merged は合わさってできた数字、added は新しく出た数字。 */
function show({ id, value, x, y }: Tile, motion: 'merged' | 'added') {
  const element = createSquare(`tile ${motion}`, x, y)
  element.textContent = String(value)
  element.dataset.value = String(value)
  element.dataset.digits = String(String(value).length)
  elements.set(id, element)
  boardElement.append(element)
}

/** 前の動きを終わらせる。途中で次の操作が来ても、消えるはずの数字を残さない。 */
function settle() {
  clearTimeout(motionTimer)
  for (const element of leaving) element.remove()
  leaving = []
  for (const element of elements.values()) {
    element.classList.remove('merged', 'added')
    // 滑っている途中から次へ動くと斜めに進んでしまうので、先に着かせる
    for (const animation of element.getAnimations()) animation.finish()
  }
}

/** 読み上げでは、盤面を1つの図として、上の行から順に数字を伝える。 */
function describeBoard() {
  const rows = Array.from({ length: SIZE }, (_, y) => {
    const values = Array.from({ length: SIZE }, (_, x) => board.find((tile) => tile.x === x && tile.y === y)?.value)
    return `${y + 1}行目 ${values.map((value) => value ?? '空き').join(' ')}`
  })
  boardElement.setAttribute('aria-label', `盤面。${rows.join('、')}`)
}

function restart() {
  settle()
  elements.clear()
  board = createBoard(Math.random)
  boardElement.replaceChildren(
    ...Array.from({ length: SIZE * SIZE }, (_, i) => createSquare('cell', i % SIZE, Math.floor(i / SIZE))),
  )
  for (const tile of board) show(tile, 'added')
  describeBoard()
}

function move(direction: Direction) {
  const result = slide(board, direction)
  // 何も動かなかったら、新しい数字も出さない
  if (!result) return
  settle()
  board = addTile(result.board, Math.random)

  for (const { id, x, y } of result.absorbed) {
    const element = elements.get(id)!
    place(element, x, y)
    elements.delete(id)
    leaving.push(element)
  }
  for (const tile of board) {
    const element = elements.get(tile.id)
    if (element) place(element, tile.x, tile.y)
    else show(tile, result.board.includes(tile) ? 'merged' : 'added')
  }
  describeBoard()
  motionTimer = window.setTimeout(settle, MOTION_MS)
}

restartButton.addEventListener('click', (event) => {
  restart()
  // 指やマウスで押したあとに焦点が残ると、スペースキーでうっかりやり直してしまう
  if (event.detail > 0) restartButton.blur()
})

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const direction = KEYS[event.key]
  if (!direction) return
  // ページが動かないようにする
  event.preventDefault()
  // 押したままにしても、1回だけ動かす
  if (!event.repeat) move(direction)
})

/** スワイプの始点。指が触れていない間と、1回動かしたあとは null。 */
let swipeStart: { x: number; y: number } | null = null

// 数字が指で隠れないように、盤面の外でもスワイプを受け付ける
window.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse') return
  // 2本目の指が触れたら拡大の操作なので、動かさない
  swipeStart = event.isPrimary ? { x: event.clientX, y: event.clientY } : null
})
window.addEventListener('pointermove', (event) => {
  if (!swipeStart || !event.isPrimary) return
  const direction = swipeDirection(event.clientX - swipeStart.x, event.clientY - swipeStart.y)
  if (!direction) return
  // 1回のスワイプで動かすのは1回だけ
  swipeStart = null
  move(direction)
})
for (const type of ['pointerup', 'pointercancel'] as const) {
  window.addEventListener(type, () => (swipeStart = null))
}

restart()
