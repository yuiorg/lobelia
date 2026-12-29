import { expect, it } from 'vitest'
import type { Note } from './sound.ts'
import { loudness, peak, render } from './soundCheck.ts'

const RATE = 48000
const note: Note = { frequency: 440, at: 0.1, seconds: 0.5 }

/** 波が下から上へ 0 を横切った回数。1秒あたりの回数が、音の高さになる。 */
const cycles = (samples: Float32Array) => samples.filter((sample, i) => i > 0 && samples[i - 1] < 0 && sample >= 0).length

it('決めた時刻に鳴り始め、決めた長さと高さで鳴る', () => {
  const samples = render([note])
  expect(peak(samples.slice(0, 0.1 * RATE))).toBe(0)
  expect(peak(samples.slice(0.1 * RATE, 0.11 * RATE))).toBeGreaterThan(0.1)
  expect(samples.length / RATE).toBeCloseTo(0.6, 3)
  expect(Math.abs(cycles(samples) / note.seconds - 440)).toBeLessThan(4)
})

it('プツッと鳴らないように、無音から始まり無音で終わる', () => {
  const samples = render([{ ...note, at: 0, type: 'square' }])
  expect(peak(samples.slice(0, 5))).toBeLessThan(0.001)
  expect(peak(samples.slice(-5))).toBeLessThan(0.001)
})

it('重なった音は足し合わされ、音割れを見つけられる', () => {
  expect(peak(render([note]))).toBeLessThan(0.13)
  expect(peak(render(Array(10).fill(note)))).toBeGreaterThan(1)
})

it('音量は規格どおりに測れる', () => {
  // 規格では、いちばん大きい 997Hz のサイン波が -3.01 LUFS になる
  const sine = Float32Array.from({ length: RATE }, (_, i) => Math.sin((2 * Math.PI * 997 * i) / RATE))
  expect(loudness(sine)).toBeCloseTo(-3.01, 1)
})
