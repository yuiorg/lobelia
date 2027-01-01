import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** ready は始まる前の合図、flash は数字が1つ出たとき。 */
export type Sound = 'ready' | 'flash' | 'key' | 'right' | 'miss' | 'joker' | 'finish' | 'best'

export const NOTES: Record<Sound, readonly Note[]> = {
  ready: [{ frequency: 440, seconds: 0.09 }],
  flash: [{ frequency: 880, seconds: 0.06 }],
  key: [{ frequency: 620, to: 480, seconds: 0.035 }],
  right: [
    { frequency: 659, seconds: 0.07 },
    { frequency: 988, at: 0.06, seconds: 0.14 },
  ],
  miss: [{ frequency: 190, to: 150, seconds: 0.25, type: 'square' }],
  joker: [
    { frequency: 523, seconds: 0.07 },
    { frequency: 698, at: 0.06, seconds: 0.07 },
    { frequency: 880, at: 0.12, seconds: 0.16 },
  ],
  finish: [
    { frequency: 784, seconds: 0.16 },
    { frequency: 523, at: 0.16, seconds: 0.4 },
  ],
  best: [
    { frequency: 523, seconds: 0.14 },
    { frequency: 659, at: 0.12, seconds: 0.14 },
    { frequency: 784, at: 0.24, seconds: 0.14 },
    { frequency: 1047, at: 0.36, seconds: 0.6 },
  ],
}

/** 数字は操作から時間がたって出るので、止まっている音を動かすのは、操作の直後に鳴らす音だけにする。 */
export const playSound = (sound: Sound) => playNotes(NOTES[sound], sound !== 'ready' && sound !== 'flash')
