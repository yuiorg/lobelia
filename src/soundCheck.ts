import { expect, it } from 'vitest'
import { scheduleNotes } from './sound.ts'
import type { Note } from './sound.ts'

const SAMPLE_RATE = 48000

/** 音の高さや音量の、時間による変わり方。ブラウザの AudioParam のうち、sound.ts が使う分だけを再現する。 */
class Param {
  private points: { time: number; value: number; curve: 'set' | 'linear' | 'exponential' }[] = []

  setValueAtTime(value: number, time: number) {
    this.points.push({ time, value, curve: 'set' })
  }

  linearRampToValueAtTime(value: number, time: number) {
    this.points.push({ time, value, curve: 'linear' })
  }

  exponentialRampToValueAtTime(value: number, time: number) {
    this.points.push({ time, value, curve: 'exponential' })
  }

  at(time: number): number {
    const next = this.points.findIndex((point) => point.time > time)
    const from = this.points.at(next < 0 ? -1 : next - 1)!
    const to = this.points[next]
    if (!to || to.curve === 'set') return from.value
    const progress = (time - from.time) / (to.time - from.time)
    if (to.curve === 'linear') return from.value + (to.value - from.value) * progress
    return from.value * (to.value / from.value) ** progress
  }
}

/** phase は 0 から 1 で1周する。四角い波は、ブラウザで鳴る音より約1.5dB大きめに測れる。 */
const WAVES: Partial<Record<OscillatorType, (phase: number) => number>> = {
  sine: (phase) => Math.sin(2 * Math.PI * phase),
  triangle: (phase) => 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5),
  square: (phase) => (phase < 0.5 ? 1 : -1),
}

class Oscillator {
  type: OscillatorType = 'sine'
  frequency = new Param()
  startTime = 0
  stopTime = 0
  gain: Gain | null = null

  connect(gain: Gain) {
    this.gain = gain
    return gain
  }

  start(time: number) {
    this.startTime = time
  }

  stop(time: number) {
    this.stopTime = time
  }
}

class Gain {
  gain = new Param()

  connect() {}
}

/** ゲームで鳴らすときと同じ処理を通し、鳴る音を波の形のデータにする。1 か -1 を超えたところは音割れになる。 */
export function render(notes: readonly Note[]): Float32Array {
  const oscillators: Oscillator[] = []
  const audio = {
    currentTime: 0,
    destination: null,
    createGain: () => new Gain(),
    createOscillator() {
      const oscillator = new Oscillator()
      oscillators.push(oscillator)
      return oscillator
    },
  }
  scheduleNotes(audio as unknown as BaseAudioContext, notes)

  const seconds = Math.max(...oscillators.map((oscillator) => oscillator.stopTime))
  const samples = new Float32Array(Math.ceil(seconds * SAMPLE_RATE) + 1)
  for (const { type, frequency, startTime, stopTime, gain } of oscillators) {
    const wave = WAVES[type]
    if (!wave) throw new Error(`${type} の波は、まだ測れません`)
    let phase = 0
    for (let i = Math.ceil(startTime * SAMPLE_RATE); i < stopTime * SAMPLE_RATE; i++) {
      const time = i / SAMPLE_RATE
      samples[i] += wave(phase) * gain!.gain.at(time)
      phase = (phase + frequency.at(time) / SAMPLE_RATE) % 1
    }
  }
  return samples
}

/** いちばん大きく振れたところ。1 を超えると音割れする。 */
export function peak(samples: Float32Array): number {
  return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
}

/** 音量の国際規格 ITU-R BS.1770 で決められた、耳の感じ方に合わせるフィルター（48kHz用の値）。 */
const EAR_FILTERS = [
  { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
  { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] },
]

/**
 * 人が感じる音量（LUFS）。0 に近いほど大きく、10 違うと約2倍の大きさに聞こえる。
 * 同じ規格のとおり、0.4秒ずつ区切った中でいちばん大きいところを取る。
 */
export function loudness(samples: Float32Array): number {
  const window = SAMPLE_RATE * 0.4
  // 0.4秒より短い音も測れるように、後ろに無音を足す
  let filtered = new Float64Array(samples.length + window)
  filtered.set(samples)
  for (const { b, a } of EAR_FILTERS) {
    const output = new Float64Array(filtered.length)
    for (let i = 0; i < filtered.length; i++) {
      output[i] =
        b[0] * filtered[i] +
        b[1] * (filtered[i - 1] ?? 0) +
        b[2] * (filtered[i - 2] ?? 0) -
        a[0] * (output[i - 1] ?? 0) -
        a[1] * (output[i - 2] ?? 0)
    }
    filtered = output
  }
  let sum = 0
  let loudest = 0
  for (let i = 0; i < filtered.length; i++) {
    sum += filtered[i] ** 2
    if (i >= window) sum -= filtered[i - window] ** 2
    loudest = Math.max(loudest, sum)
  }
  return -0.691 + 10 * Math.log10(loudest / window)
}

/** ちょうど良いと決めたブロック崩しの音の、いちばん小さい音と大きい音の音量（LUFS）。 */
const QUIETEST = -44
const LOUDEST = -31
/** これくらいまでの差なら、ほかのゲームとそろって聞こえるとみなす（dB）。 */
const TOLERANCE = 3

/** ゲームの sound.test.ts から呼び、そのゲームで鳴るすべての音を、名前を付けて渡す。 */
export function checkSounds(sounds: Record<string, readonly Note[]>) {
  it.each(Object.entries(sounds))('音「%s」は、ブロック崩しと音量がそろっている', (_, notes) => {
    const volume = loudness(render(notes))
    expect(volume).toBeGreaterThan(QUIETEST - TOLERANCE)
    expect(volume).toBeLessThan(LOUDEST + TOLERANCE)
  })

  it('全部の音が同時に鳴っても、音割れしない', () => {
    expect(peak(render(Object.values(sounds).flat()))).toBeLessThan(1)
  })
}
