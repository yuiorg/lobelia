import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

export type Sound = 'curtain' | 'found' | 'joker' | 'wrong' | 'cleared'

const NOTES: Record<Exclude<Sound, 'found'>, readonly Note[]> = {
  curtain: [{ frequency: 200, to: 320, seconds: 0.12 }],
  joker: [
    { frequency: 880, seconds: 0.08 },
    { frequency: 1109, at: 0.07, seconds: 0.08 },
    { frequency: 1319, at: 0.14, seconds: 0.2 },
  ],
  wrong: [
    { frequency: 392, seconds: 0.2 },
    { frequency: 330, at: 0.18, seconds: 0.2 },
    { frequency: 220, at: 0.36, seconds: 0.5 },
  ],
  cleared: [
    { frequency: 523, seconds: 0.14 },
    { frequency: 659, at: 0.12, seconds: 0.14 },
    { frequency: 784, at: 0.24, seconds: 0.14 },
    { frequency: 1047, at: 0.36, seconds: 0.6 },
  ],
}

/** ドレミソラの順に上がり、10人ごとに元の高さへ戻る。 */
export const FOUND_FREQUENCIES = [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319]

/** score は、見つけた数。続けて当てるほど高い音になる。 */
export function notesFor(sound: Sound, score = 1): readonly Note[] {
  if (sound !== 'found') return NOTES[sound]
  const frequency = FOUND_FREQUENCIES[(score - 1) % FOUND_FREQUENCIES.length]
  return [
    { frequency, seconds: 0.08 },
    { frequency: frequency * 1.5, at: 0.07, seconds: 0.16 },
  ]
}

export const playSound = (sound: Sound, score?: number) => playNotes(notesFor(sound, score), true)
