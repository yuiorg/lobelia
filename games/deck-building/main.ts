import { loadRecords, recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { showRecords } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { enemyArt } from './art.ts'
import { canPlay, damageOf, nextMove } from './battle.ts'
import type { Battle, BattleEvent, Fighter, Side, Status } from './battle.ts'
import { definitionOf, describe, nameOf, specOf } from './cards.ts'
import type { Card, Kind, Line } from './cards.ts'
import { FIGHTS, FIGHTS_PER_PLACE, LEVELS, enemyOf } from './enemies.ts'
import type { Level } from './enemies.ts'
import { MAX_HP, REST_HEAL, choose, discard, endTurn, isBoss, placeOf, play, rest, startGame, toSeed, upgrade } from './game.ts'
import type { Game, Step } from './game.ts'
import { describeRecord, formatGame, formatRecord, parseGame, parseRecord, reachedOf, toScore } from './saved.ts'
import { playSound, soundOf } from './sound.ts'
import type { Sound } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon, levelIcon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'
import { fillIcons, showButton, showSign, showSound, sign } from '../../src/signs.ts'

fillIcons()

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
const choiceRecords = element('choice-records')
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

const KIND_ICONS: Record<Kind, Icon> = { attack: 'sword', guard: 'shield', skill: 'sparkle' }

function cardButton(card: Card, lines = describe(card)): HTMLButtonElement {
  const button = document.createElement('button')
  const { kind } = definitionOf(card)
  const { cost } = specOf(card)
  button.type = 'button'
  button.className = 'card'
  button.dataset.kind = kind
  button.innerHTML = `<span class="top"><span class="cost">${cost}</span>${icon(KIND_ICONS[kind])}</span><b>${nameOf(card)}</b><span class="text">${lines.map(({ picture }) => `<span>${picture}</span>`).join('')}</span>`
  // マウスを重ねたときにも、絵の意味を文で読めるようにする
  button.title = `${nameOf(card)}、エネルギー${cost}、${lines.map(({ text }) => text).join('、')}`
  button.setAttribute('aria-label', button.title)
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

const STATUS_PICTURES: Record<Status, string> = {
  power: icon('power'),
  thorns: icon('thorns'),
  blockEachTurn: icon('cycle') + icon('shield'),
  poisonEachTurn: icon('cycle') + icon('poison'),
  drawEachTurn: icon('cycle') + icon('draw'),
  weak: icon('weak'),
  expose: icon('expose'),
  poison: icon('poison'),
}

type Chip = { status: Status; amount: number; good: boolean; help: string }

function chipsOf(fighter: Fighter, battle: Battle | null): Chip[] {
  const chips: (Chip | false)[] = [
    fighter.power > 0 && { status: 'power', amount: fighter.power, good: true, help: `力: 1回の攻撃のダメージが${fighter.power}増えます` },
    fighter.thorns > 0 && { status: 'thorns', amount: fighter.thorns, good: true, help: `とげ: 攻撃されるたびに${fighter.thorns}ダメージを返します` },
    battle !== null && battle.blockEachTurn > 0 && { status: 'blockEachTurn', amount: battle.blockEachTurn, good: true, help: `見切り: 番のはじめに守りが${battle.blockEachTurn}付きます` },
    battle !== null && battle.poisonEachTurn > 0 && { status: 'poisonEachTurn', amount: battle.poisonEachTurn, good: true, help: `毒の霧: 番のはじめに敵に毒が${battle.poisonEachTurn}付きます` },
    battle !== null && battle.drawEachTurn > 0 && { status: 'drawEachTurn', amount: battle.drawEachTurn, good: true, help: `集中: 番のはじめに${battle.drawEachTurn}枚多く引きます（手札は6枚まで）` },
    fighter.weak > 0 && { status: 'weak', amount: fighter.weak, good: false, help: `脱力: 与えるダメージが25%減ります。あと${fighter.weak}ターン` },
    fighter.expose > 0 && { status: 'expose', amount: fighter.expose, good: false, help: `すき: 受けるダメージが50%増えます。あと${fighter.expose}ターン` },
    fighter.poison > 0 && { status: 'poison', amount: fighter.poison, good: false, help: `毒: 番のはじめに${fighter.poison}ダメージを受け、毒が1減ります` },
  ]
  return chips.filter((chip) => chip !== false)
}

function showLife(who: Side, hp: number, maxHp: number, block: number) {
  const box = element(who)
  const guard = block > 0 ? `<span class="block">${sign(`${icon('shield')}${block}`, `守り${block}`)}</span>` : ''
  box.querySelector('.hp')!.innerHTML = guard + sign(`${icon('heart')}<b>${hp}</b>/${maxHp}`, `体力 ${hp}/${maxHp}`)
  box.querySelector<HTMLElement>('.bar i')!.style.width = `${(hp / maxHp) * 100}%`
  box.classList.toggle('guarded', block > 0)
}

function renderFighter(who: Side, battle: Battle) {
  const fighter = battle[who]
  showLife(who, fighter.hp, fighter.maxHp, fighter.block)
  const chips = chipsOf(fighter, who === 'player' ? battle : null).map(({ status, amount, good, help }) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = good ? 'chip good' : 'chip'
    showButton(button, `${STATUS_PICTURES[status]}${amount}`, help)
    button.addEventListener('click', () => say('', help))
    return button
  })
  element(who).querySelector('.chips')!.replaceChildren(...chips)
}

/** 敵の次の行動。人の絵の右にある物は、自分に付く。 */
function describeMove(battle: Battle): Line {
  const move = nextMove(battle)
  const pictures: string[] = []
  const texts: string[] = []
  const add = (picture: string, text: string) => {
    pictures.push(picture)
    texts.push(text)
  }
  if (move.attack) {
    const damage = damageOf(move.attack, battle.enemy, battle.player)
    add(`${icon('sword')}${damage}${move.times ? `×${move.times}` : ''}`, `${damage}ダメージ${move.times ? `×${move.times}回` : ''}`)
  }
  if (move.block) add(`${icon('shield')}${move.block}`, `守り${move.block}`)
  if (move.heal) add(`${icon('heart')}+${move.heal}`, `体力${move.heal}回復`)
  if (move.power) add(`${icon('power')}${move.power}`, `力${move.power}`)
  const bad = ([['poison', '毒'], ['weak', '脱力'], ['expose', 'すき']] as const).filter(([status]) => move[status])
  if (bad.length > 0) {
    add(
      `${icon('person')}${bad.map(([status]) => `${icon(status)}${move[status]}`).join('')}`,
      `あなたに${bad.map(([status, name]) => `${name}${move[status]}`).join('と')}`,
    )
  }
  return { picture: pictures.map((picture) => `<span>${picture}</span>`).join(''), text: texts.join('、') }
}

const PLACE_ICONS = ['tree', 'cave', 'castle'] as const

/** 手札の上の知らせ。絵がないときは、文をそのまま出す。 */
function say(picture: string, text: string) {
  if (picture === '') messageText.textContent = text
  else messageText.innerHTML = sign(picture, text)
}
const sayMyTurn = () => say(icon('person') + icon('tap'), 'あなたの番です')

function render() {
  const { battle, fight, level, deck, phase } = game
  const place = Math.floor(fight / FIGHTS_PER_PLACE)
  showSign(
    progressText,
    `${icon(PLACE_ICONS[place])}${fight + 1}/${FIGHTS}${levelIcon(LEVELS.indexOf(level))}`,
    `${placeOf(fight).name} ${fight + 1}/${FIGHTS}戦目 ${LEVEL_NAMES[level]}`,
  )
  showButton(deckButton, `${icon('cards')}${deck.length}`, `デッキ${deck.length}`)
  if (art.dataset.enemy !== battle.enemyId) {
    art.dataset.enemy = battle.enemyId
    art.innerHTML = enemyArt(battle.enemyId)
  }
  element('boss').hidden = !isBoss(fight)
  enemyName.textContent = `${isBoss(fight) ? 'ボス ' : ''}${enemyOf(battle.enemyId).name}`
  element('enemy').classList.toggle('beaten', battle.enemy.hp === 0)
  renderFighter('enemy', battle)
  renderFighter('player', battle)
  const move = nextMove(battle)
  intentText.dataset.attack = String(!!move.attack)
  const { picture, text } = describeMove(battle)
  showSign(intentText, picture, phase === 'battle' ? `次の行動: ${text}` : '')
  showSign(energyText, `${icon('bolt')}<b>${battle.energy}</b>`, `エネルギー ${battle.energy}`)
  showButton(drawButton, `${icon('draw')}${battle.draw.length}`, `山札${battle.draw.length}`)
  showButton(discardButton, `${icon('discard')}${battle.discard.length}`, `捨て札${battle.discard.length}`)
  renderHand(battle)
  const stuck = phase === 'battle' && !battle.hand.some((card) => canPlay(battle, card))
  endButton.classList.toggle('ready', stuck)
}

/** 体力の増減などを、その人の上に浮かべる。 */
function float({ type, who, amount, status }: BattleEvent) {
  const text = document.createElement('span')
  text.className = `float ${type === 'hit' && amount === 0 ? 'guard' : type}`
  text.innerHTML =
    type === 'hit' ? (amount === 0 ? icon('shield') : `−${amount}`)
    : type === 'poison' ? `${icon('poison')}−${amount}`
    : type === 'guard' ? `${icon('shield')}+${amount}`
    : type === 'heal' ? `${icon('heart')}+${amount}`
    : `${STATUS_PICTURES[status!]}+${amount}`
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
    if (card && game.phase === 'battle') {
      const { cost } = specOf(card)
      say(`${icon('bolt')}${game.battle.energy} &lt; ${cost}`, `エネルギーが足りません（「${nameOf(card)}」は${cost}）`)
      shake(energyText, 'short')
    }
    return
  }
  say('', '')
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
  say(icon('dots'), `${enemyOf(before.battle.enemyId).name}の番`)
  later(EVENT_MS, () => shake(art, 'lunge'))
  step.events.forEach((event, i) => later((i + 1) * EVENT_MS, () => {
    showLife(event.who, event.hp, game.battle[event.who].maxHp, event.block)
    showEvent(event, false)
  }))
  const total = (step.events.length + 1.5) * EVENT_MS
  if (game.phase !== 'battle') return finish(total)
  later(total, () => {
    release()
    sayMyTurn()
    render()
  })
}

