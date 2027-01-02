import type { Kind } from './enemies.ts'
import type { Fire, Pattern, Special } from './pattern.ts'

/** 敵のひとまとまり。at 秒から gap 秒おきに、xs の位置へ1機ずつ現れる。 */
export type Wave = { at: number; kind: Exclude<Kind, 'boss' | 'pebble'>; xs: readonly number[]; gap: number; side: 1 | -1 }

/** 光線のひとまとまり。at 秒から gap 秒おきに、xs の位置へ1本ずつ予告を出す。 */
export type Beams = { at: number; xs: readonly number[]; gap: number }

/** ボス。体力が減ると、phases の次の撃ち方に変わる。 */
export type Boss = { hp: number; phases: readonly (readonly Pattern[])[] }

export type Stage = { waves: readonly Wave[]; beams?: readonly Beams[]; boss: Boss }

const wave = (at: number, kind: Wave['kind'], xs: readonly number[], gap = 0, side: 1 | -1 = 1): Wave => ({
  at,
  kind,
  xs,
  gap,
  side,
})

const fan = (count: number, every: number, speed: number): Fire => ({ shape: 'fan', count, every, speed })
const ring = (count: number, every: number, speed: number): Fire => ({ shape: 'ring', count, every, speed })
const spiral = (count: number, every: number, speed: number): Fire => ({ shape: 'spiral', count, every, speed })

const rocks = (count: number, every: number): Special => ({ shape: 'rock', count, every })
const beam = (count: number, every: number): Special => ({ shape: 'beam', count, every })
const beams = (at: number, xs: readonly number[], gap = 0): Beams => ({ at, xs, gap })

/** 同じ場所から続けて現れる、一列の群れ。 */
const row = (x: number, count: number) => Array.from({ length: count }, () => x)

