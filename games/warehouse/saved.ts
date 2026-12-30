import type { Direction } from '../../src/swipe.ts'
import { createGame, replay } from './game.ts'
import type { Game } from './game.ts'
import type { Level } from './rules.ts'

const LETTERS: Record<Direction, string> = { up: 'u', down: 'd', left: 'l', right: 'r' }
const DIRECTIONS: Partial<Record<string, Direction>> = { u: 'up', d: 'down', l: 'left', r: 'right' }

/** 閉じたあとでも1手ずつ戻せるように、操作をすべて残す。1手を1文字にする。 */
export function formatMoves({ moves }: Game): string {
  return moves.map((direction) => LETTERS[direction]).join('')
}

/** 保存した操作をたどり、続きに戻す。なかったり、今の面に合わなかったりしたら、はじめからにする。 */
export function resume(level: Level, saved: string | null): Game {
  const moves = [...(saved ?? '')].map((letter) => DIRECTIONS[letter])
  const known = moves.every((direction) => direction !== undefined)
  return (known && replay(level, moves)) || createGame(level)
}
