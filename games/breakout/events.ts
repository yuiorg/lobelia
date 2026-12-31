import { bouncedOnPaddle } from './ball.ts'
import type { Block } from './blocks.ts'
import type { Enemy } from './enemy.ts'
import type { Game } from './game.ts'

/** 音や演出を付けるきっかけ。 */
export type GameEvent =
  | { type: 'break'; block: Block }
  | { type: 'defeat'; enemy: Enemy }
  | { type: 'combo'; combo: number }
  | { type: 'launch' | 'bounce' | 'wall' | 'catch' | 'shrink' | 'lost' | 'over' | 'cleared' | 'completed' }

/** 1回進める前と後を比べて、その間に起きたことを取り出す。 */
export function eventsBetween(before: Game, after: Game): GameEvent[] {
  if (before.phase === 'ready' && after.phase === 'playing') return [{ type: 'launch' }]
  if (before.phase !== 'playing') return []

  const events: GameEvent[] = before.blocks
    .filter((block) => !after.blocks.includes(block))
    .map((block) => ({ type: 'break', block }))
  if (before.enemy && !after.enemy) events.push({ type: 'defeat', enemy: before.enemy })
  if (after.combo > before.combo && after.combo >= 2) events.push({ type: 'combo', combo: after.combo })
  if (bouncedOnPaddle(before.ball, after.ball)) events.push({ type: 'bounce' })
  else if (events.length === 0 && after.walls.length > 0 && bouncedInMidair(before, after)) events.push({ type: 'wall' })
  // 伸びている秒数が増えるのは、アイテムを取ったときだけ
  if (after.wideSeconds > before.wideSeconds) events.push({ type: 'catch' })
  // 縮んでいる秒数が増えるのは、敵の弾に当たったときだけ
  if (after.narrowSeconds > before.narrowSeconds) events.push({ type: 'shrink' })
  if (after.phase === 'ready') events.push({ type: 'lost' })
  else if (after.phase !== 'playing') events.push({ type: after.phase })
  return events
}

/** 上下の向きが変わったか。画面の上の端で跳ね返ったときは除く。 */
function bouncedInMidair({ ball: before }: Game, { ball: after }: Game): boolean {
  return Math.sign(before.vy) !== Math.sign(after.vy) && after.y > 60
}
