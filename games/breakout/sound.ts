import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'
import { isMilestone } from './combo.ts'
import type { GameEvent } from './events.ts'

/** 得点の高い段ほど、高い音にする（ドレミソラド）。 */
const BREAK_FREQUENCIES = [523, 587, 659, 784, 880, 1047]

type FixedEvent = Exclude<GameEvent['type'], 'break' | 'combo'>

const NOTES: Record<FixedEvent, Note[]> = {
  launch: [{ frequency: 330, to: 660, seconds: 0.12 }],
  bounce: [{ frequency: 262, seconds: 0.08 }],
  wall: [{ frequency: 196, seconds: 0.08 }],
  floor: [{ frequency: 262, to: 523, seconds: 0.14 }],
  blast: [{ frequency: 220, to: 70, seconds: 0.22, type: 'triangle' }],
  defeat: [
    { frequency: 440, to: 880, seconds: 0.12 },
    { frequency: 1175, at: 0.1, seconds: 0.18 },
  ],
  shrink: [{ frequency: 440, to: 196, seconds: 0.22 }],
  catch: [
    { frequency: 659, seconds: 0.09 },
    { frequency: 988, at: 0.08, seconds: 0.16 },
  ],
  lost: [{ frequency: 330, to: 110, seconds: 0.35 }],
  over: [
    { frequency: 392, seconds: 0.2 },
    { frequency: 330, at: 0.18, seconds: 0.2 },
    { frequency: 220, at: 0.36, seconds: 0.5 },
  ],
  cleared: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.3 },
  ],
  completed: [
    { frequency: 523, at: 0.1, seconds: 0.14 },
    { frequency: 659, at: 0.22, seconds: 0.14 },
    { frequency: 784, at: 0.34, seconds: 0.14 },
    { frequency: 1047, at: 0.46, seconds: 0.6 },
  ],
}

/** コンボが増えるたびに1つずつ上がる音（ドレミソラの並び）。最後まで上がったら、そこで止まる。 */
const COMBO_FREQUENCIES = [784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637]

/** ブロックの音のすぐあとに重ねる。5 の倍数では、駆け上がる音にする。 */
function comboNotes(combo: number): Note[] {
  const top = Math.min(combo - 2, COMBO_FREQUENCIES.length - 1)
  if (!isMilestone(combo)) return [{ frequency: COMBO_FREQUENCIES[top], at: 0.05, seconds: 0.12 }]
  return [0, 1, 2, 3].map((i) => ({
    frequency: COMBO_FREQUENCIES[Math.min(top + i, COMBO_FREQUENCIES.length - 1)],
    at: 0.05 + i * 0.06,
    seconds: i === 3 ? 0.25 : 0.08,
  }))
}

/** 残ったボールが count 個目の得点に変わった音。1個ごとに高くなる。 */
export function bonusNotes(count: number): Note[] {
  const index = Math.min(count, COMBO_FREQUENCIES.length) - 1
  return [{ frequency: COMBO_FREQUENCIES[index], to: COMBO_FREQUENCIES[index] * 1.5, seconds: 0.16 }]
}

export function playBonus(count: number) {
  playNotes(bonusNotes(count))
}

export function notesFor(event: GameEvent): Note[] {
  if (event.type === 'combo') return comboNotes(event.combo)
  if (event.type !== 'break') return NOTES[event.type]
  const index = Math.min(event.block.score / 10, BREAK_FREQUENCIES.length) - 1
  return [{ frequency: BREAK_FREQUENCIES[index], seconds: 0.1, type: 'square' }]
}

export function playSound(event: GameEvent) {
  // 発射は操作の直後なので、音が止まっていてもすぐ動き出す
  playNotes(notesFor(event), event.type === 'launch')
}
