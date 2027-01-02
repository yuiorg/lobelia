import { CLEARED_SECONDS } from './game.ts'
import type { Game } from './game.ts'

/** ボスが消えてから、次の面へ飛び始めるまでの秒数。爆発の余韻を見せる。 */
const WAIT_SECONDS = 1.2

/** 次の面へ飛んでいる途中の、どこまで来たか。0 から 1 まで。飛んでいなければ 0。 */
export function travelOf({ phase, time }: Game): number {
  if (phase !== 'cleared') return 0
  return Math.min(Math.max((time - WAIT_SECONDS) / (CLEARED_SECONDS - WAIT_SECONDS), 0), 1)
}

/** 飛ぶ速さ。0 から 1 まで。途中でいちばん速くなる。 */
export const boostOf = (travel: number) => Math.sin(Math.PI * travel) ** 2