function release() {
  busy = false
  battleElement.classList.remove('busy')
}

/** 終わった冒険が、最高記録の何番目か。 */
let rank: number | undefined
const recordBook = (level: Level): RecordBook => ({
  key: `deck-building-records-${level}`,
  oldBest: toScore(recordOf(level).best, 0),
})
const reachedView = {
  speak: (score: number) => {
    const { wins, hp } = reachedOf(score)
    return wins < FIGHTS ? `${wins}勝` : `クリア${hp > 0 ? `、残り体力${hp}` : ''}`
  },
  format: (score: number) => {
    const { wins, hp } = reachedOf(score)
    return wins < FIGHTS ? `${wins}/${FIGHTS}` : `<span class="reached">${icon('trophy')}${hp > 0 ? `${icon('heart')}${hp}` : ''}</span>`
  },
}

function keepRecord() {
  const { level, phase, fight } = game
  const record = recordOf(level)
  const wins = phase === 'won' ? FIGHTS : fight
  rank = recordPlay(recordBook(level), { score: toScore(wins, game.hp), joker: false }).rank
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
    if (game.phase === 'lost') say(icon('dizzy'), '倒れてしまいました')
    else say(icon('check'), `${enemyOf(game.battle.enemyId).name}を倒しました`)
    sound(game.phase === 'lost' ? 'lost' : game.phase === 'won' ? 'clear' : 'win')
  })
  later(wait + FINISH_MS, () => {
    release()
    showPhase()
  })
}

