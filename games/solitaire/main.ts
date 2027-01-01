import { parseBest } from '../../src/best.ts'
import { cardFace } from '../../src/cardView.ts'
import { setUpEnding } from '../../src/ending.ts'
import type { Outcome } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import type { Direction } from '../../src/swipe.ts'
import { clockTime, formatTime } from '../../src/time.ts'
import { autoMove, finishMoves } from './auto.ts'
import { JOKER, cardName, isRed, rankOf, suitMark } from './cards.ts'
import type { Card } from './cards.ts'
import { neighbor } from './focus.ts'
import { createGame, play, tableOf, undo } from './game.ts'
import type { Game } from './game.ts'
import { arrange, dropPile } from './layout.ts'
import type { Layout, Place } from './layout.ts'
import { FOUNDATION, JOKER_HOME, PILES, STOCK, TABLEAU, WASTE, canPick, canPlace, isCleared, isFoundation, isTableau } from './rules.ts'
import type { DrawCount, Move } from './rules.ts'
import { formatGame, parseGame } from './saved.ts'
import { shuffleSolvable } from './solver.ts'
import { playSound } from './sound.ts'
import type { SoundEvent } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const boardElement = element('board')
const timeText = element('time')
const movesText = element('moves')
const bestText = element('best')
const drawChoice = element('draw-count')
const soundButton = element<HTMLButtonElement>('sound')
const finishButton = element<HTMLButtonElement>('finish')
const undoButton = element<HTMLButtonElement>('undo')
const jokerHome = element('joker-home')
const restartButton = element<HTMLButtonElement>('restart')
const panel = element('panel')
const dealButton = element<HTMLButtonElement>('deal')
const continueButton = element<HTMLButtonElement>('continue')
const againButton = element<HTMLButtonElement>('again')

/** 指がこの距離（px）より動いたら、押したのではなく動かしたとみなす。 */
const DRAG_DISTANCE = 6
/** 動いている途中のカードと、持っているカードを、手前に出すための重なりの順。 */
const MOVING_ORDER = 110
const HELD_ORDER = 200
/** カードが動く時間（ミリ秒）。style.css の --motion より少し長くする。 */
const MOTION_MS = 200
/** 配るときに、1枚ごとに遅らせる時間（ミリ秒）。 */
const DEAL_DELAY = 15
/** クリアしたあと、カードが飛び出してから結果を出すまでの時間と、1枚ごとの間、1枚が落ちる時間（ミリ秒）。 */
const LOOK_MS = 2000
const FLY_DELAY = 22
const FLY_MS = 800
/** 残りを自動で片付けるときの、1手ごとの間（ミリ秒）。 */
const FINISH_MS = 90

const ARROWS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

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
  element.tabIndex = -1
  element.dataset.card = String(card)
  if (card === JOKER) {
    element.className = 'card joker'
    element.innerHTML = `<div class="corner">${icon('joker')}</div><div class="mark">${icon('joker')}</div>`
    return element
  }
  element.innerHTML = cardFace(card)
  return element
}

const pileElements = Array.from({ length: PILES }, (_, pile) => createPile(pile))
const cardElements = Array.from({ length: JOKER + 1 }, (_, card) => createCard(card))
const stockButton = pileElements[STOCK]
// ジョーカーの置き場だけは、盤面の外の #joker-home で見せる
boardElement.append(...pileElements.slice(0, JOKER_HOME), ...cardElements)

const SOUND_KEY = 'solitaire-sound'
let soundOn = load(SOUND_KEY) !== 'off'

showSound(soundButton, soundOn)

function toggleSound() {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
}

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

let game: Game
let layout: Layout | null = null
const ending = setUpEnding(element('result'), { sound: () => soundOn })
/** 新しく配ってよいか聞いているか。 */
let asking = false

/** 止まっている間にたまった時間（ミリ秒）。動いている間は、resumedAt からの時間を足す。 */
let elapsed = 0
let resumedAt: number | null = null
/** 置き場のジョーカーを押して選んだか。次に押した列へ置く。 */
let chosen = false
/** 遊び方を開いているか。 */
let readingHelp = false

const elapsedNow = () => elapsed + (resumedAt === null ? 0 : performance.now() - resumedAt)

/** 最初の1手からクリアまで、画面を見ている間だけ時間を測る。 */
function updateClock() {
  elapsed = elapsedNow()
  const running = !document.hidden && !readingHelp && !isCleared(tableOf(game)) && (elapsed > 0 || game.moves.length > 0)
  resumedAt = running ? performance.now() : null
  showTime()
}

