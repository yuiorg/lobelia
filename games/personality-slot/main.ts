import { dateKey, dateName } from '../../src/date.ts'
import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { addFound, nearest, parseDay, parseFound, stopAt, typeOf, withStop } from './game.ts'
import type { Day, Found } from './game.ts'
import { STOP_SOUNDS, playSound } from './sound.ts'
import type { Sound } from './sound.ts'
import { REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
/** 回っていないときは「回す」、回っている間は「止める」になるボタン。 */
const action = element<HTMLButtonElement>('action')
const soundButton = element<HTMLButtonElement>('sound')
const result = element('result')

/** 1秒に通り過ぎる文字の数。目で追って、ねらえなくもない速さにする。並んだ文字がそろって動かないように、少しずつ変える。 */
const SPEEDS = [5, 5.7, 4.8, 5.4, 5.9, 5.2]
/** 動きを減らす設定の端末で、1秒に切り替わる文字の数。 */
const CALM_SPEED = 2
/** 「回す」を続けて2回押したときに、はじめの文字が止まらないようにする時間（ミリ秒）。 */
const GUARD_MS = 300
/** 止めてから、文字が真ん中に収まるまでの時間（ミリ秒）。 */
const SETTLE_MS = 220
/** 最後のリールを止めてから、結果を出すまでの時間（ミリ秒）。 */
const RESULT_MS = 700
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

/**
 * position は、真ん中に見えている文字の番号。回っている間は増え続ける。
 * settling があれば、止めたときの位置から、決まった文字の位置まで動かす。
 */
type Reel = { button: HTMLButtonElement; strip: HTMLElement; short: HTMLElement; position: number; settling?: { from: number; at: number } }

const letterHtml = (letter: string, second: boolean) => `<b class="letter${second ? ' second' : ''}">${letter}</b>`

const reels: Reel[] = REELS.map(([first, second]) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'reel'
  // 継ぎ目が見えないように、前と後ろの文字も並べておく。style.css で、下から上へ並べる
  const around = [second, first, second, first, second]
  button.innerHTML = `<span class="window"><span class="strip">${around.map((stop) => letterHtml(stop.letter, stop === second)).join('')}</span></span>
    <span class="short"></span>`
  element('reels').append(button)
  return { button, strip: button.querySelector<HTMLElement>('.strip')!, short: button.querySelector<HTMLElement>('.short')!, position: 0 }
})

/** リール i で止めた文字。まだなら undefined。 */
const stoppedAt = (i: number) => REELS[i].find(({ letter }) => letter === day.stops[i])

const calm = matchMedia('(prefers-reduced-motion: reduce)')
let spinning = false
let lastFrame = 0
let startedAt = 0

function place({ strip, position }: Reel) {
  const shown = calm.matches ? nearest(position) : position
  strip.style.setProperty('--at', String(shown % 2))
}

/** 回っているリールを now の位置まで進める。押した瞬間に見えている文字で止まるように、止める直前にも呼ぶ。 */
function advance(now: number) {
  const seconds = (now - lastFrame) / 1000
  lastFrame = now
  reels.forEach((reel, i) => {
    if (reel.settling) {
      const t = Math.min((now - reel.settling.at) / SETTLE_MS, 1)
      // 少し行き過ぎてから戻る
      const eased = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
      const target = nearest(reel.settling.from)
      reel.position = t === 1 ? target : reel.settling.from + (target - reel.settling.from) * eased
    } else if (day.stops[i] === null) {
      reel.position += seconds * (calm.matches ? CALM_SPEED : SPEEDS[i])
    }
    place(reel)
  })
}

function frame(now: number) {
  if (!spinning) return
  // 押したときの時刻のほうが、この画面の時刻より新しいことがある
  advance(Math.max(now, lastFrame))
  requestAnimationFrame(frame)
}

/** 止まっているリールを、止めた文字に合わせ、押せるリールだけを押せるようにする。 */
function showReels() {
  reels.forEach((reel, i) => {
    const stopped = stoppedAt(i)
    if (stopped && !reel.settling) {
      reel.position = stopped === REELS[i][0] ? 0 : 1
      place(reel)
    }
    reel.button.disabled = !spinning || stopped !== undefined
    reel.button.classList.toggle('stopped', stopped !== undefined)
    reel.short.textContent = stopped?.short ?? ''
    const [first, second] = REELS[i]
    reel.button.setAttribute('aria-label', stopped ? `${stopped.letter}、${stopped.trait}` : `${i + 1}文字目、${first.letter}か${second.letter}を止める`)
  })
}