// ---- 戦いの間の画面 ----

type Action = { picture: string; label: string; sub?: boolean; run: () => void }

/** title と text は、絵と文の組。文だけを渡すと、読み上げるだけになる。 */
function showChoice(title: Line, text: Line, cards: readonly HTMLButtonElement[], actions: readonly Action[]) {
  showSign(choiceTitle, title.picture, title.text)
  showSign(choiceText, text.picture, text.text)
  choiceRecords.hidden = true
  choiceCards.replaceChildren(...cards)
  choiceCards.classList.toggle('few', cards.length <= 3)
  const buttons = actions.map(({ picture, label, sub, run }) => {
    const button = document.createElement('button')
    button.type = 'button'
    showButton(button, picture, label)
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
    sayMyTurn()
    render()
  }
  showPhase()
}

const life = (text: string): Line => ({
  picture: `${icon('heart')}${game.hp}/${MAX_HP}`,
  text: `${text}体力 ${game.hp}/${MAX_HP}`,
})
/** 前の画面に戻る。 */
const goBack = (run: () => void): Action => ({ picture: icon('back'), label: '戻る', sub: true, run })

function showReward() {
  const cards = game.offers.map((card, index) => {
    const button = cardButton(card)
    button.addEventListener('click', () => advance(choose(game, index)))
    return button
  })
  const boss = isBoss(game.fight)
  const title = { picture: `${icon(boss ? 'trophy' : 'check')}${icon('cardPlus')}`, text: boss ? 'ボスに勝った！' : '勝った！' }
  showChoice(title, life('デッキに加えるカードを1枚選んでください。'), cards, [
    { picture: icon('close'), label: 'もらわない', sub: true, run: () => advance(choose(game, null)) },
  ])
}

function showCamp() {
  const heal = Math.min(REST_HEAL, MAX_HP - game.hp)
  showChoice({ picture: icon('camp'), text: '休憩' }, life('1つ選ぶと、次の戦いへ進みます。'), [], [
    { picture: `${icon('heart')}+${heal}`, label: `休む（体力＋${heal}）`, run: () => advance(rest(game)) },
    { picture: icon('cardUp'), label: 'カードを強化する', run: () => pickFromDeck(true) },
    { picture: `${icon('card')}→${icon('trash')}`, label: 'カードを1枚捨てる', run: () => pickFromDeck(false) },
  ])
}

/** 種類ごとにそろえて、デッキの何番目かと一緒に返す。 */
const sorted = (cards: readonly Card[]) =>
  cards.map((card, index) => ({ card, index })).sort((a, b) => nameOf(a.card).localeCompare(nameOf(b.card), 'ja') || a.index - b.index)

const pickTitle = (upgrading: boolean): Line =>
  upgrading ? { picture: icon('cardUp'), text: '強化するカードを選ぶ' } : { picture: icon('trash'), text: '捨てるカードを選ぶ' }

function pickFromDeck(upgrading: boolean) {
  const cards = sorted(game.deck).filter(({ card }) => !upgrading || !card.up).map(({ card, index }) => {
    const button = cardButton(card)
    button.addEventListener('click', () => confirmPick(card, index, upgrading))
    return button
  })
  showChoice(pickTitle(upgrading), { picture: '', text: '' }, cards, [goBack(showCamp)])
}

/** 押しまちがえても戻れるように、決める前に見せる。強化なら、前と後を並べる。 */
function confirmPick(card: Card, index: number, upgrading: boolean) {
  const cards = [card, ...(upgrading ? [{ ...card, up: true }] : [])].map(stillCard)
  const text = upgrading
    ? { picture: `${icon('card')}→${icon('cardUp')}`, text: '左が今、右が強化した後です。' }
    : { picture: '', text: `「${nameOf(card)}」をデッキからなくします。` }
  showChoice(pickTitle(upgrading), text, cards, [
    { picture: icon('check'), label: upgrading ? '強化する' : '捨てる', run: () => advance((upgrading ? upgrade : discard)(game, index)) },
    goBack(() => pickFromDeck(upgrading)),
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

/** ある難しさでの記録。クリアした回数か、まだなら、いちばん多く勝った戦いの数。 */
function pictureOfRecord(level: Level): string {
  const { clears, best } = recordOf(level)
  return clears > 0 ? `${icon('trophy')}×${clears}` : `${icon('crown')}${best}/${FIGHTS}`
}

function showResult() {
  const { phase, level, fight, battle, hp } = game
  const won = phase === 'won'
  const record = describeRecord(recordOf(level))
  const text = won ? `${LEVEL_NAMES[level]}を、体力 ${hp}/${MAX_HP}でクリアしました。` : `${fight + 1}戦目の${enemyOf(battle.enemyId).name}に負けました。`
  const reached = won ? `${icon('heart')}${hp}/${MAX_HP}` : `${icon('skull')}${fight + 1}/${FIGHTS}`
  const picture = `<span>${levelIcon(LEVELS.indexOf(level))}</span><span>${reached}</span>${record ? `<span>${pictureOfRecord(level)}</span>` : ''}`
  const title = won ? { picture: icon('trophy'), text: '全部の敵に勝った！' } : { picture: icon('dizzy'), text: 'ゲームオーバー' }
  showChoice(title, { picture, text: `${text}${record ? `これまでの記録: ${record}` : ''}` }, [], [
    { picture: icon('retry'), label: 'もう一度', run: () => begin(level) },
    { picture: icon('level2'), label: '難しさを変える', sub: true, run: showChooser },
    { picture: icon('cards'), label: 'デッキを見る', sub: true, run: () => showCards({ picture: icon('cards'), text: '最後のデッキ' }, game.deck, showResult) },
  ])
  showRecords(choiceRecords, loadRecords(recordBook(level)), { ...reachedView, rank })
  choiceRecords.hidden = false
}

function showCards({ picture, text }: Line, cards: readonly Card[], back: () => void) {
  const count = cards.length === 0 ? 'カードはありません。' : `${cards.length}枚`
  showChoice({ picture: `${picture}${cards.length}`, text }, { picture: '', text: count }, sorted(cards).map(({ card }) => stillCard(card)), [goBack(back)])
}

/** 開いていた画面と、押したボタンに戻れるように、一覧を出す。 */
function openCards(button: HTMLButtonElement, title: Line, cards: () => readonly Card[]) {
  button.addEventListener('click', () => {
    if (busy || !chooser.hidden) return
    showCards(title, cards(), () => {
      showPhase()
      button.focus({ preventScroll: true })
    })
  })
}
openCards(deckButton, { picture: icon('cards'), text: '今のデッキ' }, () => game.deck)
openCards(drawButton, { picture: icon('draw'), text: '山札' }, () => game.battle.draw)
openCards(discardButton, { picture: icon('discard'), text: '捨て札' }, () => game.battle.discard)
endButton.addEventListener('click', pass)

// ---- 始める ----

const option = (level: Level) => chooser.querySelector<HTMLInputElement>(`input[value="${level}"]`)!

const showLevelRecords = () => {
  const level = LEVELS.find((level) => option(level).checked)!
  showRecords(element('level-records'), loadRecords(recordBook(level)), reachedView)
}
chooser.addEventListener('change', showLevelRecords)

function showChooser() {
  if (busy) return
  for (const level of LEVELS) showSign(option(level).parentElement!.querySelector('small')!, pictureOfRecord(level), describeRecord(recordOf(level)))
  option(game.level).checked = true
  showLevelRecords()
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
  sayMyTurn()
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
  sayMyTurn()
  if (game.phase !== 'battle') showPhase()
} else {
  // 初めて開いたときや、前の冒険が終わっているときは、難しさを選んでもらう
  closeButton.hidden = true
  showChooser()
}
