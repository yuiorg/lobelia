import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'
import type { GameEvent } from './game.ts'

/** 撃つ音はずっと鳴り続けてうるさいので、付けない。 */
export type Sound = Exclude<GameEvent['type'], 'kill'> | 'start' | 'small' | 'large' | 'finale'

export const SOUNDS: Record<Sound, Note[]> = {
  start: [
    { frequency: 392, seconds: 0.1 },
    { frequency: 587, at: 0.09, seconds: 0.18 },
  ],
  // 小さい敵は続けて倒すので、短く軽い音にする
  small: [{ frequency: 520, to: 260, seconds: 0.09, type: 'square' }],
  large: [
    { frequency: 392, to: 196, seconds: 0.22, type: 'square' },
    { frequency: 294, to: 147, at: 0.05, seconds: 0.3 },
  ],
  // ボスを倒した瞬間から、崩れて、最後に大きく爆発するまで
  beaten: [{ frequency: 988, to: 247, seconds: 0.6 }],
  blast: [{ frequency: 330, to: 165, seconds: 0.16, type: 'square' }],
  finale: [
    { frequency: 440, to: 110, seconds: 1, type: 'square' },
    { frequency: 294, to: 98, at: 0.06, seconds: 1.3 },
  ],
  // 光線が光った瞬間
  beam: [{ frequency: 740, to: 370, seconds: 0.22, type: 'square' }],
  power: [
    { frequency: 659, seconds: 0.09 },
    { frequency: 988, at: 0.08, seconds: 0.16 },
  ],
  bomb: [
    { frequency: 587, seconds: 0.09 },
    { frequency: 784, at: 0.08, seconds: 0.16 },
  ],
  life: [
    { frequency: 523, seconds: 0.09 },
    { frequency: 659, at: 0.08, seconds: 0.09 },
    { frequency: 1047, at: 0.16, seconds: 0.2 },
  ],
  shield: [
    { frequency: 440, seconds: 0.09 },
    { frequency: 880, at: 0.08, seconds: 0.18 },
  ],
  helper: [
    { frequency: 523, seconds: 0.09 },
    { frequency: 784, at: 0.08, seconds: 0.16 },
  ],
  lost: [{ frequency: 660, to: 220, seconds: 0.2 }],
  guarded: [{ frequency: 988, to: 392, seconds: 0.3 }],
  // 何秒かおきに鳴るので、短く低い音にする
  bombed: [{ frequency: 294, to: 110, seconds: 0.3 }],
  hurt: [{ frequency: 440, to: 147, seconds: 0.4 }],
  warning: [
    { frequency: 440, seconds: 0.18 },
    { frequency: 330, at: 0.22, seconds: 0.18 },
    { frequency: 440, at: 0.44, seconds: 0.18 },
    { frequency: 330, at: 0.66, seconds: 0.24 },
  ],
  change: [{ frequency: 330, to: 494, seconds: 0.2 }],
  over: [
    { frequency: 392, at: 0.3, seconds: 0.2 },
    { frequency: 330, at: 0.48, seconds: 0.2 },
    { frequency: 220, at: 0.66, seconds: 0.5 },
  ],
  // 最後の爆発が収まってから鳴らす
  cleared: [
    { frequency: 523, at: 1.2, seconds: 0.14 },
    { frequency: 659, at: 1.32, seconds: 0.14 },
    { frequency: 784, at: 1.44, seconds: 0.3 },
  ],
  completed: [
    { frequency: 523, at: 1.2, seconds: 0.14 },
    { frequency: 659, at: 1.32, seconds: 0.14 },
    { frequency: 784, at: 1.44, seconds: 0.14 },
    { frequency: 1047, at: 1.56, seconds: 0.6 },
  ],
}

/** 起きたことに合う音。同時に何機倒しても、倒した音は1つにまとめる。 */
export function soundsFor(events: readonly GameEvent[]): Sound[] {
  const sounds = events.map((event): Sound => {
    if (event.type !== 'kill') return event.type
    if (event.kind === 'boss') return 'finale'
    return ['scout', 'diver', 'pebble'].includes(event.kind) ? 'small' : 'large'
  })
  return [...new Set(sounds)].filter((sound) => sound !== 'small' || !sounds.includes('large'))
}

export function playSound(sound: Sound) {
  // 始める音は操作の直後なので、音が止まっていてもすぐ動き出す
  playNotes(SOUNDS[sound], sound === 'start')
}
