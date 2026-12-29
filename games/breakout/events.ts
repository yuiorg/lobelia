import type { Block } from './blocks.ts'
import type { Game } from './game.ts'

/** 音や演出を付けるきっかけ。 */
export type GameEvent =
  | { type: 'break'; block: Block }
  | { type: 'launch' | 'bounce' | 'catch' | 'lost' | 'over' | 'cleared' | 'completed' }

/** 1回進める前と後を比べて、その間に起きたことを取り出す。 */
export function eventsBetween(before: Game, after: Game): GameEvent[] {
  if (before.phase === 'ready' && after.phase === 'playing') return [{ type: 'launch' }]
  if (before.phase !== 'playing') return []

  const events: GameEvent[] = before.blocks
    .filter((block) => !after.blocks.includes(block))
    .map((block) => ({ type: 'break', block }))
  // ブロックに当たっていないのに下向きから上向きへ変わるのは、バーで跳ね返したときだけ
  if (events.length === 0 && before.ball.vy > 0 && after.ball.vy < 0) events.push({ type: 'bounce' })
  // 伸びている秒数が増えるのは、アイテムを取ったときだけ
  if (after.wideSeconds > before.wideSeconds) events.push({ type: 'catch' })
  if (after.phase === 'ready') events.push({ type: 'lost' })
  else if (after.phase !== 'playing') events.push({ type: after.phase })
  return events
}
