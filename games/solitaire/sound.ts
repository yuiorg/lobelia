import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** 1回の操作で鳴らす音。joker はジョーカーを使ったとき、home は組札に重ねたときで、rank は重ねたカードの数字。 */
export type SoundEvent = { type: 'draw' } | { type: 'place' } | { type: 'joker' } | { type: 'home'; rank: number } | { type: 'cleared' }

/** AからKまで、重ねるほど高い音にする（ドレミファソラシを2回近く）。 */
const HOME_FREQUENCIES = [262, 294, 330, 349, 392, 440, 494, 523, 587, 659, 698, 784, 880]

const NOTES: Record<Exclude<SoundEvent['type'], 'home'>, Note[]> = {
  draw: [{ frequency: 440, to: 330, seconds: 0.06 }],
  place: [{ frequency: 220, seconds: 0.08 }],
  joker: [
    { frequency: 392, to: 784, seconds: 0.12 },
    { frequency: 988, at: 0.12, seconds: 0.16 },
  ],
  cleared: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
}

export function notesFor(event: SoundEvent): Note[] {
  if (event.type !== 'home') return NOTES[event.type]
  const frequency = HOME_FREQUENCIES[event.rank - 1]
  return [
    { frequency, seconds: 0.07 },
    { frequency: frequency * 1.5, at: 0.05, seconds: 0.1 },
  ]
}

export function playSound(event: SoundEvent) {
  // 操作の直後に鳴らすので、音が止まっていてもすぐ動き出す
  playNotes(notesFor(event), true)
}
