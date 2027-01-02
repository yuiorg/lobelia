import { parseBest } from '../../src/best.ts'
import { setUpEnding } from '../../src/ending.ts'
import { bonusNotes, lifeBonusAt, resultAt } from '../../src/lifeBonus.ts'
import { BONUS_SPOT } from '../../src/lifeBonusView.ts'
import { recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { playNotes, unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { BEST_KEY, RECORDS_KEY, inheritRecords } from './best.ts'
import { draw } from './draw.ts'
import { addBonusSparks, addEffects, advanceEffects, createEffects } from './effects.ts'
import { FIELD, STEP } from './field.ts'
import { BONUS_PER_HELPER, BONUS_PER_LIFE, bonusValues, createGame, movePlayer, placePlayer, step } from './game.ts'
import type { GameEvent } from './game.ts'
import { messageFor, promptFor, titleDelay } from './message.ts'
import type { State } from './message.ts'
import { boostOf, travelOf } from './travel.ts'
import { keyMove } from './player.ts'
import { playSound, soundsFor } from './sound.ts'
import { STAGES } from './stages.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'

fillIcons()

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const context = canvas.getContext('2d')!
const promptButton = document.querySelector<HTMLElement>('#prompt')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!

const SOUND_KEY = 'shooting-sound'

/** 「ゲームオーバー」を見せてから、結果を出すまでの時間（ミリ秒）。 */
const OVER_MS = 1600
/** 動かしている勢いで、結果まで飛ばさないようにする時間（ミリ秒）。 */
const DEAF_MS = 700
const panel = document.querySelector<HTMLElement>('#panel')!
const ending = setUpEnding(panel, { sound: () => soundOn, deafMs: DEAF_MS })

let state: State = 'ready'

inheritRecords()
let game = createGame()
let best = parseBest(load(BEST_KEY))
/** 今のゲームを始めたときの最高得点。 */
let bestBefore = best
let effects = createEffects()
/** 終わってからの秒数。 */
let endedFor = 0
/** 星が流れた秒数。 */
let sky = 0
/** 画面の説明を、指とマウスのどちら向けにするか。最後に使ったほうに合わせる。 */
let usesTouch = window.matchMedia('(pointer: coarse)').matches

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

let soundOn = load(SOUND_KEY) !== 'off'

showSound(soundButton, soundOn)

soundButton.addEventListener('click', (event) => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
  // マウスや指で押したあとは選択を外し、スペースキーをゲームの操作に戻す。キーで押したときは detail が 0 になる
  if (event.detail > 0) soundButton.blur()
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

function setState(next: State) {
  state = next
  document.documentElement.classList.toggle('playing', state === 'playing')
}

function reset() {
  game = createGame()
  effects = createEffects()
  // 保存できないブラウザでも、開いている間の最高得点は残す
  best = Math.max(best, parseBest(load(BEST_KEY)))
  ending.close()
  bestBefore = best
  setState('ready')
}

/** 起きたことに、音と演出を付ける。 */
function react(events: readonly GameEvent[]) {
  if (events.length === 0) return
  if (soundOn) soundsFor(events).forEach(playSound)
  // 動きを減らす設定の人には、飛び散る演出を出さない
  if (!reducedMotion.matches) for (const event of events) addEffects(effects, event, Math.random)
  updateBest()
  if (game.phase === 'over' || game.phase === 'completed') {
    endedFor = 0
    setState('ended')
    showEnding()
  }
}

function bonusDetails(): [string, string][] {
  const { lives, helpers } = game
  const rows: [string, string][] = [[`残りの機体 ${lives}機`, `+${BONUS_PER_LIFE * lives}`]]
  if (helpers.length > 0) rows.push([`残りの子機 ${helpers.length}機`, `+${BONUS_PER_HELPER * helpers.length}`])
  return rows
}

function showEnding() {
  const cleared = game.phase === 'completed'
  const title = document.querySelector('#panel-title')!
  title.textContent = cleared ? '全面クリア！' : 'ゲームオーバー'
  title.classList.toggle('good', cleared)
  ending.start(titleDelay(game) * 1000 + (cleared ? resultAt(bonusValues(game).length) * 1000 : OVER_MS), {
    label: '今回の得点',
    score: game.score,
    details: cleared ? bonusDetails() : [],
    ...recordPlay(recordBook(), game.score),
    speak: (score) => `${score}点`,
  })
}

/** 全面クリアのあと、残りを得点に変えている様子。途中で押して結果が出たら、全部変え終えたことにする。 */
function bonusNow() {
  if (state !== 'ended' || game.phase !== 'completed') return null
  return lifeBonusAt(bonusValues(game), panel.hidden ? endedFor - titleDelay(game) : Infinity)
}

/** 終わったあとの演出を進め、残りの1機が得点に変わるたびに、音と火花を付ける。 */
function advanceEnding(seconds: number) {
  const before = bonusNow()
  endedFor += seconds
  const after = bonusNow()
  if (!before || !after || after.arrived === before.arrived) return
  if (soundOn) playNotes(bonusNotes(after.arrived))
  if (!reducedMotion.matches) addBonusSparks(effects, BONUS_SPOT, Math.random)
}

/** 遊んでいる間に最高得点を書き換えるので、始めたときの最高得点を渡す。 */
const recordBook = (): RecordBook => ({ key: RECORDS_KEY, oldBest: bestBefore })

function updateBest() {
  if (game.score <= best) return
  best = game.score
  // 途中で閉じても残るように、更新するたびに保存する。別のタブで出した、より高い得点は消さない
  if (best > parseBest(load(BEST_KEY))) save(BEST_KEY, String(best))
}

/** スペースキー、クリック、タップ。始める、再開する。終わったあとは、結果の画面のボタンで次へ進む。 */
function press() {
  if (state === 'paused') return setState('playing')
  if (state !== 'ready') return
  setState('playing')
  if (soundOn) playSound('start')
}

document.querySelector('#again')!.addEventListener('click', () => {
  reset()
  press()
})

function togglePause() {
  if (state === 'playing') setState('paused')
  else if (state === 'paused') setState('playing')
}

function pauseIfPlaying() {
  if (state === 'playing') setState('paused')
}

// 別の画面やタブへ移ったら、見ていない間に進まないように止める
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying()
})
setUpHelp({ onOpen: pauseIfPlaying })
setUpRecords(() => [{ book: recordBook() }], { speak: (score) => `${score}点` }, { onOpen: pauseIfPlaying })
window.addEventListener('blur', () => {
  // キーを押したまま移ると keyup が届かないので、離したことにする
  keys.clear()
  pauseIfPlaying()
})

/** 押している矢印キーと Shift キー。 */
const keys = new Set<string>()

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Shift') return void keys.add('Shift')
  if (event.key.startsWith('Arrow')) {
    // ページが動かないようにする
    event.preventDefault()
    keys.add(event.key)
    usesTouch = false
  } else if (event.key === ' ') {
    // ボタンの上では、ボタンを押す操作に任せる
    if (event.target instanceof HTMLButtonElement) return
    event.preventDefault()
    if (event.repeat) return
    usesTouch = false
    press()
  } else if ((event.key === 'p' || event.key === 'P' || event.key === 'Escape') && !event.repeat) togglePause()
})
window.addEventListener('keyup', (event) => keys.delete(event.key))

