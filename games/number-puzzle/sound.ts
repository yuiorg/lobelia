import { playNotes } from '../../src/sound.ts'
import type { Note } from '../../src/sound.ts'

/** 1回の操作で鳴らす音。value は、合わさってできた中でいちばん大きい数字。 */
export type SoundEvent = { type: 'move' } | { type: 'merge'; value: number } | { type: 'reached' } | { type: 'over' } | { type: 'ranked' } | { type: 'record' }

/** 大きい数字ができるほど、高い音にする（4、8、16 … の順に、ドレミソラを2回とド）。 */
const MERGE_FREQUENCIES = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047]

/** 数字が滑り終わるまでの秒数。合わさる音は、それに合わせて鳴らす。 */
const SLIDE_SECONDS = 0.1

/** 達成と終わりの知らせが出るころに鳴らす。 */
const PANEL_SECONDS = 0.3

const NOTES: Record<Exclude<SoundEvent['type'], 'merge'>, Note[]> = {
  move: [{ frequency: 220, seconds: 0.07 }],
  reached: [
    { frequency: 523, at: PANEL_SECONDS, seconds: 0.14 },
    { frequency: 659, at: PANEL_SECONDS + 0.12, seconds: 0.14 },
    { frequency: 784, at: PANEL_SECONDS + 0.24, seconds: 0.14 },
    { frequency: 1047, at: PANEL_SECONDS + 0.36, seconds: 0.6 },
  ],
  over: [
    { frequency: 392, at: PANEL_SECONDS, seconds: 0.2 },
    { frequency: 330, at: PANEL_SECONDS + 0.18, seconds: 0.2 },
    { frequency: 220, at: PANEL_SECONDS + 0.36, seconds: 0.5 },
  ],
  // 結果の画面で、3位までに入ったときと、1位になったとき
  ranked: [
    { frequency: 659, seconds: 0.12 },
    { frequency: 880, at: 0.12, seconds: 0.35 },
  ],
  record: [
    { frequency: 659, seconds: 0.1 },
    { frequency: 659, at: 0.12, seconds: 0.1 },
    { frequency: 784, at: 0.24, seconds: 0.14 },
    { frequency: 1047, at: 0.4, seconds: 0.6 },
  ],
}

export function notesFor(event: SoundEvent): Note[] {
  if (event.type !== 'merge') return NOTES[event.type]
  const frequency = MERGE_FREQUENCIES[Math.min(Math.log2(event.value) - 1, MERGE_FREQUENCIES.length) - 1]
  return [
    { frequency, at: SLIDE_SECONDS, seconds: 0.07 },
    { frequency: frequency * 1.5, at: SLIDE_SECONDS + 0.05, seconds: 0.1 },
  ]
}

export function playSound(event: SoundEvent) {
  // どれも操作の直後なので、音が止まっていてもすぐ動き出す
  playNotes(notesFor(event), true)
}
