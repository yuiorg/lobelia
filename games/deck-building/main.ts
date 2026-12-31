import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { enemyArt, icon } from './art.ts'
import { canPlay, damageOf, nextMove } from './battle.ts'
import type { Battle, BattleEvent, Fighter, Side } from './battle.ts'
import { definitionOf, describe, nameOf, specOf } from './cards.ts'
import type { Card } from './cards.ts'
import { FIGHTS, LEVELS, enemyOf } from './enemies.ts'
import type { Level } from './enemies.ts'
import { MAX_HP, REST_HEAL, choose, discard, endTurn, isBoss, placeOf, play, rest, startGame, toSeed, upgrade } from './game.ts'
import type { Game, Step } from './game.ts'
import { describeRecord, formatGame, formatRecord, parseGame, parseRecord } from './saved.ts'
import { playSound, soundOf } from './sound.ts'
import type { Sound } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const progressText = element('progress')
const messageText = element('message')
const intentText = element('intent')
const art = element('art')
const enemyName = element('enemy-name')
const energyText = element('energy')
const hand = element('hand')
const deckButton = element<HTMLButtonElement>('deck')
const newButton = element<HTMLButtonElement>('new')
const soundButton = element<HTMLButtonElement>('sound')
const drawButton = element<HTMLButtonElement>('draw')
const discardButton = element<HTMLButtonElement>('discard')
const endButton = element<HTMLButtonElement>('end')
const battleElement = element('battle')
const choice = element('choice')
const choiceTitle = element('choice-title')
const choiceText = element('choice-text')
const choiceCards = element('choice-cards')
const choiceActions = element('choice-actions')
const chooser = element('chooser')
const closeButton = element<HTMLButtonElement>('close')

/** 敵の番で、起きたことを1つずつ見せる間隔（ミリ秒）。 */
const EVENT_MS = 350
/** 決着がついたのを見せてから、次の画面を出すまでの時間。 */
const FINISH_MS = 900

const LEVEL_NAMES: Record<Level, string> = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' }

const SOUND_KEY = 'deck-building-sound'
let soundOn = load(SOUND_KEY) !== 'off'

function showSound() {
  soundButton.textContent = soundOn ? '音 オン' : '音 オフ'
  soundButton.setAttribute('aria-pressed', String(soundOn))
}
showSound()