function showTime() {
  const elapsed = elapsedNow()
  showSign(timeText, `${icon('clock')}${clockTime(elapsed)}`, formatTime(elapsed))
}

function moveTo(element: HTMLElement, x: number, y: number) {
  element.style.translate = `${x}px ${y}px`
}

function describe(card: Card, { pile, faceUp }: Place): string {
  if (!faceUp) return '裏向きのカード'
  if (pile === JOKER_HOME) return tableOf(game).jokerUsed ? '使い終わったジョーカー' : 'ジョーカー'
  if (pile === WASTE) return `めくった札、${cardName(card)}`
  if (isFoundation(pile)) return `組札、${cardName(card)}`
  return `${pile - TABLEAU + 1}列目、${cardName(card)}`
}

let motionTimer = 0

/** 動きの途中で手前に出したカードを、ふつうの重なりに戻す。 */
function settle() {
  clearTimeout(motionTimer)
  layout?.cards.forEach(({ index }, card) => {
    const element = cardElements[card]
    element.style.zIndex = String(index + 1)
    element.style.transitionDelay = ''
    element.classList.remove('flip')
  })
}

/** still: 動かさずにすぐ出す、move: 前の場所から動かす、deal: 山札から1枚ずつ配る */
type Motion = 'still' | 'move' | 'deal'

/** 今の場を画面に出す。returning は、手を離して元の場所へ戻るカード。 */
function render(motion: Motion = 'still', returning: readonly Card[] = []) {
  settle()
  const table = tableOf(game)
  const previous = layout
  const board = boardElement.getBoundingClientRect()
  const home = jokerHome.getBoundingClientRect()
  const next = arrange(table, boardElement.clientWidth, boardElement.clientHeight, game.drawCount, {
    x: home.x - board.x,
    y: home.y - board.y,
  })
  layout = next
  boardElement.style.setProperty('--w', `${next.width}px`)
  boardElement.style.setProperty('--h', `${next.height}px`)
  boardElement.style.setProperty('--home', String(home.height / next.height))
  next.piles.forEach(({ x, y }, pile) => moveTo(pileElements[pile], x, y))

  boardElement.classList.toggle('still', motion !== 'move')
  if (motion === 'deal') {
    for (const element of cardElements) moveTo(element, next.piles[STOCK].x, next.piles[STOCK].y)
  }
  if (motion !== 'move') {
    // ここまでの場所を動きの出発点にするため、いったん画面に反映させる
    void boardElement.offsetWidth
    if (motion === 'deal') boardElement.classList.remove('still')
  }

  let lastDelay = 0
  next.cards.forEach((place, card) => {
    const element = cardElements[card]
    const before = previous?.cards[card]
    moveTo(element, place.x, place.y)
    const moved = motion === 'deal' ? isTableau(place.pile) : before?.x !== place.x || before.y !== place.y
    const raised = motion !== 'still' && (moved || returning.includes(card))
    element.style.zIndex = String(place.index + 1 + (raised ? MOVING_ORDER : 0))
    if (motion === 'deal' && moved) {
      // 左の列から順に、1段ずつ配る
      const row = place.index
      const order = row * 7 - (row * (row - 1)) / 2 + (place.pile - TABLEAU - row)
      const delay = order * DEAL_DELAY
      element.style.transitionDelay = `${delay}ms`
      lastDelay = Math.max(lastDelay, delay)
    }
    if (motion === 'move' && before && before.faceUp !== place.faceUp) element.classList.add('flip')
    element.classList.toggle('down', !place.faceUp)
    const usable = place.faceUp && !(place.pile === JOKER_HOME && table.jokerUsed)
    element.setAttribute('role', usable ? 'button' : 'img')
    element.setAttribute('aria-label', describe(card, place))
  })
  if (motion === 'still') {
    void boardElement.offsetWidth
    boardElement.classList.remove('still')
  } else motionTimer = window.setTimeout(settle, lastDelay + MOTION_MS)

  const [stock, waste] = table.piles
  stockButton.classList.toggle('filled', stock.length > 0)
  stockButton.textContent = stock.length === 0 && waste.length > 0 ? '↻' : ''
  stockButton.setAttribute('aria-label', stock.length > 0 ? `山札をめくる。残り${stock.length}枚` : 'めくった札を山札に戻す')

  showSign(movesText, `${icon('moves')}${game.moves.length}`, `${game.moves.length}手`)
  undoButton.disabled = game.moves.length === 0 || isCleared(table)
  cardElements[JOKER].classList.toggle('home', next.cards[JOKER].pile === JOKER_HOME)
  cardElements[JOKER].classList.toggle('chosen', chosen)
  boardElement.classList.toggle('wild', chosen)
  finishButton.hidden = finishing || !finishMoves(table, game.drawCount)
  renderPanel()
}

