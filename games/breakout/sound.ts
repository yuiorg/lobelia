import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'
import type { GameEvent } from './events.ts'

/** 得点の高い段ほど、高い音にする（ドレミソラド）。 */
const BREAK_FREQUENCIES = [523, 587, 659, 784, 880, 1047]

type FixedEvent = Exclude<GameEvent['type'], 'break'>

const NOTES: Record<FixedEvent, Note[]> = {
  launch: [{ frequency: 330, to: 660, seconds: 0.12 }],
  bounce: [{ frequency: 262, seconds: 0.08 }],
  wall: [{ frequency: 196, seconds: 0.08 }],
  defeat: [
    { frequency: 440, to: 880, seconds: 0.12 },
    { frequency: 1175, at: 0.1, seconds: 0.18 },
  ],
  shrink: [{ frequency: 440, to: 196, seconds: 0.22 }],
  catch: [
    { frequency: 659, seconds: 0.09 },
    { frequency: 988, at: 0.08, seconds: 0.16 },
  ],
  lost: [{ frequency: 330, to: 110, seconds: 0.35 }],
  over: [
    { frequency: 392, seconds: 0.2 },
    { frequency: 330, at: 0.18, seconds: 0.2 },
    { frequency: 220, at: 0.36, seconds: 0.5 },
  ],
  cleared: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.3 },
  ],
  completed: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
}

export function notesFor(event: GameEvent): Note[] {
  if (event.type !== 'break') return NOTES[event.type]
  const index = Math.min(event.block.score / 10, BREAK_FREQUENCIES.length) - 1
  return [{ frequency: BREAK_FREQUENCIES[index], seconds: 0.1, type: 'square' }]
}

export function playSound(event: GameEvent) {
  // 発射は操作の直後なので、音が止まっていてもすぐ動き出す
  playNotes(notesFor(event), event.type === 'launch')
}