soundButton.addEventListener('click', () => {
  soundOn = !soundOn
  showSound()
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

/** byPlayer は、自分の操作の直後なら true。音が止まっていてもすぐ動き出す。 */
function sound(name: Sound, byPlayer = false) {
  if (soundOn) playSound(name, byPlayer)
}

const GAME_KEY = 'deck-building-game'
const recordKey = (level: Level) => `deck-building-record-${level}`

/** 保存が禁止されているブラウザでも、開いている間は記録を残す。 */
const records = new Map<Level, string>()
const recordOf = (level: Level) => parseRecord(load(recordKey(level)) ?? records.get(level) ?? null)

const saved = parseGame(load(GAME_KEY))
let game: Game = saved ?? startGame('normal', toSeed(Math.random()))
/** 動きを見せている間は true。操作を受け付けない。 */
let busy = false
let timers: number[] = []

function later(ms: number, action: () => void) {
  timers.push(window.setTimeout(action, ms))
}

const covered = () => !choice.hidden || !chooser.hidden

// ---- カード ----

function cardButton(card: Card, lines = describe(card)): HTMLButtonElement {
  const button = document.createElement('button')
  const { kind } = definitionOf(card)
  const { cost } = specOf(card)
  button.type = 'button'
  button.className = 'card'
  button.dataset.kind = kind
  button.innerHTML = `<span class="top"><span class="cost">${cost}</span>${icon(kind)}</span><b>${nameOf(card)}</b><span class="text">${lines.map((line) => `<span>${line}</span>`).join('')}</span>`
  button.setAttribute('aria-label', `${nameOf(card)}、エネルギー${cost}、${lines.join('、')}`)
  return button
}

/** 前に手札を出したときに、もうあったカード。新しく引いたカードだけに動きを付ける。 */
let shown = new Set<Card>()

function renderHand(battle: Battle) {
  const focused = [...hand.children].indexOf(document.activeElement as Element)
  let dealt = 0
  const buttons = battle.hand.map((card, index) => {
    const damage = (base: number) => damageOf(base, battle.player, battle.enemy)
    // 守りの付くカードでは、付いたあとの守りでダメージが決まる
    const block = battle.player.block + (specOf(card).effect.block ?? 0)
    const button = cardButton(card, describe(card, damage, block))
    button.setAttribute('aria-disabled', String(game.phase !== 'battle' || !canPlay(battle, card)))
    if (!shown.has(card)) {
      button.classList.add('dealt')
      button.style.setProperty('--wait', `${dealt++ * 50}ms`)
    }
    button.addEventListener('click', () => useCard(index))
    return button
  })
  shown = new Set(battle.hand)
  hand.replaceChildren(...buttons)
  if (focused >= 0) (buttons[Math.min(focused, buttons.length - 1)] ?? endButton).focus({ preventScroll: true })
}

// ---- 戦い ----

type Chip = { label: string; good: boolean; help: string }

function chipsOf(fighter: Fighter, battle: Battle | null): Chip[] {
  const chips: (Chip | false)[] = [
    fighter.power > 0 && { label: `力${fighter.power}`, good: true, help: `力: 1回の攻撃のダメージが${fighter.power}増えます` },
    fighter.thorns > 0 && { label: `とげ${fighter.thorns}`, good: true, help: `とげ: 攻撃されるたびに${fighter.thorns}ダメージを返します` },
    battle !== null && battle.blockEachTurn > 0 && { label: `見切り${battle.blockEachTurn}`, good: true, help: `見切り: 番のはじめに守りが${battle.blockEachTurn}付きます` },
    battle !== null && battle.poisonEachTurn > 0 && { label: `毒の霧${battle.poisonEachTurn}`, good: true, help: `毒の霧: 番のはじめに敵に毒が${battle.poisonEachTurn}付きます` },
    battle !== null && battle.drawEachTurn > 0 && { label: `集中${battle.drawEachTurn}`, good: true, help: `集中: 番のはじめに${battle.drawEachTurn}枚多く引きます（手札は6枚まで）` },
    fighter.weak > 0 && { label: `脱力${fighter.weak}`, good: false, help: `脱力: 与えるダメージが25%減ります。あと${fighter.weak}ターン` },
    fighter.expose > 0 && { label: `すき${fighter.expose}`, good: false, help: `すき: 受けるダメージが50%増えます。あと${fighter.expose}ターン` },
    fighter.poison > 0 && { label: `毒${fighter.poison}`, good: false, help: `毒: 番のはじめに${fighter.poison}ダメージを受け、毒が1減ります` },
  ]
  return chips.filter((chip) => chip !== false)
}

function showLife(who: Side, hp: number, maxHp: number, block: number) {
  const box = element(who)
  box.querySelector('.hp')!.innerHTML = `${block > 0 ? `<span class="block">守り${block}</span>` : ''}体力 <b>${hp}</b>/${maxHp}`
  box.querySelector<HTMLElement>('.bar i')!.style.width = `${(hp / maxHp) * 100}%`
  box.classList.toggle('guarded', block > 0)
}

function renderFighter(who: Side, battle: Battle) {
  const fighter = battle[who]
  showLife(who, fighter.hp, fighter.maxHp, fighter.block)
  const chips = chipsOf(fighter, who === 'player' ? battle : null).map(({ label, good, help }) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = good ? 'chip good' : 'chip'
    button.textContent = label
    button.setAttribute('aria-label', help)
    button.addEventListener('click', () => (messageText.textContent = help))
    return button
  })
  element(who).querySelector('.chips')!.replaceChildren(...chips)
}

function describeMove(battle: Battle): string {
  const move = nextMove(battle)
  const parts: string[] = []
  if (move.attack) {
    parts.push(`${damageOf(move.attack, battle.enemy, battle.player)}ダメージ${move.times ? `×${move.times}回` : ''}`)
  }
  if (move.block) parts.push(`守り${move.block}`)
  if (move.heal) parts.push(`体力${move.heal}回復`)
  if (move.power) parts.push(`力${move.power}`)
  const bad = [move.poison && `毒${move.poison}`, move.weak && `脱力${move.weak}`, move.expose && `すき${move.expose}`].filter(Boolean)
  if (bad.length > 0) parts.push(`あなたに${bad.join('と')}`)
  return parts.join('、')
}

function render() {
  const { battle, fight, level, deck, phase } = game
  progressText.innerHTML = `<span>${placeOf(fight).name} ${fight + 1}/${FIGHTS}戦目</span> <span>${LEVEL_NAMES[level]}</span>`
  deckButton.textContent = `デッキ${deck.length}`
  if (art.dataset.enemy !== battle.enemyId) {
    art.dataset.enemy = battle.enemyId
    art.innerHTML = enemyArt(battle.enemyId)
  }
  enemyName.textContent = `${isBoss(fight) ? 'ボス ' : ''}${enemyOf(battle.enemyId).name}`
  element('enemy').classList.toggle('beaten', battle.enemy.hp === 0)
  renderFighter('enemy', battle)
  renderFighter('player', battle)
  const move = nextMove(battle)
  intentText.dataset.attack = String(!!move.attack)
  intentText.textContent = phase === 'battle' ? `次の行動: ${describeMove(battle)}` : ''
  energyText.innerHTML = `エネルギー <b>${battle.energy}</b>`
  drawButton.textContent = `山札${battle.draw.length}`
  discardButton.textContent = `捨て札${battle.discard.length}`
  renderHand(battle)
  const stuck = phase === 'battle' && !battle.hand.some((card) => canPlay(battle, card))
  endButton.classList.toggle('ready', stuck)
}

/** 体力の増減などを、その人の上に浮かべる。 */
function float({ type, who, amount, label }: BattleEvent) {
  const text = document.createElement('span')
  text.className = `float ${type === 'hit' && amount === 0 ? 'guard' : type}`
  text.textContent =
    type === 'hit' ? (amount === 0 ? '防いだ' : `−${amount}`)
    : type === 'poison' ? `毒 −${amount}`
    : type === 'guard' ? `守り＋${amount}`
    : type === 'heal' ? `＋${amount}`
    : `${label}＋${amount}`
  text.style.setProperty('--x', `${((floats++ % 3) - 1) * 56}px`)
  text.addEventListener('animationend', () => text.remove())
  element(who).append(text)
}
let floats = 0

/** 動きを始めからやり直す。続けて攻撃されたときも、1回ずつ揺れる。 */
function shake(target: HTMLElement, name: string) {
  target.classList.remove(name)
  void target.offsetWidth
  target.classList.add(name)
}

function showEvent(event: BattleEvent, byPlayer: boolean) {
  float(event)
  if (event.type === 'hit' && event.amount > 0) shake(element(event.who), 'struck')
  sound(soundOf(event), byPlayer)
}

const persist = () => save(GAME_KEY, formatGame(game))

function useCard(index: number) {
  if (busy || covered()) return
  const card = game.battle.hand[index]
  const step = play(game, index)
  if (!step) {
    if (card && game.phase === 'battle') messageText.textContent = `エネルギーが足りません（「${nameOf(card)}」は${specOf(card).cost}）`
    return
  }
  messageText.textContent = ''
  take(step)
  render()
  // 1枚のカードで続けて起きることは、間をあけず少しだけずらして見せる
  step.events.forEach((event, i) => (i === 0 ? showEvent(event, true) : later(i * 120, () => showEvent(event, false))))
  if (game.phase !== 'battle') finish(step.events.length * 120)
}

/** 結果をすぐに保存する。動きの途中で閉じても、続きから遊べる。 */
function take(step: Step) {
  game = step.game
  if (game.phase === 'won' || game.phase === 'lost') keepRecord()
  persist()
}

function pass() {
  if (busy || covered()) return
  const before = game
  const step = endTurn(game)
  if (!step) return
  take(step)
  busy = true
  battleElement.classList.add('busy')
  hand.replaceChildren()
  shown = new Set()
  messageText.textContent = `${enemyOf(before.battle.enemyId).name}の番`
  later(EVENT_MS, () => shake(art, 'lunge'))
  step.events.forEach((event, i) => later((i + 1) * EVENT_MS, () => {
    showLife(event.who, event.hp, game.battle[event.who].maxHp, event.block)
    showEvent(event, false)
  }))
  const total = (step.events.length + 1.5) * EVENT_MS
  if (game.phase !== 'battle') return finish(total)
  later(total, () => {
    release()
    messageText.textContent = 'あなたの番です'
    render()
  })
}

function release() {
  busy = false
  battleElement.classList.remove('busy')
}

function keepRecord() {
  const { level, phase, fight } = game
  const record = recordOf(level)
  const wins = phase === 'won' ? FIGHTS : fight
  const next = formatRecord({ clears: record.clears + (phase === 'won' ? 1 : 0), best: Math.max(record.best, wins) })
  records.set(level, next)
  save(recordKey(level), next)
}

/** 決着を見せてから、次の画面を出す。 */
function finish(wait: number) {
  busy = true
  battleElement.classList.add('busy')
  later(wait, () => {
    render()
    messageText.textContent = game.phase === 'lost' ? '倒れてしまいました' : `${enemyOf(game.battle.enemyId).name}を倒しました`
    sound(game.phase === 'lost' ? 'lost' : game.phase === 'won' ? 'clear' : 'win')
  })
  later(wait + FINISH_MS, () => {
    release()
    showPhase()
  })
}

// ---- 戦いの間の画面 ----

type Action = { label: string; sub?: boolean; run: () => void }

function showChoice(title: string, text: string, cards: readonly HTMLButtonElement[], actions: readonly Action[]) {
  choiceTitle.textContent = title
  choiceText.textContent = text
  choiceCards.replaceChildren(...cards)
  choiceCards.classList.toggle('few', cards.length <= 3)
  const buttons = actions.map(({ label, sub, run }) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    if (sub) button.className = 'sub'
    button.addEventListener('click', run)
    return button
  })
  choiceActions.replaceChildren(...buttons)
  choice.hidden = false
  battleElement.inert = true
  choice.scrollTop = 0
  const first = cards[0]?.getAttribute('aria-disabled') === 'true' ? buttons[0] : (cards[0] ?? buttons[0])
  first.focus({ preventScroll: true })
}

