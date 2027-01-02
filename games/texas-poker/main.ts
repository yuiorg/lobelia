import { cardHtml } from '../../src/cardView.ts'
import { isRed, rankLabel, suitMark, suitOf } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'
import { chipPile, chipStack } from '../../src/chips.ts'
import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { setUpEnding } from '../../src/ending.ts'
import type { Outcome } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import acorn from '../../src/site/acorn.svg'
import button from '../../src/site/button.svg'
import marble from '../../src/site/marble.svg'
import star from '../../src/site/star.svg'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { setUpWording } from '../../src/wording.ts'
import { CHARACTERS, decide, viewOf } from './ai.ts'
import { BLINDS, CHIP, HANDS, YOU, act, createGame, formatGame, inHand, isOver, nextHand, optionsOf, parseGame, placeOf, potOf, proceed } from './game.ts'
import type { Game, Move } from './game.ts'
import { HAND_NAMES, bestFive, handCards, handName, kindOf, strengthOf } from './hands.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'
import { EXPERT, PLAIN } from './words.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const controls = element('controls')
const soundButton = element<HTMLButtonElement>('sound')

/** 相手が動くまでと、場のカードを開くまでの時間（ミリ秒）。あなたが降りたあとは、短くする。 */
const THINK_MS = 650
const OPEN_MS = 850
const AFTER_FOLD = 0.45

/** 席に座っているのは、引き出しに転がっている物。 */
const TOYS = [
  { name: 'あなた', picture: marble },
  { name: 'どんぐり', picture: acorn },
  { name: 'ボタン', picture: button },
  { name: 'ほし', picture: star },
]
const toy = (seat: number) => `<img class="toy" src="${TOYS[seat].picture}" alt="" />`
const count = (chips: number) => `${chips.toLocaleString('ja-JP')}枚`

// ---- 音 ----

