import type { Speed } from './score.ts'
import type { Stage } from './stages.ts'

/** 難しさが違うので、最高得点は速さと面の組み合わせごとに分ける。 */
export function bestKey(speed: Speed, stage: Stage): string {
  return `snake-best-${speed}-${stage}`
}

/** 保存した文字列を最高得点に戻す。なかったり壊れていたりしたら 0 にする。 */
export function parseBest(saved: string | null): number {
  const value = Number(saved)
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}
