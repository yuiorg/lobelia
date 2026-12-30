import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'
import type { BattleEvent } from './battle.ts'

/** strike は敵に、hurt は自分に当たったとき。block は守りで防ぎきったとき。 */
export type Sound = 'strike' | 'hurt' | 'block' | 'guard' | 'heal' | 'good' | 'bad' | 'poison' | 'pick' | 'win' | 'clear' | 'lost'

export const NOTES: Record<Sound, readonly Note[]> = {
  strike: [
    { frequency: 520, to: 180, seconds: 0.09 },
    { frequency: 220, to: 120, at: 0.03, seconds: 0.1, type: 'square' },
  ],
  hurt: [{ frequency: 200, to: 90, seconds: 0.18, type: 'square' }],
  block: [{ frequency: 880, to: 700, seconds: 0.07 }],
  guard: [
    { frequency: 330, seconds: 0.07 },
    { frequency: 440, at: 0.06, seconds: 0.1 },
  ],
  heal: [
    { frequency: 523, seconds: 0.1 },
    { frequency: 784, at: 0.08, seconds: 0.18 },
  ],
  good: [
    { frequency: 440, seconds: 0.08 },
    { frequency: 660, at: 0.07, seconds: 0.14 },
  ],
  bad: [
    { frequency: 440, seconds: 0.08 },
    { frequency: 330, at: 0.07, seconds: 0.14 },
  ],
  poison: [{ frequency: 300, to: 420, seconds: 0.12 }],
  pick: [
    { frequency: 587, seconds: 0.07 },
    { frequency: 880, at: 0.06, seconds: 0.12 },
  ],
  win: [
    { frequency: 523, at: 0.1, seconds: 0.12 },
    { frequency: 659, at: 0.2, seconds: 0.12 },
    { frequency: 784, at: 0.3, seconds: 0.3 },
  ],
  clear: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
  lost: [
    { frequency: 392, at: 0.2, seconds: 0.18 },
    { frequency: 330, at: 0.36, seconds: 0.18 },
    { frequency: 262, at: 0.52, seconds: 0.5 },
  ],
}

export function soundOf({ type, who, amount }: BattleEvent): Sound {
  if (type !== 'hit') return type
  if (amount === 0) return 'block'
  return who === 'enemy' ? 'strike' : 'hurt'
}

export const playSound = (sound: Sound, startingUp: boolean) => playNotes(NOTES[sound], startingUp)
