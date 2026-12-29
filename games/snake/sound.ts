import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** 音を鳴らす出来事。count は、これまでに食べたエサの数。 */
export type SoundEvent = { type: 'eat'; count: number } | { type: 'over' } | { type: 'cleared' }

/** 食べるたびに1つずつ高くする（ドレミソラドレミ）。 */
const EAT_FREQUENCIES = [523, 587, 659, 784, 880, 1047, 1175, 1319]

const OVER_NOTES: Note[] = [
  { frequency: 392, seconds: 0.2 },
  { frequency: 330, at: 0.18, seconds: 0.2 },
  { frequency: 220, at: 0.36, seconds: 0.5 },
]

const CLEARED_NOTES: Note[] = [
  { frequency: 523, at: 0.1, seconds: 0.14 },
  { frequency: 659, at: 0.22, seconds: 0.14 },
  { frequency: 784, at: 0.34, seconds: 0.14 },
  { frequency: 1047, at: 0.46, seconds: 0.6 },
]

export function notesFor(event: SoundEvent): Note[] {
  if (event.type === 'over') return OVER_NOTES
  if (event.type === 'cleared') return CLEARED_NOTES
  const frequency = EAT_FREQUENCIES[Math.min(event.count, EAT_FREQUENCIES.length) - 1]
  return [
    { frequency, seconds: 0.07 },
    { frequency: frequency * 1.5, at: 0.05, seconds: 0.1 },
  ]
}

export function playSound(event: SoundEvent) {
  playNotes(notesFor(event))
}
