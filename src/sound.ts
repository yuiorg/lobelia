/** at は鳴らし始めるまでの秒数。to があれば、高さを to まで滑らかに変える。 */
export type Note = { frequency: number; to?: number; at?: number; seconds: number; type?: OscillatorType }

const VOLUME = 0.12

let context: AudioContext | null = null

/** ブラウザは、クリックやキー操作があるまで音を鳴らさせない。操作のたびに呼び、止まっていれば動かす。 */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  // まだ許されていないときは失敗するが、次の操作でまた試すのでそのままでよい
  if (context.state !== 'running') context.resume().catch(() => {})
}

/**
 * 止まっている間に鳴らすと、動き出したときにまとめて鳴ってしまうので、ふだんは鳴らさない。
 * 操作の直後ですぐ動き出すとわかっているときは、startingUp を true にすると鳴らせる。
 */
export function playNotes(notes: readonly Note[], startingUp = false) {
  if (!context || (context.state !== 'running' && !startingUp)) return
  scheduleNotes(context, notes)
}

/** テストでは、スピーカーにつながらない audio を渡し、鳴る音をデータとして取り出す。 */
export function scheduleNotes(audio: BaseAudioContext, notes: readonly Note[]) {
  for (const note of notes) playNote(audio, note)
}

function playNote(audio: BaseAudioContext, { frequency, to, at = 0, seconds, type = 'triangle' }: Note) {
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
