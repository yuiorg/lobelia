import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'deal' | 'chip' | 'check' | 'fold' | 'turn' | 'won' | 'lost' | 'over'

export const NOTES: Record<Sound, readonly Note[]> = {
  /** カードをめくる */
  deal: [{ frequency: 700, to: 1000, seconds: 0.07 }],
  /** チップが当たる、カチャッという音 */
  chip: [
    { frequency: 1500, to: 1250, seconds: 0.05 },
    { frequency: 1800, to: 1450, at: 0.06, seconds: 0.07 },
  ],
  /** 台をトントンとたたく */
  check: [
    { frequency: 330, to: 240, seconds: 0.06 },
    { frequency: 330, to: 240, at: 0.1, seconds: 0.06 },
  ],
  fold: [{ frequency: 420, to: 230, seconds: 0.14 }],
  turn: [{ frequency: 660, seconds: 0.12 }],
  won: [523, 659, 784].map((frequency, i) => ({ frequency, at: i * 0.1, seconds: i === 2 ? 0.4 : 0.12 })),
  lost: [
    { frequency: 370, seconds: 0.14 },
    { frequency: 294, at: 0.14, seconds: 0.25 },
  ],
  over: [523, 659, 784, 1047].map((frequency, i) => ({ frequency, at: i * 0.12, seconds: i === 3 ? 0.6 : 0.14 })),
}

export const playSound = (sound: Sound) => playNotes(NOTES[sound])
