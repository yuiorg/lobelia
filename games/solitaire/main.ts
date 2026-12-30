import { load, save } from '../../src/storage.ts'
import { formatTime } from '../../src/time.ts'
import { cardName, isRed, rankLabel, suitMark, suitOf } from './cards.ts'
import type { Card } from './cards.ts'
import { createGame, play, tableOf, undo } from './game.ts'
import type { Game } from './game.ts'
import { arrange, dropPile } from './layout.ts'
import type { Layout, Place } from './layout.ts'
import { FOUNDATION, PILES, STOCK, TABLEAU, WASTE, canPick, canPlace, isCleared, isFoundation } from './rules.ts'
import type { DrawCount, Move } from './rules.ts'
import { formatGame, parseGame } from './saved.ts'
import { shuffleSolvable } from './solver.ts'

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const boardElement = element('board')
const timeText = element('time')
const movesText = element('moves')
const undoButton = element<HTMLButtonElement>('undo')
const restartButton = element<HTMLButtonElement>('restart')
const panel = element('panel')
const panelResult = element('panel-result')
const againButton = element<HTMLButtonElement>('again')

/** 指がこの距離（px）より動いたら、押したのではなく動かしたとみなす。 */
const DRAG_DISTANCE = 6
/** 持っているカードを、いちばん手前に出す重なりの順。 */
const HELD_ORDER = 200

function createPile(pile: number): HTMLElement {
  const isStock = pile === STOCK
  const element = document.createElement(isStock ? 'button' : 'div')
  element.className = 'pile'
  if (isStock) element.id = 'stock'
  if (isFoundation(pile)) element.textContent = suitMark(pile - FOUNDATION)
  return element
}

function createCard(card: Card): HTMLElement {
  const element = document.createElement('div')
  element.className = isRed(card) ? 'card red' : 'card'
  element.dataset.card = String(card)
  const mark = suitMark(suitOf(card))
  element.innerHTML = `<div class="corner">${rankLabel(card)}<span>${mark}</span></div><div class="mark">${mark}</div>`
  return element
}

const pileElements = Array.from({ length: PILES }, (_, pile) => createPile(pile))
const cardElements = Array.from({ length: 52 }, (_, card) => createCard(card))
const stockButton = pileElements[STOCK]
boardElement.append(...pileElements, ...cardElements)

let drawCount: DrawCount = 1
let game: Game
let layout: Layout

/** 止まっている間にたまった時間（ミリ秒）。動いている間は、resumedAt からの時間を足す。 */
let elapsed = 0
let resumedAt: number | null = null

const elapsedNow = () => elapsed + (resumedAt === null ? 0 : performance.now() - resumedAt)

/** 最初の1手からクリアまで、画面を見ている間だけ時間を測る。 */
function updateClock() {
  elapsed = elapsedNow()
  const running = !document.hidden && !isCleared(tableOf(game)) && (elapsed > 0 || game.moves.length > 0)
  resumedAt = running ? performance.now() : null
  showTime()
}

function showTime() {
  timeText.textContent = formatTime(elapsedNow())
}

function moveTo(element: HTMLElement, x: number, y: number) {
  element.style.translate = `${x}px ${y}px`
}

function describe(card: Card, { pile, faceUp }: Place): string {
  if (!faceUp) return '裏向きのカード'
  if (pile === WASTE) return `めくった札、${cardName(card)}`
  if (isFoundation(pile)) return `組札、${cardName(card)}`
  return `${pile - TABLEAU + 1}列目、${cardName(card)}`
}

/** 今の場を画面に出す。 */
function render() {
  const table = tableOf(game)
  layout = arrange(table, boardElement.clientWidth, boardElement.clientHeight, game.drawCount)
  boardElement.style.setProperty('--w', `${layout.width}px`)
  boardElement.style.setProperty('--h', `${layout.height}px`)
  layout.piles.forEach(({ x, y }, pile) => moveTo(pileElements[pile], x, y))
  layout.cards.forEach((place, card) => {
    const element = cardElements[card]
    moveTo(element, place.x, place.y)
    element.style.zIndex = String(place.index + 1)
    element.classList.toggle('down', !place.faceUp)
    element.setAttribute('aria-label', describe(card, place))
  })

  const [stock, waste] = table.piles
  stockButton.classList.toggle('filled', stock.length > 0)
  stockButton.textContent = stock.length === 0 && waste.length > 0 ? '↻' : ''
  stockButton.setAttribute('aria-label', stock.length > 0 ? `山札をめくる。残り${stock.length}枚` : 'めくった札を山札に戻す')

  const cleared = isCleared(table)
  movesText.textContent = `${game.moves.length}手`
  undoButton.disabled = game.moves.length === 0 || cleared
  panel.hidden = !cleared
}

const GAME_KEY = `solitaire-game-${drawCount}`

function saveGame() {
  save(GAME_KEY, formatGame({ game, elapsed: elapsedNow() }))
}

/** 場が変わったあとの、画面と時計と保存をまとめて行う。 */
function update(next: Game) {
  game = next
  updateClock()
  render()
  saveGame()
  if (isCleared(tableOf(game))) showResult()
}

