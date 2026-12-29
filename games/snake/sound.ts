/** 音を鳴らす出来事。count は、これまでに食べたエサの数。 */
export type SoundEvent = { type: 'eat'; count: number } | { type: 'over' } | { type: 'cleared' }

/** at は鳴らし始めるまでの秒数。 */
type Note = { frequency: number; at?: number; seconds: number }

const VOLUME = 0.12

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

let context: AudioContext | null = null

/** ブラウザは、クリックやキー操作があるまで音を鳴らさせない。操作のたびに呼び、止まっていれば動かす。 */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  // まだ許されていないときは失敗するが、次の操作でまた試すのでそのままでよい
  if (context.state !== 'running') context.resume().catch(() => {})
}

export function playSound(event: SoundEvent) {
  // 止まっている間に鳴らすと、動き出したときにまとめて鳴ってしまう
  if (context?.state !== 'running') return
  for (const note of notesFor(event)) playNote(context, note)
}

function playNote(audio: AudioContext, { frequency, at = 0, seconds }: Note) {
  const start = audio.currentTime + at
  const end = start + seconds
  const oscillator = audio.createOscillator()
  oscillator.type = 'triangle'
  oscillator.frequency.value = frequency

  // 急に鳴らしたり止めたりすると「プツッ」と鳴るので、音量を滑らかに変える
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(VOLUME, start + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(end)
}
