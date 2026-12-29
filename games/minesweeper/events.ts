import type { Note } from '../../src/sound.ts'
import { type Board, isCleared, isExploded } from './board.ts'

/** 1手で起きたこと。spread は、空白からつながって広く開いたとき */
export type BoardEvent = 'open' | 'spread' | 'flag' | 'unflag' | 'exploded' | 'cleared'

export const SOUNDS: Record<BoardEvent, Note[]> = {
  open: [{ frequency: 523, seconds: 0.08 }],
  spread: [{ frequency: 392, to: 784, seconds: 0.22 }],
  flag: [
    { frequency: 659, seconds: 0.06 },
    { frequency: 880, at: 0.05, seconds: 0.1 },
  ],
  unflag: [
    { frequency: 880, seconds: 0.06 },
    { frequency: 659, at: 0.05, seconds: 0.1 },
  ],
  exploded: [
    { frequency: 220, to: 55, seconds: 0.5 },
    { frequency: 165, to: 41, seconds: 0.5, type: 'square' },
  ],
  cleared: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
}

/** 1手の前と後の盤面を比べ、起きたことを1つ選ぶ。何も変わっていなければ null */
export function eventBetween(before: Board, after: Board): BoardEvent | null {
  const opened = after.cells.filter((cell, i) => cell.open && !before.cells[i].open)
  if (opened.length > 0) {
    if (isExploded(after)) return 'exploded'
    if (isCleared(after)) return 'cleared'
    return opened.some((cell) => cell.count === 0) ? 'spread' : 'open'
  }
  const changed = after.cells.find((cell, i) => cell.flagged !== before.cells[i].flagged)
  if (!changed) return null
  return changed.flagged ? 'flag' : 'unflag'
}
