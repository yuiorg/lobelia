import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'cross' | 'hit' | 'miss'

const NOTES: Record<Sound, readonly Note[]> = {
  // 横線を渡る
  cross: [{ frequency: 660, to: 740, seconds: 0.09 }],
  miss: [
    { frequency: 440, seconds: 0.16 },
    { frequency: 330, at: 0.15, seconds: 0.4 },
  ],
  hit: [
    { frequency: 587, seconds: 0.14 },
    { frequency: 740, at: 0.11, seconds: 0.14 },
    { frequency: 880, at: 0.22, seconds: 0.14 },
    { frequency: 1175, at: 0.33, seconds: 0.5 },
  ],
}

export const notesFor = (sound: Sound) => NOTES[sound]
export const playSound = (sound: Sound) => playNotes(notesFor(sound), true)
