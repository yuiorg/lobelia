import { FIELD, STEP, move } from './field.ts'
import type { Moving, Point } from './field.ts'
import type { Pattern } from './pattern.ts'

/** scout: 群れで飛ぶ、diver: 自機へ突っ込む、gunner: 止まってねらい撃つ、spinner: 全方向へ撃つ、heavy: 硬くてゆっくり、rock: 壊すと2つに割れる岩、pebble: 割れた岩のかけら、boss: 面の最後 */
export type Kind = 'scout' | 'diver' | 'gunner' | 'spinner' | 'heavy' | 'rock' | 'pebble' | 'boss'

type Spec = { hp: number; radius: number; score: number; patterns: readonly Pattern[] }

export const ENEMIES: Record<Kind, Spec> = {
  scout: { hp: 1, radius: 15, score: 100, patterns: [{ shape: 'fan', count: 1, every: 2.4, speed: 170 }] },
  diver: { hp: 3, radius: 15, score: 200, patterns: [] },
  gunner: { hp: 10, radius: 19, score: 400, patterns: [{ shape: 'fan', count: 3, every: 1.5, speed: 190 }] },
  spinner: { hp: 18, radius: 21, score: 600, patterns: [{ shape: 'ring', count: 16, every: 1.4, speed: 140 }] },
  heavy: { hp: 45, radius: 30, score: 1200, patterns: [{ shape: 'fan', count: 5, every: 1.5, speed: 170 }] },
  rock: { hp: 10, radius: 27, score: 300, patterns: [] },
  pebble: { hp: 2, radius: 13, score: 50, patterns: [] },
  // 体力と撃ち方は、面ごとに stages.ts で決める
  boss: { hp: 1, radius: 52, score: 5000, patterns: [] },
}

export type Enemy = Moving & {
  kind: Kind
  hp: number
  maxHp: number
  /** 現れてからの秒数。 */
  age: number
  /** 現れた横の位置。 */
  startX: number
  /** 揺れたり去ったりする向き。 */
  side: 1 | -1
  /** 止まる高さ。 */
  stopY: number
  patterns: readonly Pattern[]
  /** 撃ち方ごとの、次に撃つまでの秒数と、撃った回数。 */
  timers: { wait: number; turn: number }[]
  /** 弾が当たって光っている残りの秒数。 */
  flash: number
}

/** 最初の1発は、現れてから少し待って撃つ。 */
export function timersFor(patterns: readonly Pattern[], wait: number): Enemy['timers'] {
  return patterns.map((_, i) => ({ wait: wait + i * 0.4, turn: 0 }))
}

export function createEnemy(kind: Kind, x: number, side: 1 | -1, stopY: number): Enemy {
  const { hp, radius, patterns } = ENEMIES[kind]
  return {
    kind,
    x,
    y: -radius,
    // 岩とかけらは、決まった向きへまっすぐ落ちる
    vx: kind === 'rock' ? side * 22 : kind === 'pebble' ? side * 95 : 0,
    vy: kind === 'rock' ? 115 : kind === 'pebble' ? 130 : 0,
    hp,
    maxHp: hp,
    age: 0,
    startX: x,
    side,
    stopY,
    patterns,
    timers: timersFor(patterns, 1),
    flash: 0,
  }
}

/** 止まって撃つ敵が、去り始めるまでの秒数。 */
const STAY_SECONDS = 7
/** ボスが、所定の位置に着くまでの秒数。それまでは弾が効かず、撃ってもこない。 */
export const BOSS_ENTER_SECONDS = 2

export function moveEnemy(enemy: Enemy, target: Point) {
  enemy.age += STEP
  enemy.flash = Math.max(enemy.flash - STEP, 0)
  const { kind, age, startX, side, stopY } = enemy
  const top = -ENEMIES[kind].radius

  if (kind === 'scout') {
    enemy.x = startX + side * 60 * Math.sin(age * 2.2)
    enemy.y = top + 160 * age
  } else if (kind === 'rock' || kind === 'pebble') {
    move(enemy)
  } else if (kind === 'heavy') {
    enemy.y = top + 48 * age
  } else if (kind === 'boss') {
    enemy.y = arrive(top, stopY, age / BOSS_ENTER_SECONDS)
    enemy.x = startX + 125 * Math.sin(Math.max(age - BOSS_ENTER_SECONDS, 0) * 0.7)
  } else if (kind === 'diver') {
    if (age < 1.1) enemy.y = arrive(top, stopY, age / 0.7)
    else {
      // 突っ込む向きは、動き出すときに一度だけ決める
      if (enemy.vy === 0) {
        const angle = Math.atan2(Math.max(target.y - enemy.y, 80), target.x - enemy.x)
        enemy.vx = Math.cos(angle) * 340
        enemy.vy = Math.sin(angle) * 340
      }
      move(enemy)
    }
  } else if (age < STAY_SECONDS) {
    enemy.y = arrive(top, stopY, age)
  } else {
    enemy.x += side * 60 * STEP
    enemy.y -= 130 * STEP
  }
}

/** from から to へ、だんだん遅くなりながら着く。progress は 0 から 1。 */
function arrive(from: number, to: number, progress: number): number {
  return to - (to - from) * (1 - Math.min(progress, 1)) ** 2
}

/** 撃ってもよい位置と時期か。画面の下のほうからは、よけられないので撃たない。 */
export function canFire({ kind, age, y }: Enemy): boolean {
  if (kind === 'boss') return age >= BOSS_ENTER_SECONDS
  return y > 0 && y < FIELD.height * 0.55
}
