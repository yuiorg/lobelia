import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** push は荷物を押したとき、goal は置き場に入れたとき。ただ歩くときは鳴らさない。 */
export type SoundEvent = 'push' | 'goal' | 'cleared'

export const NOTES: Record<SoundEvent, readonly Note[]> = {
  push: [{ frequency: 220, to: 175, seconds: 0.08 }],
  goal: [
    { frequency: 523, at: 0.05, seconds: 0.07 },
    { frequency: 784, at: 0.1, seconds: 0.1 },
  ],
  cleared: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
}

export function playSound(event: SoundEvent) {
  // 操作の直後に鳴らすので、音が止まっていてもすぐ動き出す
  playNotes(NOTES[event], true)
}