/** 機体を動かせるか。始める前にも、置きたい場所へ動かせる。 */
const canMove = () => state === 'ready' || state === 'playing'

function moveByKeys() {
  const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
  const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
  if (dx || dy) movePlayer(game, keyMove(dx, dy, keys.has('Shift'), STEP))
}

// 画面の外へ少しはみ出しても操作が続くように、window で受け取る
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !canMove()) return
  // マウスを動かしていなくても、ページを開いた直後などに届くことがある
  if (event.movementX === 0 && event.movementY === 0) return
  usesTouch = false
  const rect = canvas.getBoundingClientRect()
  placePlayer(game, {
    x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
    y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
  })
})
for (const target of [canvas, promptButton]) {
  target.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button !== 0) return
    usesTouch = false
    press()
  })
}

/** 指がこの距離（画面の px）より動いたら、タップではなく移動とみなす。 */
const TAP_DISTANCE = 10
/** 止まっているとき、指がこの距離（画面の px）だけ動いたら始める。 */
const START_DISTANCE = 24
/** 指の動きに対する、機体の動きの倍率。ブロック崩しのバーと同じ。 */
const DRAG_RATE = 1.2

/** 機体を動かしている指。2本目以降の指は無視する。 */
let finger: { id: number; startX: number; startY: number; x: number; y: number; tap: boolean; state: State } | null = null

