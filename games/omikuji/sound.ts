import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'shake' | 'open' | 'best'

const NOTES: Record<Sound, readonly Note[]> = {
  // 筒の中で棒がカラカラ鳴る
  shake: [0, 0.13, 0.26, 0.39, 0.52, 0.65].map((at, i) => ({ frequency: i % 2 ? 620 : 760, to: 420, at, seconds: 0.07 })),
  open: [
    { frequency: 587, seconds: 0.14 },
    { frequency: 880, at: 0.12, seconds: 0.5 },
  ],
  best: [
    { frequency: 587, seconds: 0.14 },
    { frequency: 740, at: 0.11, seconds: 0.14 },
    { frequency: 880, at: 0.22, seconds: 0.14 },
    { frequency: 1175, at: 0.33, seconds: 0.7 },
  ],
}

export const notesFor = (sound: Sound) => NOTES[sound]
export const playSound = (sound: Sound) => playNotes(notesFor(sound), true)
