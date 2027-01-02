import { FIELD, STEP } from './field.ts'
import type { Point } from './field.ts'
import { PLAYER } from './player.ts'

/** 上から下まで届く光線。先に細い線で場所を予告し、少しあとで光る。光っている間だけ当たる。 */
export type Beam = { x: number; /** 予告が出てからの秒数。 */ age: number }

/** 予告の線が出てから、光るまでの秒数。 */
export const BEAM_WARN_SECONDS = 1.1
/** 光っている秒数。 */
export const BEAM_LIT_SECONDS = 0.7
/** 光線の幅の半分。 */
export const BEAM_HALF_WIDTH = 15
/** ボスが何本も撃つときの、隣の光線との距離。 */
const BEAM_GAP = 110

export const isLit = ({ age }: Beam) => age >= BEAM_WARN_SECONDS

/** 光り始めた瞬間か。 */
export const isJustLit = (beam: Beam) => isLit(beam) && beam.age - STEP < BEAM_WARN_SECONDS

export const isOver = ({ age }: Beam) => age >= BEAM_WARN_SECONDS + BEAM_LIT_SECONDS

export const isInBeam = (beam: Beam, { x }: Point) => isLit(beam) && Math.abs(beam.x - x) < BEAM_HALF_WIDTH + PLAYER.radius

/** ボスの光線。1本は自機のいる場所をねらい、残りは左右に並べる。 */
export function beamsAt(target: Point, count: number): Beam[] {
  return Array.from({ length: count }, (_, i) => ({ x: target.x + (i - (count - 1) / 2) * BEAM_GAP, age: 0 })).filter(
    ({ x }) => x > 0 && x < FIELD.width,
  )
}
