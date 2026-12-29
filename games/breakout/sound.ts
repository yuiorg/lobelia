import type { GameEvent } from './events.ts'

/** at は鳴らし始めるまでの秒数。to があれば、高さを to まで滑らかに変える。 */
type Note = { frequency: number; to?: number; at?: number; seconds: number; type?: OscillatorType }

const VOLUME = 0.12

/** 得点の高い段ほど、高い音にする（ドレミソラド）。 */
const BREAK_FREQUENCIES = [523, 587, 659, 784, 880, 1047]

const NOTES: Record<Exclude<GameEvent['type'], 'break'>, Note[]> = {
  launch: [{ frequency: 330, to: 660, seconds: 0.12 }],
  bounce: [{ frequency: 262, seconds: 0.08 }],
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

export function notesFor(event: GameEvent): Note[] {
  if (event.type !== 'break') return NOTES[event.type]
  const index = Math.min(event.block.score / 10, BREAK_FREQUENCIES.length) - 1
  return [{ frequency: BREAK_FREQUENCIES[index], seconds: 0.1, type: 'square' }]
}

let context: AudioContext | null = null

/** ブラウザは、クリックやキー操作があるまで音を鳴らさせない。操作のたびに呼び、止まっていれば動かす。 */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  // まだ許されていないときは失敗するが、次の操作でまた試すのでそのままでよい
  if (context.state !== 'running') context.resume().catch(() => {})
}

export function playSound(event: GameEvent) {
  if (!context) return
  // 止まっている間に鳴らすと、動き出したときにまとめて鳴ってしまう。発射は操作の直後ですぐ動き出すので、鳴らしてよい
  if (context.state !== 'running' && event.type !== 'launch') return
  for (const note of notesFor(event)) playNote(context, note)
}

function playNote(audio: AudioContext, { frequency, to, at = 0, seconds, type = 'triangle' }: Note) {
  const start = audio.currentTime + at
  const end = start + seconds
  const oscillator = audio.createOscillator()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, start)
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, end)

  // 急に鳴らしたり止めたりすると「プツッ」と鳴るので、音量を滑らかに変える。四角い波は大きく聞こえるので下げる
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(type === 'square' ? VOLUME / 3 : VOLUME, start + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(end)
}
