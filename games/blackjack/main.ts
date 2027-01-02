import { cardHtml } from '../../src/cardView.ts'
import { chipPile, chipStack } from '../../src/chips.ts'
import { setUpHelp } from '../../src/help.ts'
import { setUpEnding } from '../../src/ending.ts'
import type { Outcome as Ending } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { setUpWording } from '../../src/wording.ts'
import acorn from '../../src/site/acorn.svg'
import button from '../../src/site/button.svg'
import marble from '../../src/site/marble.svg'
import star from '../../src/site/star.svg'
import { BETS, ROUNDS, YOU, canDouble, createGame, deal, double, formatGame, hit, isBlackjack, isBust, isOver, isSafe, nextRound, parseGame, payoutOf, placeOf, stand, totalOf } from './game.ts'
import type { Game, Outcome, Player } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const dealerHand = element('dealer')
const messageText = element('message')
const actions = element('actions')
const soundButton = element<HTMLButtonElement>('sound')

/** 配るとき、番が回ったとき、1枚引くとき、結果を出すまでの間（ミリ秒）。 */
const DEAL_MS = 110
const TURN_MS = 450
const CARD_MS = 420
const RESULT_MS = 500

/** 席に座っているのは、引き出しに転がっている物。 */
const TOYS = [
  { name: 'あなた', picture: marble },
  { name: 'どんぐり', picture: acorn },
  { name: 'ボタン', picture: button },
  { name: 'ほし', picture: star },
]
const toy = (seat: number) => `<img class="toy" src="${TOYS[seat].picture}" alt="" />`

const SEAT = (seat: number) => `<h2>${toy(seat)}<span>${TOYS[seat].name}</span>${seat === YOU ? '<span class="total"></span>' : ''}</h2>
  <div class="cards"><div class="hand"></div>${seat === YOU ? '' : '<span class="total"></span>'}</div>
  <p class="bet"></p>
  <p class="pile"></p>`
element('rivals').innerHTML = [1, 2, 3].map((seat) => `<section class="seat" aria-label="${TOYS[seat].name}">${SEAT(seat)}</section>`).join('')
element('you').innerHTML = SEAT(YOU)
const seats = [element('you'), ...document.querySelectorAll<HTMLElement>('#rivals .seat')]

// ---- 音 ----

const SOUND_KEY = 'blackjack-sound'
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

const sound = (name: Sound) => soundOn && playSound(name)

const ending = setUpEnding(element('panel'), { sound: () => soundOn })

// ---- 時間 ----

/** 次にすること。いつも1つだけで、遊び方や記録を開いている間は待つ。 */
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

// ---- 言葉 ----

const WORDS = {
  easy: {
    hit: '引く',
    stand: '止める',
    double: '2倍で1枚',
    bet: 'チップをいくつかける？',
    outcomes: { blackjack: 'ブラックジャック！', win: '勝ち！', draw: '引き分け', lose: '負け' },
  },
  expert: {
    hit: 'ヒット',
    stand: 'スタンド',
    double: 'ダブルダウン',
    bet: 'ベットは？',
    outcomes: { blackjack: 'ブラックジャック！', win: '勝ち！', draw: 'プッシュ', lose: '負け' },
  },
} as const

/** 次にすることを聞く文。はじめての人には、21をこえる心配があるかも伝える。 */
function question(cards: Player['cards']): string {
  if (wording() === 'expert') return 'あなたの番'
  if (totalOf(cards).total >= 17) return 'もう21に近い。止める？ 引く？'
  return isSafe(cards) ? '次の1枚では、21をこえない。引く？' : '21をこえたら負け。引く？ 止める？'
}

/** なぜ勝ったか、負けたか。 */
function reason({ players, dealer }: Game): string {
  const { cards } = players[YOU]
  const expert = wording() === 'expert'
  if (isBust(cards)) return expert ? 'バスト' : '21をこえた'
  if (isBust(dealer)) return expert ? 'ディーラーがバスト' : 'ディーラーが21をこえた'
  if (isBlackjack(dealer)) {
    if (isBlackjack(cards)) return expert ? 'どちらもブラックジャック' : 'どちらも最初の2枚で21'
    return expert ? 'ディーラーがブラックジャック' : 'ディーラーが最初の2枚で21'
  }
  if (isBlackjack(cards)) return expert ? 'ナチュラル21' : '最初の2枚で21'
  return `あなた ${totalOf(cards).total}、ディーラー ${totalOf(dealer).total}`
}