function showResult() {
  panelResult.textContent = `時間 ${formatTime(elapsed)}、${game.moves.length}手`
  againButton.focus({ preventScroll: true })
}

function act(move: Move) {
  const next = play(game, move)
  if (next) update(next)
}

function undoMove() {
  if (isCleared(tableOf(game))) return
  cancelHold()
  const previous = undo(game)
  if (previous) update(previous)
}

function start(next: Game, time: number) {
  cancelHold()
  elapsed = time
  resumedAt = null
  update(next)
}

const startNew = () => start(createGame(shuffleSolvable(Math.random, drawCount), drawCount), 0)

/** 押している指と、一緒に持っているカード。山札を押しているときは cards が空になる。 */
type Hold = { pointerId: number; x: number; y: number; cards: readonly Card[]; from: number; dragging: boolean; to: number | null }
let hold: Hold | null = null

function dropTarget({ cards, from }: Hold, dx: number, dy: number): number | null {
  const table = tableOf(game)
  const targets = Array.from({ length: PILES }, (_, pile) => pile).filter(
    (pile) => pile !== from && canPlace(table, pile, cards[0], cards.length),
  )
  const { x, y } = layout.cards[cards[0]]
  return dropPile(layout, { x: x + dx, y: y + dy }, targets)
}

/** 離すと置ける場所に、印を付ける。 */
function markTarget(pile: number | null) {
  document.querySelector('.target')?.classList.remove('target')
  if (pile === null) return
  const top = tableOf(game).piles[pile].at(-1)
  ;(top === undefined ? pileElements[pile] : cardElements[top]).classList.add('target')
}

/** 持っているカードを離し、元の場所に戻す。 */
function cancelHold() {
  if (!hold) return
  for (const card of hold.cards) cardElements[card].classList.remove('held')
  hold = null
  markTarget(null)
  render()
}

boardElement.addEventListener('pointerdown', (event) => {
  // 2本目の指が触れたら拡大の操作なので、動かさない
  if (!event.isPrimary) return cancelHold()
  if (event.button !== 0) return
  cancelHold()
  const target = event.target as HTMLElement
  const press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, to: null }
  if (target === stockButton) {
    hold = { ...press, cards: [], from: STOCK }
  } else {
    const card = Number(target.closest<HTMLElement>('.card')?.dataset.card ?? NaN)
    if (Number.isNaN(card)) return
    const { pile, index } = layout.cards[card]
    const table = tableOf(game)
    if (!canPick(table, pile, index)) return
    hold = { ...press, cards: table.piles[pile].slice(index), from: pile }
  }
  // 盤面の外へ出ても、動きを受け取り続ける
  boardElement.setPointerCapture(event.pointerId)
})

boardElement.addEventListener('pointermove', (event) => {
  if (!hold || event.pointerId !== hold.pointerId) return
  const dx = event.clientX - hold.x
  const dy = event.clientY - hold.y
  if (!hold.dragging) {
    if (Math.hypot(dx, dy) <= DRAG_DISTANCE) return
    hold.dragging = true
    for (const card of hold.cards) cardElements[card].classList.add('held')
  }
  if (hold.cards.length === 0) return
  hold.cards.forEach((card, i) => {
    const { x, y } = layout.cards[card]
    moveTo(cardElements[card], x + dx, y + dy)
    cardElements[card].style.zIndex = String(HELD_ORDER + i)
  })
  hold.to = dropTarget(hold, dx, dy)
  markTarget(hold.to)
})

boardElement.addEventListener('pointerup', (event) => {
  if (!hold || event.pointerId !== hold.pointerId) return
  const { cards, from, dragging, to } = hold
  cancelHold()
  if (from === STOCK) {
    if (!dragging) act('draw')
  } else if (to !== null) act({ from, count: cards.length, to })
})
boardElement.addEventListener('pointercancel', cancelHold)

// 指やマウスは pointerup で受け取るので、ここではキーボードと読み上げの操作だけを受け取る
stockButton.addEventListener('click', (event) => event.detail === 0 && act('draw'))

/** 指で押した操作を、離したときに受け取り済みか。 */
let tapped = false
window.addEventListener('pointerdown', () => (tapped = false), true)

/** カードを動かした直後のタップでは click が届かないことがあるので、指で押したボタンは離したときに受け取る。 */
function onPress(button: HTMLButtonElement, action: () => void) {
  button.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse' || button.disabled) return
    // 押したまま外へ出てから離したら、やめたとみなす
    if (!button.contains(document.elementFromPoint(event.clientX, event.clientY))) return
    tapped = true
    action()
  })
  button.addEventListener('click', (event) => {
    if (event.detail === 0 || !tapped) action()
  })
}
onPress(undoButton, undoMove)
onPress(restartButton, startNew)
onPress(againButton, startNew)

window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'z' || event.altKey || event.shiftKey) return
  event.preventDefault()
  undoMove()
})

document.addEventListener('visibilitychange', () => {
  updateClock()
  saveGame()
})
window.addEventListener('pagehide', saveGame)
setInterval(showTime, 250)

new ResizeObserver(() => {
  cancelHold()
  render()
}).observe(boardElement)

const saved = parseGame(load(GAME_KEY), drawCount)
if (saved) start(saved.game, saved.elapsed)
else startNew()
