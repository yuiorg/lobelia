import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'add' | 'remove' | 'cross' | 'arrive' | 'hit'

const NOTES: Record<Sound, readonly Note[]> = {
  // 鉛筆で線を引く
  add: [{ frequency: 520, to: 780, seconds: 0.12 }],
  remove: [{ frequency: 620, to: 390, seconds: 0.12 }],
  // 横線を渡る
  cross: [{ frequency: 660, to: 740, seconds: 0.09 }],
  arrive: [
    { frequency: 587, seconds: 0.12 },
    { frequency: 440, at: 0.1, seconds: 0.3 },
  ],
  hit: [
    { frequency: 587, seconds: 0.14 },
    { frequency: 740, at: 0.11, seconds: 0.14 },
    { frequency: 880, at: 0.22, seconds: 0.14 },
    { frequency: 1175, at: 0.33, seconds: 0.7 },
  ],
}

export const notesFor = (sound: Sound) => NOTES[sound]
export const playSound = (sound: Sound) => playNotes(notesFor(sound), true)