// ---- 画面 ----

const GAME_KEY = 'blackjack-game'
const BOOK = { key: 'blackjack-records' }
let game: Game = parseGame(load(GAME_KEY)) ?? createGame()

/** 画面に出ているカードの枚数と、ディーラーの2枚目を開いたか。game より遅れて、1枚ずつ追いつく。 */
const nothing = () => ({ seats: TOYS.map(() => 0), dealer: 0, open: false })
let shown = nothing()
/** 今動いている席。 */
let acting = -1
/** 勝ち負けを画面に出したか。出すまでは、増えたチップも見せない。 */
let told = false
/** 選んでいる賭ける額。 */
let wish: number | 'all' = BETS[0]
/** 今回が最高記録の何番目に入ったか。開き直したときは null。 */
let rank: number | null = null

/** 先に保存するので、カードを出している途中で閉じても、続きから遊べる。 */
function update(changed: Game) {
  game = changed
  save(GAME_KEY, formatGame(game))
  if (isOver(game)) rank = recordPlay(BOOK, game.players[YOU].chips).rank
}

const say = (text: string) => (messageText.textContent = text)

const signed = (change: number) => (change === 0 ? '±0' : change > 0 ? `+${change}` : `−${-change}`)
const changeOf = ({ outcome, bet }: Player) => payoutOf(outcome!, bet) - bet

function showTotal(text: HTMLElement, cards: Player['cards'], { hidden = false, full = true } = {}) {
  const { total, soft } = totalOf(cards)
  const name = soft && total < 21 && !hidden && full && wording() === 'expert' ? `ソフト${total}` : String(total)
  text.textContent = cards.length === 0 ? '' : `${name}${hidden ? '＋？' : ''}`
  text.classList.toggle('over', total > 21)
  text.classList.toggle('full', total === 21)
}

/** 足りないカードだけを足すので、前からあるカードは動き直さない。 */
function showHand(hand: HTMLElement, cards: readonly string[]) {
  if (hand.childElementCount > cards.length) hand.innerHTML = ''
  for (const card of cards.slice(hand.childElementCount)) hand.insertAdjacentHTML('beforeend', card)
  hand.style.setProperty('--n', String(Math.max(cards.length, 2)))
}

function showSeat(seat: number) {
  const player = game.players[seat]
  const { bet, outcome } = player
  const place = seats[seat]
  const cards = player.cards.slice(0, shown.seats[seat])
  const resting = player.chips === 0 && bet === 0
  place.classList.toggle('turn', seat === acting)
  place.classList.toggle('resting', resting)
  place.dataset.outcome = told ? outcome ?? '' : ''
  showHand(place.querySelector('.hand')!, cards.map((card) => cardHtml(card)))
  // ほかの3人は場所が狭いので、数だけにする
  showTotal(place.querySelector('.total')!, cards, { full: seat === YOU })

  const chips = player.chips - (outcome !== null && !told ? payoutOf(outcome, bet) : 0)
  showSign(place.querySelector('.pile')!, `${chipPile(chips)}<b>${chips}</b>`, `持っているチップ ${chips}`)

  const line = place.querySelector<HTMLElement>('.bet')!
  if (resting) showSign(line, 'お休み', 'お休み')
  else if (told && outcome !== null) {
    const title = WORDS[wording()].outcomes[outcome]
    // ほかの3人は場所が狭いので、色と増えた数だけを見せる
    showSign(line, `${seat === YOU ? `<span>${title}</span>` : ''}<b>${signed(changeOf(player))}</b>`, `${title} ${signed(changeOf(player))}`)
  } else showSign(line, bet > 0 ? `${chipStack(bet)}<b>${bet}</b>` : '', bet > 0 ? `かけたチップ ${bet}` : '')
}