/** めくる枚数ごとの最短時間（ミリ秒）。記録がなければ 0。保存が禁止されているブラウザでも、開いている間は残す。 */
const bests: Record<DrawCount, number> = { 1: 0, 3: 0 }
const bestKey = (drawCount: DrawCount) => `solitaire-best-${drawCount}`

/** 保存してある記録を読み直す。別のタブで出した、より速い記録は消さない。 */
function loadBest(drawCount: DrawCount) {
  const times = [bests[drawCount], parseBest(load(bestKey(drawCount)))].filter((time) => time > 0)
  bests[drawCount] = times.length > 0 ? Math.min(...times) : 0
}

function recordBook(drawCount: DrawCount): RecordBook {
  loadBest(drawCount)
  return { key: `solitaire-records-${drawCount}`, lowerIsBetter: true, oldBest: bests[drawCount] || null }
}

/** 記録して、最高記録の何番目に入ったかを返す。 */
function recordBest(): number {
  loadBest(game.drawCount)
  const onlyRecent = tableOf(game).jokerUsed
  const { rank } = recordPlay(recordBook(game.drawCount), elapsed, { onlyRecent })
  const { drawCount } = game
  if (onlyRecent || (bests[drawCount] > 0 && bests[drawCount] <= elapsed)) return rank
  bests[drawCount] = elapsed
  save(bestKey(drawCount), String(elapsed))
  return rank
}

/** クリアしたときの結果。rank を省くと、残っている記録から探す。 */
function outcomeOf(rank?: number): Outcome {
  const { drawCount, moves } = game
  const { jokerUsed } = tableOf(game)
  const records = loadRecords(recordBook(drawCount))
  element('result-joker').hidden = !jokerUsed
  return {
    label: 'かかった時間',
    score: elapsed,
    details: [['手数', `${moves.length}手`]],
    heading: `最短時間 ${drawCount}枚めくり`,
    records,
    rank: rank ?? (jokerUsed ? -1 : rankOfLast(records)),
    celebrate: true,
    speak: formatTime,
    format: clockTime,
  }
}

let flying: Animation[] = []

/** 組札のカードが、Kから順に飛び出して落ちていく。 */
function flyCards() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { height } = boardElement.getBoundingClientRect()
  const piles = tableOf(game).piles.filter((_, pile) => isFoundation(pile))
  const order = Array.from({ length: 13 }, (_, i) => piles.map((pile) => pile[12 - i])).flat()
  flying = order.map((card, i) => {
    // 散らばり方は番号で決め、左へ大きく広げる。組札は右上にある
    const x = -((i * 37) % 100) * 0.01 * boardElement.clientWidth * 0.8 + 20
    return cardElements[card].animate(
      [
        { transform: 'none', easing: 'ease-out' },
        { transform: `translate(${x * 0.35}px, -24px) rotate(${i % 2 ? 20 : -20}deg)`, offset: 0.3, easing: 'ease-in' },
        { opacity: 1, offset: 0.9 },
        // 下の端で消し、盤面の外に残さない
        { opacity: 0, transform: `translate(${x}px, ${height - 40}px) rotate(${i % 2 ? 200 : -200}deg)` },
      ],
      { delay: MOTION_MS + i * FLY_DELAY, duration: FLY_MS, fill: 'forwards' },
    )
  })
}

function clearEnding() {
  ending.close()
  for (const animation of flying) animation.cancel()
  flying = []
}

function renderPanel() {
  const best = bests[game.drawCount]
  showSign(bestText, `${icon('crown')}${clockTime(best)}`, best > 0 ? `最短 ${formatTime(best)}` : '')
  panel.hidden = !asking
}

const gameKey = (drawCount: DrawCount) => `solitaire-game-${drawCount}`

function saveGame() {
  save(gameKey(game.drawCount), formatGame({ game, elapsed: Math.round(elapsedNow()) }))
}

/** 場が変わったあとの、画面と時計と保存をまとめて行う。 */
function update(next: Game, motion: Motion) {
  game = next
  chosen = false
  updateClock()
  render(motion)
  saveGame()
}

/** 操作した結果に合う音を1つ選ぶ。 */
function soundOf(move: Move): SoundEvent {
  if (move === 'draw') return { type: 'draw' }
  const table = tableOf(game)
  if (isCleared(table)) return { type: 'cleared' }
  if (isFoundation(move.to)) return { type: 'home', rank: rankOf(table.piles[move.to].at(-1)!) }
  return { type: move.from === JOKER_HOME ? 'joker' : 'place' }
}

