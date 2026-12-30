import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** place は石を置いたときで、turns は、裏返る石の置いたマスからの距離（1から6）。 */
export type SoundEvent =
  | { type: 'place'; turns: readonly number[] }
  | { type: 'pass' }
  | { type: 'won' }
  | { type: 'lost' }
  | { type: 'draw' }

/** 石が裏返り始める時刻を、1マス離れるごとに遅らせる長さ（ミリ秒）。音と動きをそろえる。 */
export const TURN_MS = 50

const NOTES: Record<Exclude<SoundEvent['type'], 'place'>, readonly Note[]> = {
  pass: [
    { frequency: 330, at: 0.5, seconds: 0.1 },
    { frequency: 262, at: 0.62, seconds: 0.14 },
  ],
  won: [
    { frequency: 523, at: 0.6, seconds: 0.14 },
    { frequency: 659, at: 0.72, seconds: 0.14 },
    { frequency: 784, at: 0.84, seconds: 0.14 },
    { frequency: 1047, at: 0.96, seconds: 0.6 },
  ],
  lost: [
    { frequency: 392, at: 0.6, seconds: 0.18 },
    { frequency: 330, at: 0.76, seconds: 0.18 },
    { frequency: 262, at: 0.92, seconds: 0.5 },
  ],
  draw: [
    { frequency: 392, at: 0.6, seconds: 0.16 },
    { frequency: 392, at: 0.78, seconds: 0.4 },
  ],
}

export function notesFor(event: SoundEvent): readonly Note[] {
  if (event.type !== 'place') return NOTES[event.type]
  // 同じ距離の石は一緒に裏返るので、音も1つにまとめる
  const distances = [...new Set(event.turns)]
  return [
    { frequency: 240, to: 180, seconds: 0.08 },
    ...distances.map((distance) => ({ frequency: 440 + distance * 60, at: (distance * TURN_MS) / 1000 + 0.05, seconds: 0.05 })),
  ]
}

export function playSound(event: SoundEvent, startingUp: boolean) {
  playNotes(notesFor(event), startingUp)
}