// 機体が指で隠れないように、画面の外の余白でも操作できるようにする
window.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || finger || (event.target as Element).closest('a, button, dialog')) return
  usesTouch = true
  const { pointerId: id, clientX: x, clientY: y } = event
  finger = { id, startX: x, startY: y, x, y, tap: true, state }
})
window.addEventListener('pointermove', (event) => {
  if (finger?.id !== event.pointerId) return
  const { clientX: x, clientY: y } = event
  const distance = Math.hypot(x - finger.startX, y - finger.startY)
  if (distance > TAP_DISTANCE) finger.tap = false
  const scale = (FIELD.width / canvas.clientWidth) * DRAG_RATE
  // 指を置いている間に止まったときは、置き直すのを待つ
  if (distance > START_DISTANCE && finger.state === state) press()
  if (canMove()) movePlayer(game, { x: (x - finger.x) * scale, y: (y - finger.y) * scale })
  finger.x = x
  finger.y = y
})
window.addEventListener('pointerup', (event) => {
  if (finger?.id !== event.pointerId) return
  // 指を置いている間に状態が変わったときは、離しただけで次へ進まないようにする
  if (finger.tap && finger.state === state) press()
  finger = null
})
window.addEventListener('pointercancel', (event) => {
  if (finger?.id === event.pointerId) finger = null
})

// 2本の指で操作している間に、ブラウザが拡大の操作とみなして指を取り上げるのを防ぐ
const keepFingers = (event: Event) => {
  if (state === 'playing' && event.cancelable) event.preventDefault()
}
window.addEventListener('touchmove', keepFingers, { passive: false })
window.addEventListener('gesturestart', keepFingers, { passive: false })

/** 高解像度の画面でもぼやけないように、表示の大きさに合わせて描く。 */
function resize() {
  const scale = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * scale)
  canvas.height = Math.round(canvas.clientHeight * scale)
}

/** 画面は絵で伝えるので、画面を読み上げる人のために、同じことを文でも持たせる。 */
function describe(): string {
  const { score, stage, lives, bombLevel, shield, helpers, phase } = game
  const now =
    state === 'ready' ? '開始待ち'
    : state === 'paused' ? '一時停止中'
    : phase === 'over' ? 'ゲームオーバー'
    : phase === 'completed' ? '全面クリア'
    : phase === 'cleared' ? `${stage + 2}面へ移動中`
    : game.boss ? 'ボスと対戦中'
    : 'プレイ中'
  return `シューティングの画面。${now}、${stage + 1} / ${STAGES.length} 面、得点 ${score}、最高 ${best}、残り ${lives}、ボムの強さ ${bombLevel}、子機 ${helpers.length}${shield ? '、バリアあり' : ''}`
}

/**
 * 指で遊んでいて、指を離している間は時間を止める。
 * 指を置き直す余裕を作る。
 */
const isWaitingForFinger = () => state === 'playing' && game.phase === 'playing' && usesTouch && !finger

/** 次にする操作を、ブロック崩しと同じように、画面の下にボタンの形で出す。 */
function showPrompt() {
  const text = promptFor(state, usesTouch, isWaitingForFinger())
  // 消えるときは、薄くなる間も同じ文を残す
  if (text && promptButton.textContent !== text) promptButton.textContent = text
  promptButton.classList.toggle('shown', text !== '')
  if (text) promptButton.classList.toggle('slide', usesTouch && state !== 'paused')
}

let previous = performance.now()
/** まだ進めていない秒数。 */
let rest = 0

function frame(now: number) {
  // 端末が重くなったときや戻ってきたときに一気に進まないよう、1回に進める時間を抑える
  let seconds = Math.min(Math.max((now - previous) / 1000, 0), 0.05)
  previous = now
  // 60Hzの画面でのわずかなずれは無視し、1回の描画でちょうど1回ずつ進めて、動きをなめらかにする
  if (Math.abs(seconds - STEP) < 0.002) seconds = STEP
  if (canMove() && !isWaitingForFinger()) {
    rest += seconds
    while (canMove() && rest >= STEP - 1e-9) {
      rest -= STEP
      moveByKeys()
      if (state === 'playing') react(step(game))
    }
  }
  if (state === 'ended') advanceEnding(seconds)
  if (state !== 'paused') {
    // 次の面へ飛ぶ間は、景色も速く流す
    if (!reducedMotion.matches) sky += seconds * (1 + 7 * boostOf(travelOf(game)))
    advanceEffects(effects, seconds)
  }
  draw(context, { game, best, bestBefore, bonus: bonusNow(), effects, sky, still: reducedMotion.matches, message: messageFor(state, game, endedFor) })
  const description = describe()
  if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description)
  showPrompt()
  requestAnimationFrame(frame)
}

setState('ready')
new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