function act(move: Move) {
  const next = play(game, move)
  if (!next) return
  update(next, 'move')
  if (soundOn) playSound(soundOf(move))
  if (!isCleared(tableOf(game))) return
  // 記録と比べるときに端数でずれないように、1ミリ秒の単位にそろえる
  elapsed = Math.max(Math.round(elapsed), 1)
  const rank = recordBest()
  saveGame()
  renderPanel()
  ending.start(LOOK_MS, outcomeOf(rank))
  flyCards()
}

/** 残りを自動で片付けている間だけ true。 */
let finishing = false
let finishTimer = 0

function stopFinishing() {
  finishing = false
  clearInterval(finishTimer)
}

function finish() {
  const moves = finishMoves(tableOf(game), game.drawCount)
  if (!moves || finishing) return
  cancelHold()
  finishing = true
  const step = () => {
    act(moves.shift()!)
    if (moves.length === 0) stopFinishing()
  }
  finishTimer = window.setInterval(step, FINISH_MS)
  step()
}

function undoMove() {
  if (isCleared(tableOf(game))) return
  stopFinishing()
  asking = false
  cancelHold()
  const previous = undo(game)
  if (!previous) return render()
  update(previous, 'move')
  if (soundOn) playSound({ type: 'place' })
}

function start(next: Game, time: number, motion: Motion) {
  stopFinishing()
  clearEnding()
  hold = null
  markTarget(null)
  asking = false
  elapsed = time
  resumedAt = null
  game = next
  loadBest(game.drawCount)
  update(next, motion)
  if (isCleared(tableOf(game))) ending.show(outcomeOf())
}

const startNew = (drawCount: DrawCount) => start(createGame(shuffleSolvable(Math.random, drawCount), drawCount), 0, 'deal')
const restart = () => startNew(game.drawCount)

/** 遊んでいるゲームを押しまちがいで消さないように、途中なら聞いてから配る。 */
function askRestart() {
  if (game.moves.length === 0 || isCleared(tableOf(game))) return restart()
  stopFinishing()
  cancelHold()
  asking = true
  render()
  continueButton.focus({ preventScroll: true })
}

function keepPlaying() {
  asking = false
  render()
}

const DRAW_KEY = 'solitaire-draw'

/** その枚数の続きがあれば続きから、なければ新しく始める。 */
function open(drawCount: DrawCount) {
  const saved = parseGame(load(gameKey(drawCount)), drawCount)
  if (saved) start(saved.game, saved.elapsed, 'still')
  else startNew(drawCount)
}

function chooseDraw(input: HTMLInputElement) {
  input.checked = true
  const drawCount = Number(input.value) as DrawCount
  if (drawCount === game.drawCount) return
  // かかった時間を残してから切り替える
  saveGame()
  save(DRAW_KEY, input.value)
  open(drawCount)
}

/** 押している指と、一緒に持っているカード。山札を押しているときは cards が空になる。 */
type Hold = { pointerId: number; x: number; y: number; cards: readonly Card[]; from: number; dragging: boolean; to: number | null }
let hold: Hold | null = null

function dropTarget({ cards, from }: Hold, dx: number, dy: number): number | null {
  const table = tableOf(game)
  const targets = Array.from({ length: PILES }, (_, pile) => pile).filter(
    (pile) => pile !== from && canPlace(table, pile, cards[0], cards.length),
  )
  const { x, y } = layout!.cards[cards[0]]
  return dropPile(layout!, { x: x + dx, y: y + dy }, targets)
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
  const { cards, dragging } = hold
  for (const card of cards) cardElements[card].classList.remove('held')
  hold = null
  markTarget(null)
  if (dragging) render('move', cards)
}

const placeJoker = (to: number) => act({ from: JOKER_HOME, count: 1, to })

/** 押されたカードを、置ける場所へ動かす。どこにも置けなければ、小さく揺らして知らせる。 */
function pressCard(card: Card) {
  const { pile, index } = layout!.cards[card]
  if (chosen && isTableau(pile)) return placeJoker(pile)
  // どの列にも置けるので、行き先は次に押して選んでもらう
  if (chosen || pile === JOKER_HOME) {
    chosen = !chosen && canPick(tableOf(game), pile, index)
    render()
    if (pile === JOKER_HOME) return
  }
  const move = autoMove(tableOf(game), pile, index)
  if (move) return act(move)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const other of tableOf(game).piles[pile].slice(index)) {
    cardElements[other].animate({ transform: ['', 'translateX(-4px)', 'translateX(4px)', ''] }, 160)
  }
}