function render() {
  const { round, players, dealer } = game
  element('round').innerHTML = `<b>${round}</b>／${ROUNDS}回`
  players.forEach((_, seat) => showSeat(seat))
  const hole = shown.dealer > 1 && !shown.open
  showHand(dealerHand, dealer.slice(0, shown.dealer).map((card, i) => cardHtml(card, i !== 1 || shown.open)))
  if (shown.open && dealerHand.querySelector('.down')) {
    dealerHand.children[1].outerHTML = cardHtml(dealer[1])
    dealerHand.children[1].classList.add('turned')
  }
  showTotal(element('dealer-total'), dealer.slice(0, hole ? 1 : shown.dealer), { hidden: hole })
}

/** キーボードで遊んでいるときだけ、次に押すボタンへ焦点を移す。 */
let byKeyboard = false
window.addEventListener('keydown', () => (byKeyboard = true), true)
window.addEventListener('pointerdown', () => (byKeyboard = false), true)

type Action = { label: string; run: () => void; quiet?: boolean; disabled?: boolean }

function showActions(list: readonly Action[]) {
  actions.replaceChildren(
    ...list.map(({ label, run, quiet = false, disabled = false }) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = quiet ? 'quiet' : ''
      button.textContent = label
      button.disabled = disabled
      button.addEventListener('click', run)
      return button
    }),
  )
  if (byKeyboard) actions.querySelector('button')?.focus({ preventScroll: true })
}

// ---- 進行 ----

/** 画面を今の game に追いつかせる動き。ms は、見せてから次へ進むまでの時間。 */
type Step = { ms: number; run: () => void }

function stepsToNow(): Step[] {
  const { players, dealer, phase } = game
  const steps: Step[] = []
  const add = (ms: number, run: () => void, quiet = false) =>
    steps.push({ ms, run: () => (run(), render(), quiet || sound('card')) })
  const draw = (seat: number, ms: number) => add(ms, () => shown.seats[seat]++)

  if (shown.dealer < 2) {
    for (let i = 0; i < 2; i++) {
      players.forEach(({ cards }, seat) => cards.length > 0 && draw(seat, DEAL_MS))
      add(DEAL_MS, () => shown.dealer++)
    }
  }
  const dealt = Math.max(2, shown.seats[YOU])
  for (let i = dealt; i < players[YOU].cards.length; i++) draw(YOU, CARD_MS)
  if (phase !== 'done') return steps

  // ディーラーが最初の2枚で21なら、ほかの人の番はない
  if (!isBlackjack(dealer)) {
    for (const seat of [1, 2, 3]) {
      const { cards } = players[seat]
      if (cards.length === 0) continue
      add(TURN_MS, () => {
        acting = seat
        say(`${TOYS[seat].name}の番`)
      }, true)
      for (let i = 2; i < cards.length; i++) draw(seat, CARD_MS)
    }
  }
  const tellDealer = () => {
    acting = -1
    const more = shown.dealer < dealer.length
    say(more && wording() === 'easy' ? 'ディーラーは17以上になるまで引く' : 'ディーラーの番')
  }
  add(CARD_MS, () => {
    shown.open = true
    tellDealer()
  })
  for (let i = 2; i < dealer.length; i++) add(CARD_MS, () => shown.dealer++)
  return steps
}

function catchUp() {
  const steps = stepsToNow()
  const last = () => (game.phase === 'play' ? ask() : tell())
  const next = () => {
    const step = steps.shift()
    if (!step) return last()
    step.run()
    later(step.ms + (steps.length === 0 && game.phase === 'done' ? RESULT_MS : 0), next)
  }
  if (game.phase === 'done') showActions([{ label: '結果までとばす', quiet: true, run: skip }])
  next()
}

/** ほかの人とディーラーの番を待たずに、勝ち負けを見る。 */
function skip() {
  clearTimeout(timer)
  waiting = null
  showAll()
  tell()
}

/** 出ているはずのカードを、すぐに全部並べる。 */
function showAll() {
  const done = game.phase === 'done'
  shown = { seats: game.players.map(({ cards }) => cards.length), dealer: done ? game.dealer.length : 2, open: done }
}

function act(changed: Game) {
  if (changed === game) return
  const more = changed.players[YOU].bet > game.players[YOU].bet
  update(changed)
  actions.replaceChildren()
  say('')
  acting = -1
  if (more) sound('chip')
  render()
  catchUp()
}

