import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'roll' | 'step' | 'good' | 'bad' | 'swap' | 'pit' | 'won' | 'lost'

/** サイコロが止まるまで、カラカラと鳴る。 */
const RATTLE = [520, 430, 560, 470, 390]

export const NOTES: Record<Sound, readonly Note[]> = {
  roll: RATTLE.map((frequency, i) => ({ frequency, to: frequency * 0.7, at: i * 0.1, seconds: 0.07 })),
  step: [{ frequency: 480, to: 620, seconds: 0.08 }],
  good: [
    { frequency: 659, seconds: 0.1 },
    { frequency: 880, at: 0.1, seconds: 0.2 },
  ],
  bad: [
    { frequency: 349, seconds: 0.12 },
    { frequency: 277, at: 0.12, seconds: 0.22 },
  ],
  swap: [
    { frequency: 392, to: 784, seconds: 0.18 },
    { frequency: 784, to: 392, at: 0.2, seconds: 0.2 },
  ],
  pit: [{ frequency: 700, to: 150, seconds: 0.55 }],
  won: [523, 659, 784, 1047].map((frequency, i) => ({ frequency, at: i * 0.12, seconds: i === 3 ? 0.6 : 0.14 })),
  lost: [392, 330, 262].map((frequency, i) => ({ frequency, at: i * 0.16, seconds: i === 2 ? 0.5 : 0.18 })),
}

export const playSound = (sound: Sound) => playNotes(NOTES[sound])
