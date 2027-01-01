import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** flash は数字が1つ出たとき。 */
export type Sound = 'flash' | 'key' | 'right' | 'miss'

export const NOTES: Record<Sound, readonly Note[]> = {
  flash: [{ frequency: 880, seconds: 0.06 }],
  key: [{ frequency: 620, to: 480, seconds: 0.035 }],
  right: [
    { frequency: 659, seconds: 0.07 },
    { frequency: 988, at: 0.06, seconds: 0.14 },
  ],
  miss: [{ frequency: 190, to: 150, seconds: 0.25, type: 'square' }],
}

/** 数字は操作から時間がたって出るので、止まっている音を動かすのは、操作の直後に鳴らす音だけにする。 */
export const playSound = (sound: Sound) => playNotes(NOTES[sound], sound !== 'flash')