function askBet() {
  const { chips } = game.players[YOU]
  shown = nothing()
  told = false
  acting = -1
  render()
  say(WORDS[wording()].bet)
  // 全部かけたあとに、続けて押しただけで、また全部かけることがないようにする
  if (wish === 'all' || wish > chips) wish = BETS.findLast((bet) => bet <= Math.min(chips, wish === 'all' ? BETS[0] : wish)) ?? 'all'
  showActions([{ label: '配る', run: () => act(deal(game, wish === 'all' ? chips : wish, Math.random)) }])
  const choices = document.createElement('div')
  choices.className = 'bets'
  choices.role = 'group'
  choices.ariaLabel = 'かけるチップ'
  choices.append(
    ...[...BETS, 'all' as const].map((bet) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.disabled = bet !== 'all' && bet > chips
      button.innerHTML = bet === 'all' ? '<b>全部</b>' : `${chipStack(bet)}<b>${bet}</b>`
      button.addEventListener('click', () => {
        wish = bet
        sound('chip')
        mark()
      })
      button.dataset.bet = String(bet)
      return button
    }),
  )
  const mark = () => {
    for (const button of choices.querySelectorAll('button')) button.ariaPressed = String(button.dataset.bet === String(wish))
  }
  mark()
  actions.prepend(choices)
}

function ask() {
  const { cards } = game.players[YOU]
  const words = WORDS[wording()]
  acting = YOU
  render()
  say(question(cards))
  showActions([
    { label: words.hit, run: () => act(hit(game)) },
    { label: words.stand, run: () => act(stand(game)) },
    ...(cards.length === 2 ? [{ label: words.double, run: () => act(double(game)), quiet: true, disabled: !canDouble(game) }] : []),
  ])
}

/** 勝ち負けを出す。 */
function tell(quietly = false) {
  const you = game.players[YOU]
  told = true
  acting = -1
  render()
  say(reason(game))
  messageText.insertAdjacentHTML('afterbegin', `<span class="spoken">${WORDS[wording()].outcomes[you.outcome!]} ${signed(changeOf(you))}、</span>`)
  if (!quietly) sound(you.outcome!)
  showActions([isOver(game) ? { label: '結果を見る', run: showResult } : { label: '次へ', run: () => (update(nextRound(game)), askBet()) }])
}

function showResult() {
  const count = (...outcomes: Outcome[]) => `${game.outcomes.filter((outcome) => outcomes.includes(outcome)).length}回`
  const { chips } = game.players[YOU]
  const place = placeOf(game)
  element('panel-toy').innerHTML = `${place === 1 ? icon('crown') : ''}${toy(YOU)}`
  element('panel-title').textContent = chips === 0 ? 'チップがなくなった' : place === 1 ? 'チップがいちばん多い！' : `4人の中で${place}番目`
  actions.replaceChildren()
  say('')
  if (chips > 0) sound('finished')
  const records = loadRecords(BOOK)
  const outcome: Ending = {
    label: '残ったチップ',
    score: chips,
    details: [
      ['勝ち', count('win', 'blackjack')],
      [wording() === 'expert' ? 'プッシュ' : '引き分け', count('draw')],
      ['負け', count('lose')],
    ],
    records,
    rank: rank ?? (chips > 0 ? rankOfLast(records) : -1),
    celebrate: chips > 0 && place === 1,
    speak: (score) => `チップ${score}`,
  }
  if (rank === null) return ending.show(outcome)
  // 最後の勝ち負けは、ボタンを押す前に見ているので、すぐに数え始める
  ending.start(0, outcome)
}

element('again').addEventListener('click', () => {
  ending.close()
  rank = null
  wish = BETS[0]
  update(createGame())
  askBet()
})

const wording = setUpWording('blackjack', refresh, element('wording'))
setUpHelp(dialogEvents)
setUpRecords(() => [{ book: BOOK }], { speak: (score) => `チップ${score}` }, dialogEvents)

/** 今の場面を、選んだ言葉で出し直す。カードが動いている途中なら、次に出す言葉から変わる。 */
function refresh() {
  if (waiting || !element('panel').hidden) return render()
  if (game.phase === 'bet') askBet()
  else if (game.phase === 'play') ask()
  else tell(true)
}

if (game.phase !== 'bet') showAll()
refresh()
