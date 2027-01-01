import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export const STOP_SOUNDS = ['stop0', 'stop1', 'stop2', 'stop3', 'stop4', 'stop5'] as const
export type Sound = 'start' | 'result' | (typeof STOP_SOUNDS)[number]

/** ばねのおもちゃが止まるような、短く弾む音。止めるたびに高くなる。 */
const stop = (frequency: number): readonly Note[] => [
  { frequency: frequency / 2, to: frequency, seconds: 0.07 },
  { frequency, at: 0.07, seconds: 0.22 },
]

const NOTES: Record<Sound, readonly Note[]> = {
  // ぜんまいを巻くような音
  start: [0, 0.07, 0.14, 0.21, 0.28].map((at, i) => ({ frequency: 330 + i * 70, to: 300 + i * 70, at, seconds: 0.06 })),
  stop0: stop(523),
  stop1: stop(587),
  stop2: stop(659),
  stop3: stop(698),
  stop4: stop(784),
  stop5: stop(880),
  result: [
    { frequency: 523, seconds: 0.12 },
    { frequency: 784, at: 0.1, seconds: 0.12 },
    { frequency: 659, at: 0.2, seconds: 0.12 },
    { frequency: 1047, at: 0.3, seconds: 0.55 },
  ],
}

export const SOUNDS = Object.keys(NOTES) as Sound[]
export const notesFor = (sound: Sound) => NOTES[sound]
export const playSound = (sound: Sound) => playNotes(notesFor(sound), true)
