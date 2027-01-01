import { cardHtml } from '../../src/cardView.ts'
import { chipHtml, chipStack } from '../../src/chips.ts'
import { setUpHelp } from '../../src/help.ts'
import { setUpEnding } from '../../src/ending.ts'
import type { Outcome as Ending } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { BETS, ROUNDS, canDouble, createGame, deal, double, formatGame, hit, isBlackjack, isBust, isOver, isSafe, nextRound, parseGame, payoutOf, stand, totalOf } from './game.ts'
import type { Game, Outcome } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const yourHand = element('you')
const dealerHand = element('dealer')
const notice = element('notice')
const messageText = element('message')
const actions = element('actions')
const soundButton = element<HTMLButtonElement>('sound')

/** カードを1枚出すごとの間と、結果を出すまでの間（ミリ秒）。 */
const CARD_MS = 380
const RESULT_MS = 500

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

// ---- 進行 ----

const GAME_KEY = 'blackjack-game'
const BOOK = { key: 'blackjack-records' }
let game: Game = parseGame(load(GAME_KEY)) ?? createGame()

/** 画面に出ているカードの枚数と、相手の2枚目を開いたか。game より遅れて、1枚ずつ追いつく。 */
let shown = { you: 0, dealer: 0, open: false }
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
  if (isOver(game)) rank = recordPlay(BOOK, game.chips).rank
}

const say = (text: string) => (messageText.textContent = text)

const betOf = () => (wish === 'all' ? game.chips : wish)

function showStatus() {
  const pending = game.phase === 'done' && !told
  const chips = pending ? game.chips - payoutOf(game.outcomes.at(-1)!, game.bet) : game.chips
  element('round').innerHTML = `<b>${game.round}</b>／${ROUNDS}回`
  showSign(element('chips'), `${chipHtml(100)}チップ <b>${chips}</b>`, `チップ ${chips}`)
  // 勝ったら、もらえる分も積んで見せる
  const pile = game.phase === 'bet' ? 0 : told ? payoutOf(game.outcomes.at(-1)!, game.bet) : game.bet
  showSign(element('bet'), pile > 0 ? `${chipStack(pile)}<b>${pile}</b>` : '', pile > 0 ? `${told ? '受け取るチップ' : 'かけたチップ'} ${pile}` : '')
}

const totalText = (total: number, hidden: boolean) => `${total}${hidden ? '＋？' : ''}`

function showTotal(id: string, cards: readonly number[], hidden = false) {
  const { total } = totalOf(cards)
  const text = element(id)
  text.textContent = cards.length === 0 ? '' : totalText(total, hidden)
  text.classList.toggle('over', total > 21)
  text.classList.toggle('full', total === 21)
}

/** 足りないカードだけを足すので、前からあるカードは動き直さない。 */
function showHand(hand: HTMLElement, cards: readonly string[]) {
  if (hand.childElementCount > cards.length) hand.innerHTML = ''
  for (const card of cards.slice(hand.childElementCount)) hand.insertAdjacentHTML('beforeend', card)
  hand.style.setProperty('--n', String(Math.max(cards.length, 2)))
}

