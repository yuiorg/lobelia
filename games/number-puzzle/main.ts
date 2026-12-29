import { swipeDirection } from '../../src/swipe.ts'
import type { Direction } from '../../src/swipe.ts'
import { SIZE, addTile, createBoard, slide } from './board.ts'

const KEYS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const boardElement = document.querySelector<HTMLElement>('#board')!
const restartButton = document.querySelector<HTMLButtonElement>('#restart')!

let board = createBoard(Math.random)

function createSquare(className: string, x: number, y: number): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  element.style.setProperty('--x', String(x))
  element.style.setProperty('--y', String(y))
  return element
}

const cells = Array.from({ length: SIZE * SIZE }, (_, i) => createSquare('cell', i % SIZE, Math.floor(i / SIZE)))

function draw() {
  // 読み上げる順番が見た目と合うように、左上から並べる
  const tiles = board
    .toSorted((a, b) => a.y - b.y || a.x - b.x)
    .map(({ value, x, y }) => {
      const element = createSquare('tile', x, y)
      element.textContent = String(value)
      element.dataset.value = String(value)
      element.dataset.digits = String(String(value).length)
      return element
    })
  boardElement.replaceChildren(...cells, ...tiles)
}

function move(direction: Direction) {
  const next = slide(board, direction)
  // 何も動かなかったら、新しい数字も出さない
  if (next === board) return
  board = addTile(next, Math.random)
  draw()
}

restartButton.addEventListener('click', (event) => {
  board = createBoard(Math.random)
  draw()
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

draw()
