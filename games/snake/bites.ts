import type { Cell } from './snake.ts'

/** 食べたときの演出。食べたマスから、かけらと得点が出て消える。 */
export type Bite = { cell: Cell; /** 食べてからの秒数。 */ age: number }

export const BITE_SECONDS = 0.6

const CRUMB_COUNT = 8

/** 時間を進め、終わった演出を取り除く。 */
export function advanceBites(bites: readonly Bite[], seconds: number): Bite[] {
  return bites.map((bite) => ({ ...bite, age: bite.age + seconds })).filter((bite) => bite.age < BITE_SECONDS)
}

/** 演出の進み具合。食べた瞬間が 0、消えるときが 1。 */
export function progressOf(bite: Bite): number {
  return bite.age / BITE_SECONDS
}

/** かけらの、食べたマスの中央からのずれ（マスの大きさが1）と大きさの割合。 */
export function crumbsOf(bite: Bite): { dx: number; dy: number; size: number }[] {
  const progress = progressOf(bite)
  // 勢いよく飛び出し、だんだん遅くなる
  const distance = 0.4 + 1.2 * (1 - (1 - progress) ** 2)
  return Array.from({ length: CRUMB_COUNT }, (_, i) => {
    const angle = ((i + 0.5) / CRUMB_COUNT) * Math.PI * 2
    return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance, size: 1 - progress }
  })
}
