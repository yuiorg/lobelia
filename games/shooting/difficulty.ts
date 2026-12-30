import type { Pattern } from './pattern.ts'

/**
 * 難しさ。敵の並び方は同じで、弾の速さと数、撃つ間隔、残りの数が変わる。
 * speed: 弾の速さの倍率、interval: 撃つ間隔の倍率、extraFan: 扇形に足す弾の数、density: 輪と渦の弾の数の倍率
 */
export const DIFFICULTIES = {
  easy: { lives: 5, speed: 0.75, interval: 1.5, extraFan: 0, density: 0.8 },
  normal: { lives: 3, speed: 1, interval: 1, extraFan: 0, density: 1 },
  hard: { lives: 3, speed: 1.2, interval: 0.7, extraFan: 2, density: 1.4 },
}

export type Difficulty = keyof typeof DIFFICULTIES

/** 撃ち方を、難しさに合わせて変える。 */
export function adjust(pattern: Pattern, difficulty: Difficulty): Pattern {
  const { speed, interval, extraFan, density } = DIFFICULTIES[difficulty]
  return {
    ...pattern,
    // 1発だけのねらい撃ちは、増やさない
    count: pattern.shape !== 'fan' ? Math.round(pattern.count * density) : pattern.count + (pattern.count > 1 ? extraFan : 0),
    every: pattern.every * interval,
    speed: pattern.speed * speed,
  }
}

/** 最高得点を保存する名前。難しさごとに分ける。 */
export function bestKey(difficulty: Difficulty): string {
  return `shooting-best-${difficulty}`
}