function hideChoice() {
  choice.hidden = true
  battleElement.inert = false
}

/** 今の段階に合う画面を出す。 */
function showPhase() {
  if (game.phase === 'battle') {
    hideChoice()
    render()
  } else if (game.phase === 'reward') showReward()
  else if (game.phase === 'camp') showCamp()
  else showResult()
}

function advance(next: Game | null) {
  if (!next) return
  const started = next.fight !== game.fight
  game = next
  persist()
  sound('pick', true)
  if (started) {
    shown = new Set()
    messageText.textContent = 'あなたの番です'
    render()
  }
  showPhase()
}

const life = () => `体力 ${game.hp}/${MAX_HP}`

function showReward() {
  const cards = game.offers.map((card, index) => {
    const button = cardButton(card)
    button.addEventListener('click', () => advance(choose(game, index)))
    return button
  })
  showChoice(isBoss(game.fight) ? 'ボスに勝った！' : '勝った！', `デッキに加えるカードを1枚選んでください。\n${life()}`, cards, [
    { label: 'もらわない', sub: true, run: () => advance(choose(game, null)) },
  ])
}

function showCamp() {
  const heal = Math.min(REST_HEAL, MAX_HP - game.hp)
  showChoice('休憩', `1つ選ぶと、次の戦いへ進みます。\n${life()}`, [], [
    { label: `休む（体力＋${heal}）`, run: () => advance(rest(game)) },
    { label: 'カードを強化する', run: () => pickFromDeck('強化するカードを選ぶ', '＋の付いたカードは強化済みです。', upgrade, true) },
    { label: 'カードを1枚捨てる', run: () => pickFromDeck('捨てるカードを選ぶ', '弱いカードを減らすと、強いカードを引きやすくなります。', discard, false) },
  ])
}