function start() {
  if (spinning) return
  // 別のタブで回した分があれば、それに合わせる
  syncDay()
  const saved = parseDay(load(DAY_KEY), day.date)
  if (saved.stops.some((stop) => stop !== null)) day = saved
  if (typeOf(day)) return show()
  spinning = true
  reels.forEach((reel, i) => {
    reel.settling = undefined
    // 止まるときに行き過ぎて戻っても0より前に戻らないように、2周目から始める
    if (day.stops[i] === null) reel.position = 2 + Math.random() * 2
  })
  lastFrame = startedAt = performance.now()
  show()
  element('message').textContent = '回り始めました'
  sound('start')
  requestAnimationFrame(frame)
}

/** i 本目を止める。 */
function stop(i: number) {
  const now = performance.now()
  if (!spinning || i < 0 || day.stops[i] !== null || now - startedAt < GUARD_MS) return
  advance(Math.max(now, lastFrame))
  // 回している間に0時を過ぎたら、新しい日の分として残す
  const today = dateKey(new Date())
  const saved = parseDay(load(DAY_KEY), today)
  const index = nearest(reels[i].position)
  const before = day.stops
  day = withStop({ date: today, stops: day.stops.map((mine, reel) => saved.stops[reel] ?? mine) }, i, stopAt(i, index))
  save(DAY_KEY, JSON.stringify(day))
  // 別のタブで先に止めてあったリールは、そちらの文字にすぐ合わせる
  if (day.stops[i] === stopAt(i, index)) reels[i].settling = { from: reels[i].position, at: lastFrame }

  const type = typeOf(day)
  if (type) {
    found = addFound(parseFound(load(FOUND_KEY) ?? JSON.stringify(found)), type.key, today)
    save(FOUND_KEY, JSON.stringify(found))
  }
  showReels()
  element('message').textContent = `${stoppedAt(i)!.letter}、${stoppedAt(i)!.trait}`
  sound(STOP_SOUNDS[before.filter((stopped) => stopped !== null).length])
  if (type) setTimeout(finish, RESULT_MS)
}

function finish() {
  spinning = false
  for (const reel of reels) reel.settling = undefined
  result.classList.add('opening')
  show()
  // 押していたボタンがなくなるので、キーボードで続けて読めるように、結果へ焦点を移す
  result.focus({ preventScroll: true })
  sound('result')
}

/** まだ回っているリールのうち、いちばん左。 */
const nextReel = () => day.stops.indexOf(null)

/** 離したときではなく、触れたときに見えている文字で止める。click はキーボードと読み上げの操作のため。 */
function onPress(button: HTMLButtonElement, press: () => void) {
  button.addEventListener('pointerdown', (event) => event.button === 0 && press())
  button.addEventListener('click', (event) => event.detail === 0 && press())
  // キーを押し続けたときに、次の文字まで続けて止めない
  button.addEventListener('keydown', (event) => event.repeat && event.preventDefault())
}
reels.forEach(({ button }, i) => onPress(button, () => {
  stop(i)
  // 止めたリールは押せなくなるので、キーボードで続けて止められるように、下のボタンへ焦点を移す
  action.focus({ preventScroll: true })
}))
// 回し始めるのは、離したときにする。触れたときに始めると、同じ操作の click まで届く
action.addEventListener('click', start)
onPress(action, () => stop(nextReel()))

// ---- 結果 ----

/** 文字と、その文字が表すこと。 */
const traitsHtml = () =>
  REELS.map((reel, i) => `<div><dt>${letterHtml(day.stops[i]!, stoppedAt(i) === reel[1])}</dt><dd>${stoppedAt(i)!.trait}</dd></div>`).join('')

/** 今の状態に合わせて、画面全体を出し直す。 */
function show() {
  const type = spinning ? undefined : typeOf(day)
  showReels()
  element('machine').classList.toggle('done', type !== undefined)
  element('controls').hidden = type !== undefined
  action.textContent = spinning ? '止める' : '回す'
  action.classList.toggle('spinning', spinning)
  element('hint').hidden = !spinning
  result.hidden = !type
  if (!type) return
  element('date').textContent = `${dateName(day.date)}のあなたは`
  element('type-name').textContent = type.name
  element('words').textContent = type.words
  element('traits').innerHTML = traitsHtml()
  const isNew = found[type.key]?.count === 1
  element('progress').innerHTML = `${isNew ? '<b>はじめて出たタイプ</b>' : ''}<span>次に回せるのは明日</span>`
  element('message').textContent = `${dateName(day.date)}のあなたは、${type.key}、${type.name}。${type.words}`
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
    ? `<strong>${type.key}</strong><b>${type.name}</b><span>${dateName(found[type.key].last)}${found[type.key].count > 1 ? `　${found[type.key].count}回` : ''}</span>`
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
  found = parseFound(load(FOUND_KEY) ?? JSON.stringify(found))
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