boardElement.addEventListener('pointerdown', (event) => {
  // 2本目の指が触れたら拡大の操作なので、動かさない
  if (!event.isPrimary) return cancelHold()
  // ジョーカーの置き場は盤面の外にあり、リトライの確認やクリアの画面に隠れない
  if (event.button !== 0 || finishing || !panel.hidden || isCleared(tableOf(game))) return
  cancelHold()
  const target = event.target as HTMLElement
  const press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, to: null }
  if (target === stockButton) {
    hold = { ...press, cards: [], from: STOCK }
  } else {
    const card = Number(target.closest<HTMLElement>('.card')?.dataset.card ?? NaN)
    if (Number.isNaN(card)) {
      // 空いた置き場
      const pile = pileElements.indexOf(target)
      if (chosen && isTableau(pile)) placeJoker(pile)
      return
    }
    const { pile, index } = layout!.cards[card]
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
    const { x, y } = layout!.cards[card]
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
  else if (!dragging) pressCard(cards[0])
})
boardElement.addEventListener('pointercancel', cancelHold)

// 指やマウスは pointerup で受け取るので、ここではキーボードと読み上げの操作だけを受け取る
stockButton.addEventListener('click', (event) => event.detail === 0 && !finishing && act('draw'))

/** Tab キーで盤面に入ったときに選ばれる部品。盤面の中は矢印キーで動く。 */
let current = stockButton
function setCurrent(element: HTMLElement) {
  current.tabIndex = -1
  current = element
  current.tabIndex = 0
}
boardElement.addEventListener('focusin', (event) => setCurrent(event.target as HTMLElement))

function focusSpot(pile: number, index: number) {
  const element = pile === STOCK ? stockButton : cardElements[tableOf(game).piles[pile][index]]
  element.focus({ preventScroll: true })
}

boardElement.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || hold) return
  const card = (event.target as HTMLElement).dataset.card
  const { pile, index } = card === undefined ? { pile: STOCK, index: 0 } : layout!.cards[Number(card)]
  const direction = ARROWS[event.key]
  if (direction) {
    event.preventDefault()
    const next = neighbor(tableOf(game), { pile, index }, direction)
    focusSpot(next.pile, next.index)
  } else if (card !== undefined && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    if (event.repeat || finishing || !panel.hidden) return
    const { moves } = game
    pressCard(Number(card))
    if (game.moves === moves || isCleared(tableOf(game))) return
    // 動かしたあとは、その下から出てきたカードを選ぶ。列が空いたら山札に戻る
    const rest = tableOf(game).piles[pile].length
    focusSpot(rest > 0 ? pile : STOCK, rest - 1)
  }
})

/** 指で押した操作を、離したときに受け取り済みか。 */
let tapped = false
window.addEventListener('pointerdown', () => (tapped = false), true)

/** カードを動かした直後のタップでは click が届かないことがあるので、指で押したボタンは離したときに受け取る。 */
function onPress(button: HTMLElement, action: () => void) {
  button.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse' || (button as HTMLButtonElement).disabled) return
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
onPress(restartButton, askRestart)
onPress(dealButton, restart)
onPress(againButton, restart)
onPress(continueButton, keepPlaying)
onPress(finishButton, finish)
onPress(soundButton, toggleSound)

const inputs = [...drawChoice.querySelectorAll('input')]
for (const input of inputs) {
  onPress(input.closest('label')!, () => chooseDraw(input))
  input.addEventListener('change', () => chooseDraw(input))
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && asking) return keepPlaying()
  if (event.key.toLowerCase() !== 'z' || event.altKey || event.shiftKey) return
  event.preventDefault()
  undoMove()
})

document.addEventListener('visibilitychange', () => {
  updateClock()
  saveGame()
})
window.addEventListener('pagehide', saveGame)

function readHelp(reading: boolean) {
  readingHelp = reading
  updateClock()
}
const stopClock = { onOpen: () => readHelp(true), onClose: () => readHelp(false) }
setUpHelp(stopClock)
setUpRecords(
  () => [
    { book: recordBook(1), picture: icon('card'), name: '1枚めくり' },
    { book: recordBook(3), picture: icon('card3'), name: '3枚めくり' },
  ],
  { speak: formatTime, format: clockTime },
  stopClock,
)

setInterval(showTime, 250)

new ResizeObserver(() => {
  cancelHold()
  render()
}).observe(boardElement)

const lastDraw = load(DRAW_KEY)
const firstInput = inputs.find((input) => input.value === lastDraw) ?? inputs.find((input) => input.defaultChecked)!
firstInput.checked = true
open(Number(firstInput.value) as DrawCount)