/** 種類ごとにそろえて、デッキの何番目かと一緒に返す。 */
const sorted = (cards: readonly Card[]) =>
  cards.map((card, index) => ({ card, index })).sort((a, b) => nameOf(a.card).localeCompare(nameOf(b.card), 'ja') || a.index - b.index)

type Change = (game: Game, index: number) => Game | null

function pickFromDeck(title: string, text: string, change: Change, upgrading: boolean) {
  const entries = sorted(game.deck).filter(({ card }) => !upgrading || !card.up)
  const cards = entries.map(({ card, index }) => {
    const button = cardButton(card)
    button.addEventListener('click', () => confirmPick(card, index, title, change, upgrading, () => pickFromDeck(title, text, change, upgrading)))
    return button
  })
  showChoice(title, text, cards, [{ label: '戻る', sub: true, run: showCamp }])
}

/** 押しまちがえても戻れるように、決める前に見せる。強化なら、前と後を並べる。 */
function confirmPick(card: Card, index: number, title: string, change: Change, upgrading: boolean, back: () => void) {
  const cards = [card, ...(upgrading ? [{ ...card, up: true }] : [])].map(stillCard)
  showChoice(title, upgrading ? '左が今、右が強化した後です。' : `「${nameOf(card)}」をデッキからなくします。`, cards, [
    { label: upgrading ? '強化する' : '捨てる', run: () => advance(change(game, index)) },
    { label: '戻る', sub: true, run: back },
  ])
}

