import { ENEMIES } from './enemies.ts'
import type { Moving, Point } from './field.ts'
import type { GameEvent } from './game.ts'

/** 飛び散る火花。life は 1 から 0 へ減る。 */
export type Spark = Moving & { size: number; life: number; color: string; /** 消えるまでの秒数。 */ seconds: number }
/** 広がる輪。 */
export type Wave = Point & { life: number; reach: number; color: string; /** 消えるまでの秒数。 */ seconds: number }

/** 広がりながら消える、爆発の光。 */
export type Blast = Point & { life: number; reach: number }

/** 残りが増えたことを知らせて浮かぶ、機体の絵。life は 1 から 0 へ減る。 */
export type Gain = Point & { life: number }

export type Effects = { sparks: Spark[]; waves: Wave[]; blasts: Blast[]; gains: Gain[] }

export const createEffects = (): Effects => ({ sparks: [], waves: [], blasts: [], gains: [] })

const BLAST_SECONDS = 0.45
const GAIN_SECONDS = 1.2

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
    effects.blasts.push({ x, y, life: 1, reach: event.reach })
    // 消えた弾を、その場で弾けさせる
    for (const bullet of event.bullets) burst(effects, bullet, 3, 90, '#ffd9e0', random)
    burst(effects, { x, y }, 24, event.reach * 2.2, '#8fd3ff', random)
  } else if (event.type === 'beaten') {
    effects.waves.push({ x, y, life: 1, reach: 130, color: '#ffffff', seconds: 0.8 })
  } else if (event.type === 'blast') {
    burst(effects, { x, y }, 12, 170, '#ffb06b', random)
    effects.waves.push({ x, y, life: 1, reach: 34, color: '#ffe3a1', seconds: 0.4 })
  } else if (event.type === 'guarded') {
    // バリアの割れたかけら
    burst(effects, { x, y }, 30, 260, '#7fe9f2', random)
    effects.waves.push({ x, y, life: 1, reach: 110, color: '#7fe9f2', seconds: 0.5 })
  } else if (event.type === 'lost') {
    burst(effects, { x, y }, 16, 180, '#d9c8ff', random)
    effects.waves.push({ x, y, life: 1, reach: 40, color: '#d9c8ff', seconds: 0.4 })
  } else if (['power', 'bomb', 'shield', 'helper', 'life'].includes(event.type)) {
    effects.waves.push({ x, y, life: 1, reach: 44, color: '#a8f0c0', seconds: 0.5 })
    if (event.type === 'life') effects.gains.push({ x, y: y - 40, life: 1 })
  }
}

/** 全面クリアのあと、残りの1機が得点に変わったところの火花。 */
export function addBonusSparks(effects: Effects, at: Point, random: () => number) {
  burst(effects, at, 18, 220, '#ffd27a', random)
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
  for (const blast of effects.blasts) blast.life -= seconds / BLAST_SECONDS
  for (const gain of effects.gains) gain.life -= seconds / GAIN_SECONDS
  effects.gains = effects.gains.filter(({ life }) => life > 0)
  effects.blasts = effects.blasts.filter(({ life }) => life > 0)
  effects.sparks = effects.sparks.filter(({ life }) => life > 0)
  effects.waves = effects.waves.filter(({ life }) => life > 0)
}
