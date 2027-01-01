import { dateKey, dateName } from '../../src/date.ts'
import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { addFound, nearest, parseDay, parseFound, stopAt, typeOf, withStop } from './game.ts'
import type { Day, Found } from './game.ts'
import { picture } from './pictures.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'
import { REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const startButton = element<HTMLButtonElement>('start')
const soundButton = element<HTMLButtonElement>('sound')
const result = element('result')

/** 1秒に通り過ぎる絵の数。目で追って、ねらえなくもない速さにする。 */
const SPEEDS = [6, 6.8, 7.6]
/** 動きを減らす設定の端末で、1秒に切り替わる絵の数。 */
const CALM_SPEED = 2.5
/** 止めてから、絵が真ん中に収まるまでの時間（ミリ秒）。 */
const SETTLE_MS = 220
/** 最後のリールを止めてから、結果を出すまでの時間（ミリ秒）。 */
const RESULT_MS = 800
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
 * position は、真ん中に見えている絵の番号。回っている間は増え続ける。
 * settling があれば、止めたときの位置から、決まった絵の位置まで動かす。
 */
type Reel = { button: HTMLButtonElement; strip: HTMLElement; position: number; settling?: { from: number; at: number } }

const reels: Reel[] = REELS.map(({ name, stops }) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'reel'
  // 継ぎ目が見えないように、前と後ろの絵も並べておく。style.css で、下から上へ並べる
  const around = [stops[3], ...stops, stops[0], stops[1]]
  button.innerHTML = `<span class="reel-name">${name}</span>
    <span class="window"><span class="strip">${around.map(({ id }) => picture(id)).join('')}</span></span>
    <span class="stop">止める</span>`
  element('reels').append(button)
  return { button, strip: button.querySelector<HTMLElement>('.strip')!, position: 0 }
})

const calm = matchMedia('(prefers-reduced-motion: reduce)')
let spinning = false
let lastFrame = 0

function place({ strip, position }: Reel) {
  const shown = calm.matches ? nearest(position) : position
  strip.style.setProperty('--at', String(shown % 4))
}

/** 回っているリールを now の位置まで進める。押した瞬間に見えている絵で止まるように、止める直前にも呼ぶ。 */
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

/** 止まっているリールを、止めた絵に合わせ、押せるリールだけを押せるようにする。 */
function showReels() {
  reels.forEach((reel, i) => {
    const stopped = REELS[i].stops.find(({ id }) => id === day.stops[i])
    if (stopped && !reel.settling) {
      reel.position = REELS[i].stops.indexOf(stopped as never)
      place(reel)
    }
    reel.button.disabled = !spinning || stopped !== undefined
    reel.button.classList.toggle('stopped', stopped !== undefined)
    reel.button.setAttribute('aria-label', stopped ? `${REELS[i].name}は、${stopped.name}` : `${REELS[i].name}を止める`)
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
    // 1枚ぶん行き過ぎても0より前に戻らないように、2周目から始める
    if (day.stops[i] === null) reel.position = 4 + Math.random() * 4
  })
  lastFrame = performance.now()
  show()
  reels.find(({ button }) => !button.disabled)?.button.focus({ preventScroll: true })
  element('message').textContent = '回り始めました'
  sound('start')
  requestAnimationFrame(frame)
}

