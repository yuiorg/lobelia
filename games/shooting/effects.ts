import { ENEMIES } from './enemies.ts'
import type { Moving, Point } from './field.ts'
import type { GameEvent } from './game.ts'

/** 飛び散る火花。life は 1 から 0 へ減る。 */
export type Spark = Moving & { size: number; life: number; color: string; /** 消えるまでの秒数。 */ seconds: number }
/** 広がる輪。 */
export type Wave = Point & { life: number; reach: number; color: string; /** 消えるまでの秒数。 */ seconds: number }

/** flash: 画面全体の光。bomb: 使ったボムの絵と言葉。どちらも life は 1 から 0 へ減る。 */
export type Effects = { sparks: Spark[]; waves: Wave[]; flash: number; bomb: (Point & { life: number }) | null }

export const createEffects = (): Effects => ({ sparks: [], waves: [], flash: 0, bomb: null })

/** ボムが使われた瞬間に、ゲームを止めて見せる秒数。 */
export const BOMB_HOLD_SECONDS = 0.45
/** 使ったボムの絵と言葉を出しておく秒数。 */
const BOMB_SIGN_SECONDS = 1.3
const FLASH_SECONDS = 0.5

/** 使ったボムの絵と言葉を出す。動きを減らす設定でも出す。 */
export function showBomb(effects: Effects, { x, y }: Point) {
  effects.bomb = { x, y, life: 1 }
}

/** 一度に多くの敵を倒しても、重くならないようにする。 */
export const MAX_SPARKS = 240

export function addEffects(effects: Effects, event: GameEvent, random: () => number) {
  const { x, y } = event
  if (event.type === 'kill') {
    if (event.kind === 'boss') return explode(effects, event, random)
    const { radius } = ENEMIES[event.kind]
    const color = '#ffb06b'
    burst(effects, { x, y }, Math.round(radius * 0.6), radius * 7, color, random)
    effects.waves.push({ x, y, life: 1, reach: radius * 2, color, seconds: 0.5 })
  } else if (event.type === 'hurt') {
    burst(effects, { x, y }, 24, 200, '#8fd3ff', random)
    effects.waves.push({ x, y, life: 1, reach: 90, color: '#8fd3ff', seconds: 0.5 })
  } else if (event.type === 'bombed') {
    effects.flash = 1
    for (const [reach, seconds] of [[260, 0.7], [520, 0.9], [800, 1.1]]) {
      effects.waves.push({ x, y, life: 1, reach, color: '#8fd3ff', seconds })
    }
    // 消えた弾を、その場で弾けさせる
    for (const bullet of event.bullets) burst(effects, bullet, 3, 90, '#ffd9e0', random)
    burst(effects, { x, y }, 40, 420, '#8fd3ff', random, 0.9)
  } else if (event.type === 'beaten') {
    effects.waves.push({ x, y, life: 1, reach: 130, color: '#ffffff', seconds: 0.8 })
  } else if (event.type === 'blast') {
    burst(effects, { x, y }, 12, 170, '#ffb06b', random)
    effects.waves.push({ x, y, life: 1, reach: 34, color: '#ffe3a1', seconds: 0.4 })
  } else if (event.type === 'power' || event.type === 'bomb') {
    effects.waves.push({ x, y, life: 1, reach: 44, color: '#a8f0c0', seconds: 0.5 })
  }
}

/** ボスの最後の爆発。火花と輪が、ゆっくり大きく広がる。 */
function explode(effects: Effects, { x, y }: Point, random: () => number) {
  for (const [color, speed] of [['#ffd27a', 420], ['#ff8a6b', 260], ['#ffffff', 140]] as const) {
    burst(effects, { x, y }, 50, speed, color, random, 1.8)
  }
  for (const [reach, seconds] of [[160, 0.9], [300, 1.4], [460, 2]]) {
    effects.waves.push({ x, y, life: 1, reach, color: '#ffd27a', seconds })
  }
}

function burst(effects: Effects, { x, y }: Point, count: number, speed: number, color: string, random: () => number, seconds = 0.6) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const v = speed * (0.3 + random() * 0.7)
    effects.sparks.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, size: 2 + random() * 3, life: 1, color, seconds })
  }
  effects.sparks.splice(0, effects.sparks.length - MAX_SPARKS)
}

export function advanceEffects(effects: Effects, seconds: number) {
  for (const spark of effects.sparks) {
    spark.x += spark.vx * seconds
    spark.y += spark.vy * seconds
    spark.life -= seconds / spark.seconds
  }
  for (const wave of effects.waves) wave.life -= seconds / wave.seconds
  effects.flash = Math.max(effects.flash - seconds / FLASH_SECONDS, 0)
  if (effects.bomb) {
    effects.bomb.life -= seconds / BOMB_SIGN_SECONDS
    if (effects.bomb.life <= 0) effects.bomb = null
  }
  effects.sparks = effects.sparks.filter(({ life }) => life > 0)
  effects.waves = effects.waves.filter(({ life }) => life > 0)
}