export const STAGES: readonly Stage[] = [
  {
    waves: [
      wave(1, 'scout', row(130, 5), 0.35),
      wave(4.5, 'scout', row(350, 5), 0.35, -1),
      wave(8, 'scout', [80, 160, 240, 320, 400], 0.15),
      wave(11, 'gunner', [140, 340]),
      wave(17, 'diver', [100, 240, 380], 0.4),
      wave(20, 'scout', row(110, 6), 0.3),
      wave(20.2, 'scout', row(370, 6), 0.3, -1),
      wave(25, 'spinner', [240]),
      wave(28, 'scout', [400, 320, 160, 80], 0.25, -1),
      wave(33, 'diver', [60, 420, 150, 330, 240], 0.35),
      wave(37, 'gunner', [100, 240, 380], 0.3),
    ],
    boss: { hp: 360, phases: [[fan(5, 1.2, 180)], [ring(14, 1.4, 140), fan(1, 0.9, 210)]] },
  },
  {
    // 岩の多い所
    waves: [
      wave(1, 'rock', [120, 360], 0.8),
      wave(4, 'rock', [240, 80, 400], 0.7, -1),
      wave(8, 'scout', row(130, 6), 0.3),
      wave(8.2, 'rock', [360]),
      wave(12, 'scout', row(350, 6), 0.3, -1),
      wave(12.2, 'rock', [120], 0, -1),
      wave(16, 'gunner', [110, 370]),
      wave(18, 'rock', [240]),
      wave(24, 'rock', [60, 180, 300, 420], 0.5),
      wave(28, 'diver', [150, 330, 240], 0.4),
      wave(32, 'rock', [400, 280, 160, 60], 0.5, -1),
      wave(36, 'spinner', [240]),
      wave(38, 'rock', [90, 390], 0.6),
    ],
    boss: { hp: 560, phases: [[fan(5, 1.3, 180), rocks(1, 2.8)], [ring(18, 1.3, 140), rocks(2, 3.2)]] },
  },
  {
    waves: [
      wave(1, 'scout', [60, 150, 240, 330, 420], 0.12),
      wave(2.5, 'scout', [420, 330, 240, 150, 60], 0.12, -1),
      wave(6, 'gunner', [90, 390]),
      wave(8, 'diver', [180, 240, 300], 0.3),
      wave(13, 'heavy', [240]),
      wave(15, 'scout', row(90, 6), 0.3),
      wave(18, 'scout', row(390, 6), 0.3, -1),
      wave(23, 'spinner', [130, 350], 0.8),
      wave(28, 'diver', [60, 140, 220, 260, 340, 420], 0.25),
      wave(32, 'gunner', [80, 180, 300, 400], 0.25),
      wave(38, 'scout', row(170, 8), 0.22),
      wave(38.1, 'scout', row(310, 8), 0.22, -1),
      wave(42, 'heavy', [130, 350], 0.8),
    ],
    boss: { hp: 760, phases: [[spiral(4, 0.15, 135)], [ring(24, 1.1, 145), fan(3, 1.1, 200)]] },
  },
  {
    // 光線の走る基地
    waves: [
      wave(1, 'scout', [80, 160, 240, 320, 400], 0.12),
      wave(6, 'scout', row(360, 7), 0.25),
      wave(11, 'scout', row(120, 7), 0.25, -1),
      wave(15, 'gunner', [140, 340]),
      wave(23, 'diver', [60, 420, 150, 330, 240], 0.35),
      wave(28, 'heavy', [240]),
      wave(36, 'spinner', [120, 360], 0.8),
      wave(44, 'scout', row(240, 10), 0.2),
    ],
    beams: [
      beams(3, [240]),
      // 左半分、右半分の順にふさぐ
      beams(5.5, [40, 90, 140, 190]),
      beams(10.5, [440, 390, 340, 290]),
      beams(17, [90, 240, 390], 0.9),
      // 端から端へ、順に光る
      beams(25, [40, 100, 160, 220, 280, 340], 0.3),
      beams(31, [440, 380, 320, 260, 200, 140], 0.3),
      beams(39, [60, 420], 0),
      beams(41.5, [180, 300], 0),
      beams(45, [90, 390], 0),
    ],
    boss: { hp: 860, phases: [[fan(5, 1.2, 180), beam(1, 2.4)], [ring(20, 1.3, 140), beam(3, 3)], [spiral(4, 0.17, 130), beam(1, 2.6)]] },
  },
  {
    waves: [
      wave(1, 'diver', [60, 420, 120, 360, 180, 300], 0.25),
      wave(4, 'scout', row(120, 8), 0.2),
      wave(4.1, 'scout', row(360, 8), 0.2, -1),
      wave(8, 'spinner', [240]),
      wave(9, 'gunner', [90, 390]),
      wave(16, 'heavy', [120, 360]),
      wave(18, 'diver', [240, 200, 280, 160, 320], 0.3),
      wave(22, 'rock', [110, 370], 0.6),
      wave(25, 'scout', [40, 120, 200, 280, 360, 440], 0.1),
      wave(26.2, 'scout', [440, 360, 280, 200, 120, 40], 0.1, -1),
      wave(27.4, 'scout', [40, 120, 200, 280, 360, 440], 0.1),
      wave(30, 'spinner', [110, 370], 0.6),
      wave(35, 'gunner', [70, 180, 300, 410], 0.2),
      wave(37, 'diver', [60, 420, 150, 330, 240], 0.3),
      wave(40, 'rock', [240, 90, 390], 0.5),
      wave(43, 'heavy', [90, 240, 390], 0.5),
      wave(46, 'scout', row(240, 10), 0.2),
    ],
    beams: [beams(12.5, [60, 420]), beams(22, [240, 160, 320, 80, 400], 0.4), beams(41, [180, 300])],
    boss: {
      hp: 1200,
      phases: [[fan(7, 0.8, 190), ring(16, 1.6, 120)], [spiral(5, 0.18, 130), beam(1, 3)], [ring(28, 1, 150), rocks(2, 4)]],
    },
  },
]