function showCards() {
  const hole = shown.dealer > 1 && !shown.open
  showHand(yourHand, game.you.slice(0, shown.you).map((card) => cardHtml(card)))
  showHand(dealerHand, game.dealer.slice(0, shown.dealer).map((card, i) => cardHtml(card, i !== 1 || shown.open)))
  if (shown.open && dealerHand.querySelector('.down')) {
    dealerHand.children[1].outerHTML = cardHtml(game.dealer[1])
    dealerHand.children[1].classList.add('turned')
  }
  showTotal('your-total', game.you.slice(0, shown.you))
  showTotal('dealer-total', game.dealer.slice(0, hole ? 1 : shown.dealer), hole)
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

/** 画面を今の game に追いつかせる。出すものがなくなったら、次にすることを聞く。 */
function catchUp() {
  const { you, dealer, phase } = game
  const dealing = shown.you < 2 || shown.dealer < 2
  if (dealing ? shown.you <= shown.dealer : shown.you < you.length) shown.you++
  else if (dealing) shown.dealer++
  else if (phase === 'play') return ask()
  else if (!shown.open) shown.open = true
  else if (shown.dealer < dealer.length) shown.dealer++
  else return later(RESULT_MS, tell)
  showCards()
  sound('card')
  if (phase === 'done' && shown.open) say(shown.dealer < dealer.length ? '相手は17以上になるまで引く' : `相手は${totalOf(dealer).total}`)
  later(CARD_MS, catchUp)
}

function act(changed: Game) {
  if (changed === game) return
  const more = changed.bet > game.bet
  update(changed)
  actions.replaceChildren()
  say('')
  if (more) sound('chip')
  showStatus()
  catchUp()
}

function askBet() {
  shown = { you: 0, dealer: 0, open: false }
  told = false
  notice.hidden = true
  showCards()
  showStatus()
  say('チップをいくつかける？')
  // 全部かけたあとに、続けて押しただけで、また全部かけることがないようにする
  if (wish === 'all' || wish > game.chips) wish = BETS.findLast((bet) => bet <= Math.min(game.chips, wish === 'all' ? BETS[0] : wish)) ?? 'all'
  showActions([{ label: '配る', run: () => act(deal(game, betOf(), Math.random)) }])
  const choices = document.createElement('div')
  choices.className = 'bets'
  choices.role = 'group'
  choices.ariaLabel = 'かけるチップ'
  choices.append(
    ...[...BETS, 'all' as const].map((bet) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.disabled = bet !== 'all' && bet > game.chips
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
  const near = totalOf(game.you).total >= 17
  say(near ? 'もう21に近い。止める？ 引く？' : isSafe(game.you) ? '次の1枚では、21をこえない。引く？' : '21をこえたら負け。引く？ 止める？')
  showActions([
    { label: '引く', run: () => act(hit(game)) },
    { label: '止める', run: () => act(stand(game)) },
    ...(game.you.length === 2 ? [{ label: '2倍で1枚', run: () => act(double(game)), quiet: true, disabled: !canDouble(game) }] : []),
  ])
}

const TITLES: Record<Outcome, string> = { blackjack: 'ブラックジャック！', win: '勝ち！', draw: '引き分け', lose: '負け' }

/** なぜ勝ったか、負けたか。 */
function reasonOf({ you, dealer }: Game): string {
  if (isBust(you)) return '21をこえた'
  if (isBust(dealer)) return '相手が21をこえた'
  if (isBlackjack(dealer)) return isBlackjack(you) ? 'どちらも最初の2枚で21' : '相手が最初の2枚で21'
  if (isBlackjack(you)) return '最初の2枚で21'
  return `あなた ${totalOf(you).total}、相手 ${totalOf(dealer).total}`
}

/** 勝ち負けを出す。 */
function tell(quietly = false) {
  const outcome = game.outcomes.at(-1)!
  const change = payoutOf(outcome, game.bet) - game.bet
  const amount = change === 0 ? '±0' : change > 0 ? `+${change}` : `−${-change}`
  told = true
  showStatus()
  notice.innerHTML = `<b>${TITLES[outcome]}</b><span>${amount}</span>`
  notice.dataset.outcome = outcome
  notice.hidden = false
  say(reasonOf(game))
  messageText.insertAdjacentHTML('afterbegin', `<span class="spoken">${TITLES[outcome]} ${amount}、</span>`)
  if (!quietly) sound(outcome)
  showActions([isOver(game) ? { label: '結果を見る', run: showResult } : { label: '次へ', run: () => (update(nextRound(game)), askBet()) }])
}

function showResult() {
  const count = (...outcomes: Outcome[]) => `${game.outcomes.filter((outcome) => outcomes.includes(outcome)).length}回`
  element('panel-title').textContent = game.chips > 0 ? `${ROUNDS}回 終わり！` : 'チップがなくなった'
  // 10回終わったことは、上の回数を見ればわかる
  element('panel-title').classList.toggle('spoken', game.chips > 0)
  actions.replaceChildren()
  say('')
  if (game.chips > 0) sound('finished')
  const records = loadRecords(BOOK)
  const outcome: Ending = {
    label: '残ったチップ',
    score: game.chips,
    details: [
      ['勝ち', count('win', 'blackjack')],
      ['引き分け', count('draw')],
      ['負け', count('lose')],
    ],
    heading: '最高記録',
    records,
    rank: rank ?? (game.chips > 0 ? rankOfLast(records) : -1),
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

setUpHelp(dialogEvents)
setUpRecords(() => [{ book: BOOK }], { speak: (score) => `チップ${score}` }, dialogEvents)

if (game.phase === 'bet') askBet()
else {
  // 開き直したときは、出ていたカードをすぐに並べる
  shown = { you: game.you.length, dealer: game.phase === 'done' ? game.dealer.length : 2, open: game.phase === 'done' }
  showCards()
  if (game.phase === 'play') {
    showStatus()
    ask()
  } else tell(true)
}
