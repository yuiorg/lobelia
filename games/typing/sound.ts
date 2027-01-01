import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** perfect は、1回もまちがえずにお題を打ち切ったとき。 */
export type Sound = 'hit' | 'miss' | 'clear' | 'perfect' | 'finish'

export const NOTES: Record<Sound, readonly Note[]> = {
  // 続けて何度も鳴るので、短く小さくする
  hit: [{ frequency: 620, to: 480, seconds: 0.035 }],
  miss: [{ frequency: 190, to: 150, seconds: 0.12, type: 'square' }],
  clear: [{ frequency: 659, seconds: 0.12 }],
  perfect: [
    { frequency: 659, seconds: 0.07 },
    { frequency: 988, at: 0.06, seconds: 0.14 },
  ],
  finish: [
    { frequency: 784, seconds: 0.16 },
    { frequency: 523, at: 0.16, seconds: 0.4 },
  ],
}

export const playSound = (sound: Sound) => playNotes(NOTES[sound], true)
