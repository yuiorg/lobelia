import { dateKey, dateName } from '../../src/date.ts'
import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { addFound, parseDay, parseFound, spin, typeOf } from './game.ts'
import type { Day, Found } from './game.ts'
import { STOP_SOUNDS, playSound } from './sound.ts'
import type { Sound } from './sound.ts'
import { MAX_RARITY, REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const startButton = element<HTMLButtonElement>('start')
const soundButton = element<HTMLButtonElement>('sound')
const result = element('result')

/** 1秒に通り過ぎる文字の、だいたいの数。 */
const SPEED = 13
/** 動きを減らす設定の端末で、文字が切り替わる間隔（ミリ秒）。 */
const CALM_MS = 400
/** 回し始めてから、左から i 本目（0から）のリールが止まるまでの時間（ミリ秒）。 */
const stopMs = (i: number) => 900 + i * 300
/** 最後のリールが止まってから、結果を出すまでの時間（ミリ秒）。 */
const RESULT_MS = 500
/** 日付が変わったかを確かめる間隔（ミリ秒）。 */
const CHECK_MS = 10_000

// ---- 音 ----

const SOUND_KEY = 'personality-slot-sound'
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

// ---- 保存 ----

const DAY_KEY = 'personality-slot-day'
const FOUND_KEY = 'personality-slot-found'

let day: Day = parseDay(load(DAY_KEY), dateKey(new Date()))
let found: Found = parseFound(load(FOUND_KEY))

// ---- リール ----

/** from の文字から to の文字まで、番号を増やしながら回す。番号を2で割った余りが、真ん中に見える文字になる。 */
type Reel = { box: HTMLElement; strip: HTMLElement; trait: HTMLElement; from: number; to: number }

const letterHtml = (letter: string, second: boolean) => `<b class="letter${second ? ' second' : ''}">${letter}</b>`

const reels: Reel[] = REELS.map(([first, second], i) => {
  const box = document.createElement('div')
  box.className = 'reel'
  // 継ぎ目が見えないように、前と後ろの文字も並べておく。style.css で、下から上へ並べる
  const around = [second, first, second, first, second]
  box.innerHTML = `<div class="window"><div class="strip">${around.map((stop) => letterHtml(stop.letter, stop === second)).join('')}</div></div>
    <div class="trait"></div>`
  element('reels').append(box)
  // 結果の「ENFP-AC」と同じ形に見えるように、4文字目のあとに線を入れる
  if (i === 3) element('reels').insertAdjacentHTML('beforeend', '<span class="hyphen"></span>')
  return { box, strip: box.querySelector<HTMLElement>('.strip')!, trait: box.querySelector<HTMLElement>('.trait')!, from: 0, to: 0 }
})

/** リール i の、今日の文字。まだなら undefined。 */
const letterOf = (i: number) => REELS[i].find(({ letter }) => letter === day.stops[i])

const calm = matchMedia('(prefers-reduced-motion: reduce)')
let spinning = false
let startedAt = 0
/** 左から何本のリールが止まったか。 */
let stopped = 0

/** 同じ速さで回り、残り4分の1で遅くなって、ちょうど1で止まる。 */
function ease(t: number): number {
  const slowFrom = 0.75
  const speed = 2 / (1 + slowFrom)
  return t < slowFrom ? speed * t : 1 - (speed * (1 - t) ** 2) / (2 * (1 - slowFrom))
}

function place({ strip }: Reel, position: number) {
  strip.style.setProperty('--at', String(position % 2))
}

function frame(now: number) {
  if (!spinning) return
  const elapsed = Math.max(0, now - startedAt)
  reels.forEach((reel, i) => {
    const t = Math.min(elapsed / stopMs(i), 1)
    if (t === 1) place(reel, reel.to)
    else place(reel, calm.matches ? Math.floor(elapsed / CALM_MS) : reel.from + (reel.to - reel.from) * ease(t))
  })
  requestAnimationFrame(frame)
}

/** 止まったリールにだけ、文字の意味を出す。回っている間は、先に結果が見えないようにする。 */
function showReels() {
  reels.forEach((reel, i) => {
    const letter = spinning && i >= stopped ? undefined : letterOf(i)
    if (letter && !spinning) place(reel, letter === REELS[i][0] ? 0 : 1)
    reel.box.classList.toggle('stopped', letter !== undefined)
    reel.trait.textContent = letter?.trait ?? ''
  })
}

function start() {
  if (spinning) return
  // 別のタブで回した分があれば、それに合わせる
  syncDay()
  const saved = parseDay(load(DAY_KEY), day.date)
  if (saved.stops.some((stop) => stop !== null)) day = saved
  if (typeOf(day)) {
    found = parseFound(load(FOUND_KEY))
    return show()
  }

  // 回っている間に閉じても結果が変わらないように、先に決めて残す
  const shown = reels.map((_, i) => (letterOf(i) === REELS[i][1] ? 1 : 0))
  day = spin(day)
  save(DAY_KEY, JSON.stringify(day))
  const nextFound = addFound(parseFound(load(FOUND_KEY) ?? JSON.stringify(found)), typeOf(day)!.key, day.date)
  save(FOUND_KEY, JSON.stringify(nextFound))

  reels.forEach((reel, i) => {
    const target = letterOf(i) === REELS[i][0] ? 0 : 1
    reel.from = shown[i]
    const passed = Math.round((SPEED * stopMs(i)) / 1000)
    reel.to = reel.from + passed + ((reel.from + passed) % 2 === target ? 0 : 1)
    setTimeout(() => {
      stopped = i + 1
      showReels()
      sound(STOP_SOUNDS[i])
    }, stopMs(i))
  })
  setTimeout(() => finish(nextFound), stopMs(reels.length - 1) + RESULT_MS)
  spinning = true
  stopped = 0
  startedAt = performance.now()
  show()
  element('message').textContent = '回り始めました'
  sound('start')
  requestAnimationFrame(frame)
}

function finish(nextFound: Found) {
  spinning = false
  found = nextFound
  result.classList.add('opening')
  show()
  // ボタンが消えるので、キーボードで続けて読めるように、結果へ焦点を移す
  result.focus({ preventScroll: true })
  sound('result')
}
startButton.addEventListener('click', start)

// ---- 結果 ----

const starsHtml = ({ rarity }: Type) =>
  `<span class="stars" role="img" aria-label="レア度 ${rarity}">${'★'.repeat(rarity)}<i>${'★'.repeat(MAX_RARITY - rarity)}</i></span>`

/** 文字と、その文字が表すこと。 */
const traitsHtml = () =>
  REELS.map((reel, i) => `<div><dt>${letterHtml(day.stops[i]!, letterOf(i) === reel[1])}</dt><dd>${letterOf(i)!.trait}</dd></div>`).join('')

/** 今の状態に合わせて、画面全体を出し直す。 */
function show() {
  const type = spinning ? undefined : typeOf(day)
  showReels()
  element('machine').classList.toggle('done', type !== undefined)
  element('controls').hidden = type !== undefined
  // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
  startButton.setAttribute('aria-disabled', String(spinning))
  result.hidden = !type
  if (!type) return
  element('date').textContent = `${dateName(day.date)}のあなたは`
  element('role').innerHTML = `<span>${type.key}</span> ${type.role}`
  element('type-name').textContent = type.name
  element('rarity').innerHTML = `<span>レア度</span>${starsHtml(type)}<span>出る確率 ${(type.share / 100).toFixed(2)}%</span>`
  element('words').textContent = type.words
  element('traits').innerHTML = traitsHtml()
  const isNew = found[type.key]?.count === 1
  element('progress').innerHTML = `${isNew ? '<b>はじめて出たタイプ</b>' : ''}<span>次に回せるのは明日</span>`
  element('message').textContent = `${dateName(day.date)}のあなたは、${type.key}、${type.role}。${type.name}。レア度${type.rarity}。${type.words}`
}

/** 開いたときと日付が変わったときに、その日の画面にする。 */
function syncDay() {
  const today = dateKey(new Date())
  if (spinning || today === day.date) return
  day = parseDay(load(DAY_KEY), today)
  if (!typeOf(day)) element('message').textContent = ''
  result.classList.remove('opening')
  show()
}

// ---- 出たことのあるタイプ ----

function showFoundType(type: Type | undefined) {
  element('found-type').innerHTML = type
    ? `<strong>${type.key} ${type.role}</strong><b>${type.name}</b>${starsHtml(type)}<span>${dateName(found[type.key].last)}${found[type.key].count > 1 ? `　${found[type.key].count}回` : ''}</span>`
    : `<span>${Object.keys(found).length > 0 ? '色の付いた文字を押すと、タイプの名前が出る' : '回すと、出たタイプがここに集まる'}</span>`
}

/** 出たことのあるタイプだけ、押せるボタンにする。 */
function foundCell(type: Type): HTMLElement {
  const cell = document.createElement(found[type.key] ? 'button' : 'span')
  cell.textContent = type.rest
  if (cell instanceof HTMLButtonElement) {
    cell.type = 'button'
    cell.setAttribute('aria-label', `${type.key} ${type.name}`)
    cell.addEventListener('click', () => {
      for (const other of element('found').querySelectorAll('button')) other.classList.toggle('chosen', other === cell)
      showFoundType(type)
    })
  }
  return cell
}

function renderFound() {
  // 回っている間は、先に結果が見えないように、回す前の記録を出す
  if (!spinning) found = parseFound(load(FOUND_KEY) ?? JSON.stringify(found))
  element('found-count').textContent = `出たタイプ ${Object.keys(found).length} / ${TYPES.length}`
  element('found').replaceChildren(
    ...[...Map.groupBy(TYPES, ({ group }) => group)].map(([group, types]) => {
      const item = document.createElement('li')
      const heading = document.createElement('b')
      heading.textContent = group
      const cells = document.createElement('div')
      cells.append(...types.map(foundCell))
      item.append(heading, cells)
      return item
    }),
  )
  showFoundType(undefined)
}

setUpHelp()
setUpDialog(element<HTMLButtonElement>('records-button'), element<HTMLDialogElement>('records'), { onOpen: renderFound })
show()
setInterval(syncDay, CHECK_MS)
document.addEventListener('visibilitychange', () => !document.hidden && syncDay())