const SOUND_KEY = 'texas-poker-sound'
let soundOn = load(SOUND_KEY) !== 'off'
showSound(soundButton, soundOn)
soundButton.addEventListener('click', () => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

/** 言葉だけを書き直しているときは、鳴らさない。 */
let rewriting = false
const sound = (name: Sound) => soundOn && !rewriting && playSound(name)
const MOVE_SOUNDS: Record<Move, Sound> = { blind: 'chip', fold: 'fold', check: 'check', call: 'chip', raise: 'chip' }

const ending = setUpEnding(element('panel'), { sound: () => soundOn })

// ---- 時間 ----

/** 次にすること。いつも1つだけで、遊び方などを開いている間は待つ。 */
let waiting: { ms: number; run: () => void } | null = null
let timer = 0
let paused = false

function later(ms: number, run: () => void) {
  waiting = { ms, run }
  if (!paused) startTimer()
}

function startTimer() {
  if (!waiting) return
  timer = window.setTimeout(() => {
    const { run } = waiting!
    waiting = null
    run()
  }, waiting.ms)
}

const dialogEvents = {
  onOpen() {
    paused = true
    clearTimeout(timer)
  },
  onClose() {
    paused = false
    startTimer()
  },
}

// ---- 画面 ----

const GAME_KEY = 'texas-poker-game'
const BOOK = { key: 'texas-poker-records' }
/** 今回が最高記録の何番目に入ったか。開き直したときは null。 */
let rank: number | null = null
let game: Game = parseGame(load(GAME_KEY)) ?? createGame(Math.random)

/** 先に保存するので、途中で閉じても、続きから遊べる。 */
function update(changed: Game) {
  game = changed
  save(GAME_KEY, formatGame(game))
}

/** 同じ中身なら書き直さない。カードをめくる動きが、関係のないときに出ないようにする。 */
function show(target: Element, html: string) {
  if (shown.get(target) === html) return false
  shown.set(target, html)
  target.innerHTML = html
  return true
}
const shown = new WeakMap<Element, string>()

/** カードの置き場所を count 個作り、1枚ずつ書き直せるようにする。 */
const slots = (count: number) => '<span class="slot"></span>'.repeat(count)

element('board').innerHTML = slots(5)
element('rivals').innerHTML = [1, 2, 3]
  .map((seat) => `<section class="seat" data-seat="${seat}" aria-label="${TOYS[seat].name}">
    <p class="name">${toy(seat)}<span>${TOYS[seat].name}</span></p>
    <p class="stack"></p>
    <div class="cards">${slots(2)}</div>
    <p class="last"></p>
  </section>`)
  .join('')
element('you').innerHTML = `<section class="seat" data-seat="${YOU}" aria-label="あなた">
    <div class="cards">${slots(2)}</div>
    <div class="mine">
      <div class="stack"></div>
      <p class="role"></p>
      <p class="last"></p>
    </div>
    <button id="hands-button" type="button" aria-haspopup="dialog">役の一覧</button>
  </section>`
const seats = [0, 1, 2, 3].map((seat) => document.querySelector<HTMLElement>(`.seat[data-seat="${seat}"]`)!)

/** もう誰も賭けられず、残りを開くだけのときは、先に見せ合う。 */
const allIn = () =>
  game.result === null && game.turn < 0 && game.board.length < 5 && game.players.filter((player) => inHand(player) && player.stack > 0).length < 2

const isShown = (seat: number) => {
  const player = game.players[seat]
  return seat === YOU || (inHand(player) && (game.result ? game.result.strengths[seat] !== null : allIn() && game.players.filter(inHand).length > 1))
}

/** 光らせるカード。自分の番では自分の役、勝負がついたら勝った人の役。 */
function brightCards(): readonly Card[] {
  const { players, board, result } = game
  if (result) {
    const [winner] = result.winners
    return result.strengths[winner] === null ? [] : result.winners.flatMap((seat) => bestFive([...players[seat].cards, ...board]))
  }
  return inHand(players[YOU]) ? handCards([...players[YOU].cards, ...board]) : []
}

function render() {
  const { players, board, result, turn, dealer } = game
  const bright = brightCards()
  const fill = (place: Element, cards: readonly (Card | null)[], faceUp: boolean) => {
    place.querySelectorAll('.slot').forEach((slot, i) => {
      const card = cards[i] ?? null
      show(slot, card === null ? '' : cardHtml(card, faceUp))
      slot.classList.toggle('bright', faceUp && card !== null && bright.includes(card))
    })
  }
  fill(element('board'), board, true)
  element('board').classList.toggle('decided', result !== null && bright.length > 0)
  show(element('hand-number'), `${words().hand} <b>${game.hand}</b>/${HANDS}`)
  const pot = result ? result.gains.reduce((sum, gain) => sum + gain, 0) : potOf(game)
  show(element('pot'), `${chipStack(pot)}<span>${words().pot} <b>${count(pot)}</b></span>`)

  players.forEach((player, seat) => {
    const { stack, cards, bet, last } = player
    const place = seats[seat]
    const gone = cards.length === 0
    place.classList.toggle('turn', seat === turn)
    place.classList.toggle('folded', !inHand(player))
    place.classList.toggle('winner', result !== null && result.gains[seat] > 0)
    fill(place, cards, isShown(seat))
    show(place.querySelector('.stack')!, `${seat === YOU ? toy(YOU) : ''}${chipPile(stack)}<span><span class="spoken">持っているチップ</span>${count(stack)}</span>`)
    const gain = result?.gains[seat] ?? 0
    const strength = result?.strengths[seat] ?? null
    // 勝負がついたら、もらった数か、見せ合った役を出す。降りた人は、降りたまま
    const did = gone
      ? 'おやすみ'
      : gain > 0
        ? `<b>+${count(gain)}</b>`
        : strength !== null
          ? seat === YOU ? '' : handName(strength)
          : last
            ? `${words().did(last, bet, bet === BLINDS[1])}`
            : seat === dealer && seat !== YOU && !result ? words().dealer : ''
    const lastLine = place.querySelector<HTMLElement>('.last')!
    show(lastLine, did)
    lastLine.dataset.last = gain > 0 ? 'won' : last ?? ''
  })

  const mine = players[YOU]
  const role = mine.cards.length === 0 ? '' : words().describe(strengthOf([...mine.cards, ...board]))
  show(seats[YOU].querySelector('.role')!, `<span class="spoken">今の役は、</span>${role}`)
}

/** 場とあなたの間に、今することか、起きたことを出す。 */
const say = (title: string, detail: string, kind = '', why = '') => {
  element('message').dataset.kind = kind
  show(element('message'), `<b>${title}</b><span>${detail}</span>${why && `<span>${why}</span>`}`)
}

// ---- 進行 ----

const speed = () => (inHand(game.players[YOU]) ? 1 : AFTER_FOLD)

/** 今の状態を出し、次に動く人へ回す。 */
function go() {
  render()
  const { turn, result } = game
  if (result) return showHand()
  if (turn === YOU) return ask()
  const folded = !inHand(game.players[YOU])
  show(controls, folded ? '<button id="skip" type="button">結果までとばす</button>' : '')
  if (turn > 0) {
    say(`${toy(turn)}${TOYS[turn].name}の番`, '考えています')
    return later(THINK_MS * speed(), () => {
      step()
      const { last } = game.players[turn]
      // 最後の1人が降りて決着したときも、降りた音を鳴らす
      if (last) sound(MOVE_SOUNDS[last])
      go()
    })
  }
  if (allIn()) say(words().allIn, '残りのカードを開きます')
  else say(folded ? words().folded : '', '')
  later(OPEN_MS * speed(), () => {
    step()
    if (!game.result) sound('deal')
    go()
  })
}

/** 相手が1回動くか、場のカードを開くか、勝ち負けを決める。 */
function step() {
  const { turn } = game
  if (turn < 0) update(proceed(game))
  else {
    const decision = decide(viewOf(game), CHARACTERS[turn]!, Math.random)
    update(act(game, decision.move, decision.move === 'raise' ? decision.to : 0)!)
  }
  if (isOver(game)) rank = recordPlay(BOOK, game.players[YOU].stack).rank
}

const action = (move: string, { name, sub }: { name: string; sub: string }, to?: number) =>
  `<button type="button" data-move="${move}"${to === undefined ? '' : ` data-to="${to}"`}><b>${name}</b>${sub && `<span>${sub}</span>`}</button>`

function ask() {
  const { call, raise } = optionsOf(game)
  const { stack } = game.players[YOU]
  say('あなたの番', words().askMove(call), 'yours')
  show(
    controls,
    (call === 0 ? '' : action('fold', words().fold)) +
      action('call', call === 0 ? words().check : words().call(call, call === stack)) +
      (raise ? action('choose', words().raise) : ''),
  )
  focusControls()
}

/** 賭けを増やす数は、4つの中から選ぶ。同じ数になったものは省く。 */
function askRaise() {
  const { call, raise } = optionsOf(game)
  const { bet: mine } = game.players[YOU]
  const pot = potOf(game) + call
  const sizes = [raise!.min, game.bet + pot / 2, game.bet + pot, raise!.max]
  const choices: [string, number][] = []
  for (const [i, size] of sizes.entries()) {
    const name = words().sizes[i]
    const to = Math.min(raise!.max, Math.max(raise!.min, Math.round(size / CHIP) * CHIP))
    const last = choices.at(-1)
    if (to === raise!.max && i < 3) continue
    if (last && last[1] >= to) continue
    choices.push([name, to])
  }
  say(words().askRaise, `${TOYS[YOU].name}は ${count(game.players[YOU].stack)}持っています`, 'yours')
  show(controls, action('back', { name: 'もどる', sub: '' }) + choices.map(([name, to]) => action('raise', { name, sub: count(to - mine) }, to)).join(''))
  controls.querySelector<HTMLElement>('[data-move="raise"]')!.focus({ preventScroll: true, focusVisible: byKeyboard } as FocusOptions)
}

/** キーボードで遊んでいるときだけ、次に押すボタンへ焦点を移す。 */
let byKeyboard = false
window.addEventListener('keydown', () => (byKeyboard = true), true)
window.addEventListener('pointerdown', () => (byKeyboard = false), true)
const focusControls = (selector = 'button') => byKeyboard && controls.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })

controls.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('button')
  if (!target) return
  const { move, to } = target.dataset
  if (target.id === 'skip') {
    clearTimeout(timer)
    waiting = null
    while (!game.result) step()
    go()
  } else if (target.id === 'next') {
    update(nextHand(game, Math.random))
    sound('deal')
    go()
  } else if (target.id === 'finish') showGame()
  else if (move === 'choose') askRaise()
  else if (move === 'back') ask()
  else if (game.turn === YOU) {
    const changed = act(game, move as 'fold' | 'call' | 'raise', Number(to ?? 0))
    if (!changed) return
    update(changed)
    sound(MOVE_SOUNDS[game.players[YOU].last!])
    go()
  }
})

/** 1回の勝負の、誰がなぜ勝ったか。 */
function showHand() {
  const { winners, strengths, gains } = game.result!
  const names = winners.map((seat) => TOYS[seat].name).join('と')
  const won = winners.includes(YOU)
  const strength = strengths[winners[0]]
  let detail = words().everyoneFolded
  let why = ''
  if (strength !== null) {
    const others = strengths.filter((other, seat) => other !== null && !winners.includes(seat)) as number[]
    detail = words().describe(strength)
    why = winners.length > 1 ? words().split : words().explain(strength, Math.max(...others))
  }
  say(winners.length > 1 ? `${names}の引き分け` : won ? 'あなたの勝ち！' : `${toy(winners[0])}${TOYS[winners[0]].name}の勝ち`, detail, won ? 'won' : 'lost', why)
  show(controls, isOver(game) ? '<button id="finish" type="button">結果を見る</button>' : '<button id="next" type="button">次の勝負へ</button>')
  focusControls()
  if (gains[YOU] > 0) sound('won')
  else if (strengths[YOU] !== null) sound('lost')
}

