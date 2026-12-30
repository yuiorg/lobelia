import type { Speed } from './score.ts'
import type { Stage } from './stages.ts'

/** 難しさが違うので、最高得点は速さと面の組み合わせごとに分ける。 */
export function bestKey(speed: Speed, stage: Stage): string {
  return `snake-best-${speed}-${stage}`
}
