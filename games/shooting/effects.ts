import { ENEMIES } from './enemies.ts'
import type { Moving, Point } from './field.ts'
import type { GameEvent } from './game.ts'

/** 飛び散る火花。life は 1 から 0 へ減る。 */
export type Spark = Moving & { size: number; life: number; color: string }
/** 広がる輪。 */
export type Wave = Point & { life: number; reach: number; color: string }

export type Effects = { sparks: Spark[]; waves: Wave[] }

export const createEffects = (): Effects => ({ sparks: [], waves: [] })

/** 一度に多くの敵を倒しても、重くならないようにする。 */
export const MAX_SPARKS = 240

export function addEffects(effects: Effects, event: GameEvent, random: () => number) {
  const { x, y } = event
  if (event.type === 'kill') {
    const { radius } = ENEMIES[event.kind]
    const color = event.kind === 'boss' ? '#ffd27a' : '#ffb06b'
    burst(effects, { x, y }, Math.round(radius * 0.6), radius * 7, color, random)
    effects.waves.push({ x, y, life: 1, reach: radius * 2, color })
  } else if (event.type === 'hurt') {
    burst(effects, { x, y }, 24, 200, '#8fd3ff', random)
    effects.waves.push({ x, y, life: 1, reach: 90, color: '#8fd3ff' })
  } else if (event.type === 'bombed') {
    effects.waves.push({ x, y, life: 1, reach: 700, color: '#8fd3ff' })
  } else if (event.type === 'power' || event.type === 'bomb') {
    effects.waves.push({ x, y, life: 1, reach: 44, color: '#a8f0c0' })
  }
}

function burst(effects: Effects, { x, y }: Point, count: number, speed: number, color: string, random: () => number) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const v = speed * (0.3 + random() * 0.7)
    effects.sparks.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, size: 2 + random() * 3, life: 1, color })
  }
  effects.sparks.splice(0, effects.sparks.length - MAX_SPARKS)
}

export function advanceEffects(effects: Effects, seconds: number) {
  for (const spark of effects.sparks) {
    spark.x += spark.vx * seconds
    spark.y += spark.vy * seconds
    spark.life -= seconds / 0.6
  }
  for (const wave of effects.waves) wave.life -= seconds / 0.5
  effects.sparks = effects.sparks.filter(({ life }) => life > 0)
  effects.waves = effects.waves.filter(({ life }) => life > 0)
}
