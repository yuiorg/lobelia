import type { Direction } from '../../src/swipe.ts'
import { isCleared, step } from './rules.ts'
import type { Level, State } from './rules.ts'

/** 遊んでいる面。moves は、はじめからの操作。 */
export type Game = { level: Level; moves: readonly Direction[]; state: State }

export function createGame(level: Level): Game {
  return { level, moves: [], state: level.start }
}

/** 1歩動く。動けないときと、もうクリアしているときは null。 */
export function play({ level, moves, state }: Game, direction: Direction): Game | null {
  if (isCleared(level, state)) return null
  const next = step(level, state, direction)
  return next && { level, moves: [...moves, direction], state: next }
}

/** 操作をはじめからたどる。動けない操作が混ざっていたら null。 */
export function replay(level: Level, moves: readonly Direction[]): Game | null {
  let state: State | null = level.start
  for (const direction of moves) {
    state = isCleared(level, state) ? null : step(level, state, direction)
    if (!state) return null
  }
  return { level, moves, state }
}

/** 1手戻す。まだ動いていなければ null。 */
export function undo({ level, moves }: Game): Game | null {
  return moves.length > 0 ? replay(level, moves.slice(0, -1)) : null
}