/** 全部の勝負が終わった画面。 */
function showGame() {
  const { stack } = game.players[YOU]
  const place = placeOf(game, YOU)
  element('panel-toy').innerHTML = `${place === 1 ? icon('crown') : ''}${toy(YOU)}`
  element('panel-title').textContent = stack === 0 ? 'チップがなくなった' : place === 1 ? 'あなたの勝ち！' : `${game.players.length}人の中で${place}番目`
  element('panel-title').classList.toggle('good', place === 1)
  show(controls, '')
  say('', '')
  sound(place === 1 ? 'over' : 'lost')
  const records = loadRecords(BOOK)
  const outcome: Outcome = {
    label: '持っているチップ',
    score: stack,
    details: [
      ['勝った勝負', `${game.wins}回 / ${game.hand}回`],
      ['いちばん強い役', game.best ? handName(game.best) : 'なし'],
    ],
    records,
    rank: rank ?? (stack > 0 ? rankOfLast(records) : -1),
    celebrate: place === 1,
    speak: count,
    format: count,
  }
  if (rank === null) return ending.show(outcome)
  // 最後の勝負の結果は、ボタンを押す前に見ているので、すぐに数え始める
  ending.start(0, outcome)
}

element('again').addEventListener('click', () => {
  ending.close()
  rank = null
  update(createGame(Math.random))
  sound('deal')
  go()
})

// ---- 役の一覧 ----

/** 強い順。カードの番号は、スペード、ハート、クラブ、ダイヤの順に13枚ずつ。 */
const EXAMPLES: [Card[], number][] = [
  [[8, 9, 10, 11, 12], 5],
  [[7, 20, 33, 46, 2], 4],
  [[11, 24, 37, 5, 18], 5],
  [[14, 17, 20, 22, 25], 5],
  [[3, 17, 31, 45, 7], 5],
  [[9, 22, 35, 1, 19], 3],
  [[12, 25, 31, 44, 2], 4],
  [[0, 13, 32, 7, 50], 2],
  [[12, 22, 33, 42, 2], 0],
]
const MEANINGS = ['そろわない', '同じ数字が2枚', '2枚組が2つ', '同じ数字が3枚', '数字が5つ続く', '同じマークが5枚', '3枚組と2枚組', '同じ数字が4枚', '同じマークで続く']
const mini = (card: Card, bright: boolean) =>
  `<i class="${isRed(card) ? 'red' : ''}${bright ? ' bright' : ''}">${rankLabel(card)}<small>${suitMark(suitOf(card))}</small></i>`

setUpDialog(element<HTMLButtonElement>('hands-button'), element<HTMLDialogElement>('hands'), {
  onOpen() {
    dialogEvents.onOpen()
    const { players, board } = game
    const now = players[YOU].cards.length ? kindOf(strengthOf([...players[YOU].cards, ...board])) : -1
    element('hand-list').innerHTML = EXAMPLES.map(([cards, bright], i) => {
      const kind = HAND_NAMES.length - 1 - i
      return `<li${kind === now ? ' class="now" aria-current="true"' : ''}><span class="what"><b>${HAND_NAMES[kind]}</b><small>${MEANINGS[kind]}${kind === now ? '<em>今ここ</em>' : ''}</small></span><span class="mini" aria-hidden="true">${cards.map((card, at) => mini(card, at < bright)).join('')}</span></li>`
    }).join('')
  },
  onClose: dialogEvents.onClose,
})

// 切り替えるのは遊び方を開いている間なので、相手は止まっている。次にすることは、同じものが決まる
const wording = setUpWording('texas-poker', () => {
  if (!element('panel').hidden) return render()
  rewriting = true
  go()
  rewriting = false
})
const words = () => (wording() === 'expert' ? EXPERT : PLAIN)
setUpHelp(dialogEvents)
setUpRecords(() => [{ book: BOOK }], { speak: count, format: count }, dialogEvents)
go()