/** 見るだけのカード。 */
function stillCard(card: Card): HTMLButtonElement {
  const button = cardButton(card)
  button.classList.add('still')
  button.tabIndex = -1
  button.setAttribute('aria-disabled', 'true')
  return button
}

function showResult() {
  const { phase, level, fight, battle } = game
  const record = describeRecord(recordOf(level))
  const text = phase === 'won' ? `${LEVEL_NAMES[level]}を、${life()}でクリアしました。` : `${fight + 1}戦目の${enemyOf(battle.enemyId).name}に負けました。`
  showChoice(phase === 'won' ? '全部の敵に勝った！' : 'ゲームオーバー', `${text}${record ? `\nこれまでの記録: ${record}` : ''}`, [], [
    { label: 'もう一度', run: () => begin(level) },
    { label: '難しさを変える', sub: true, run: showChooser },
    { label: 'デッキを見る', sub: true, run: () => showCards('最後のデッキ', game.deck, showResult) },
  ])
}

function showCards(title: string, cards: readonly Card[], back: () => void) {
  const text = cards.length === 0 ? 'カードはありません。' : `${cards.length}枚`
  showChoice(title, text, sorted(cards).map(({ card }) => stillCard(card)), [{ label: '戻る', sub: true, run: back }])
}

/** 開いていた画面と、押したボタンに戻れるように、一覧を出す。 */
function openCards(button: HTMLButtonElement, title: string, cards: () => readonly Card[]) {
  button.addEventListener('click', () => {
    if (busy || !chooser.hidden) return
    showCards(title, cards(), () => {
      showPhase()
      button.focus({ preventScroll: true })
    })
  })
}
openCards(deckButton, '今のデッキ', () => game.deck)
openCards(drawButton, '山札', () => game.battle.draw)
openCards(discardButton, '捨て札', () => game.battle.discard)
endButton.addEventListener('click', pass)

// ---- 始める ----

const option = (level: Level) => chooser.querySelector<HTMLInputElement>(`input[value="${level}"]`)!

function showChooser() {
  if (busy) return
  for (const level of LEVELS) option(level).parentElement!.querySelector('small')!.textContent = describeRecord(recordOf(level))
  option(game.level).checked = true
  chooser.hidden = false
  battleElement.inert = choice.inert = true
  option(game.level).focus({ preventScroll: true })
}

function closeChooser() {
  if (chooser.hidden || closeButton.hidden) return
  chooser.hidden = true
  choice.inert = false
  battleElement.inert = !choice.hidden
  newButton.focus({ preventScroll: true })
}

function begin(level: Level) {
  for (const timer of timers) clearTimeout(timer)
  timers = []
  release()
  chooser.hidden = true
  closeButton.hidden = false
  choice.inert = false
  shown = new Set()
  game = startGame(level, toSeed(Math.random()))
  persist()
  sound('pick', true)
  messageText.textContent = 'あなたの番です'
  showPhase()
}

newButton.addEventListener('click', showChooser)
closeButton.addEventListener('click', closeChooser)
element('start').addEventListener('click', () => begin(LEVELS.find((level) => option(level).checked)!))

setUpHelp()

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') return closeChooser()
  // Ctrl+1 のタブの切り替えなど、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || covered()) return
  if (/^[1-6]$/.test(event.key)) useCard(Number(event.key) - 1)
  else if (event.key === 'e' || event.key === 'E') pass()
})

render()
if (saved) {
  messageText.textContent = 'あなたの番です'
  if (game.phase !== 'battle') showPhase()
} else {
  // 初めて開いたときや、前の冒険が終わっているときは、難しさを選んでもらう
  closeButton.hidden = true
  showChooser()
}
