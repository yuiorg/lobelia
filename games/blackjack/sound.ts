import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'card' | 'chip' | 'blackjack' | 'win' | 'draw' | 'lose' | 'finished'

export const NOTES: Record<Sound, readonly Note[]> = {
  card: [{ frequency: 440, to: 330, seconds: 0.06 }],
  chip: [
    { frequency: 1175, seconds: 0.05 },
    { frequency: 1397, at: 0.06, seconds: 0.07 },
  ],
  blackjack: [659, 784, 988, 1319].map((frequency, i) => ({ frequency, at: i * 0.08, seconds: i === 3 ? 0.5 : 0.1 })),
  win: [
    { frequency: 659, seconds: 0.1 },
    { frequency: 880, at: 0.1, seconds: 0.25 },
  ],
  draw: [
    { frequency: 440, seconds: 0.1 },
    { frequency: 440, at: 0.13, seconds: 0.14 },
  ],
  lose: [
    { frequency: 349, seconds: 0.12 },
    { frequency: 277, at: 0.12, seconds: 0.22 },
  ],
  finished: [523, 659, 784, 1047].map((frequency, i) => ({ frequency, at: i * 0.12, seconds: i === 3 ? 0.6 : 0.14 })),
}

export const playSound = (sound: Sound) => playNotes(NOTES[sound], true)