function stop(i: number) {
  if (!spinning || day.stops[i] !== null) return
  const now = performance.now()
  advance(Math.max(now, lastFrame))
  // 回している間に0時を過ぎたら、新しい日の分として残す
  const today = dateKey(new Date())
  const saved = parseDay(load(DAY_KEY), today)
  const index = nearest(reels[i].position)
  const before = day.stops
  day = withStop({ date: today, stops: day.stops.map((mine, reel) => saved.stops[reel] ?? mine) }, i, stopAt(i, index))
  save(DAY_KEY, JSON.stringify(day))
  // 別のタブで先に止めてあったリールは、そちらの絵にすぐ合わせる
  if (day.stops[i] === stopAt(i, index)) reels[i].settling = { from: reels[i].position, at: lastFrame }

  const type = typeOf(day)
  if (type) {
    found = addFound(parseFound(load(FOUND_KEY) ?? JSON.stringify(found)), type.key, today)
    save(FOUND_KEY, JSON.stringify(found))
  }
  showReels()
  element('message').textContent = `${REELS[i].name}は、${REELS[i].stops.find(({ id }) => id === day.stops[i])!.name}`
  sound((['stop0', 'stop1', 'stop2'] as const)[before.filter((stopped) => stopped !== null).length])
  if (type) setTimeout(finish, RESULT_MS)
  else reels.find(({ button }) => !button.disabled)?.button.focus({ preventScroll: true })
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

reels.forEach(({ button }, i) => {
  // 離したときではなく、触れたときに見えている絵で止める。click はキーボードと読み上げの操作のため
  button.addEventListener('pointerdown', (event) => event.button === 0 && stop(i))
  button.addEventListener('click', (event) => event.detail === 0 && stop(i))
  // キーを押し続けたときに、次のリールまで続けて止めない
  button.addEventListener('keydown', (event) => event.repeat && event.preventDefault())
})
startButton.addEventListener('click', start)
startButton.addEventListener('keydown', (event) => event.repeat && event.preventDefault())

// ---- 結果 ----

/** 絵と、その絵が表すこと。 */
const traitsHtml = ({ stops }: Type) =>
  stops
    .map((id, i) => {
      const { name, stops } = REELS[i]
      const stop = stops.find((stop) => stop.id === id)!
      return `<div>${picture(stop.id)}<dt>${name}</dt><dd>${stop.trait}</dd></div>`
    })
    .join('')

/** 今の状態に合わせて、画面全体を出し直す。 */
function show() {
  const type = spinning ? undefined : typeOf(day)
  showReels()
  element('machine').classList.toggle('done', type !== undefined)
  element('controls').hidden = type !== undefined
  startButton.hidden = spinning
  element('hint').hidden = !spinning
  result.hidden = !type
  if (!type) return
  element('date').textContent = `${dateName(day.date)}のあなたは`
  element('type-name').textContent = type.name
  element('words').textContent = type.words
  element('traits').innerHTML = traitsHtml(type)
  const isNew = found[type.key]?.count === 1
  element('progress').innerHTML = `${isNew ? '<b>はじめて出たタイプ</b>' : ''}<span>次に回せるのは明日</span>`
  element('message').textContent = `${dateName(day.date)}のあなたは、${type.name}。${type.words}`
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
    ? `<div>${type.stops.map((id, i) => picture(REELS[i].stops.find((stop) => stop.id === id)!.id)).join('')}</div>
      <b>${type.name}</b><span>${dateName(found[type.key].last)}${found[type.key].count > 1 ? `　${found[type.key].count}回` : ''}</span>`
    : `<span>${Object.keys(found).length > 0 ? '絵を押すと、タイプの名前が出る' : '回すと、出たタイプがここに集まる'}</span>`
}

function renderFound() {
  found = parseFound(load(FOUND_KEY) ?? JSON.stringify(found))
  element('found-count').textContent = `出たタイプ ${Object.keys(found).length} / ${TYPES.length}`
  element('found').replaceChildren(
    ...TYPES.map((type) => {
      const item = document.createElement('li')
      if (found[type.key]) {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.first = type.stops[0]
        button.setAttribute('aria-label', type.name)
        button.innerHTML = picture(type.stops[2] as Parameters<typeof picture>[0])
        button.addEventListener('click', () => {
          for (const other of element('found').querySelectorAll('button')) other.classList.toggle('chosen', other === button)
          showFoundType(type)
        })
        item.append(button)
      } else {
        item.setAttribute('aria-hidden', 'true')
      }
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
