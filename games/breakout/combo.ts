import { FIELD } from './paddle.ts'

/** 2つ目から 10 点ずつ増えるボーナス。100 点で止まる。 */
export function comboBonus(combo: number): number {
  return Math.min(Math.max(combo - 1, 0), 10) * 10
}

/** そのコンボが終わるまでに付いた、ボーナスの合計。 */
export function totalBonus(combo: number): number {
  let total = 0
  for (let i = 1; i <= combo; i++) total += comboBonus(i)
  return total
}

/** 演出の段階。0 は演出なしで、数が大きいほど派手にする。 */
export type Tier = 0 | 1 | 2 | 3 | 4

export function tierOf(combo: number): Tier {
  if (combo < 2) return 0
  if (combo < 4) return 1
  if (combo < 6) return 2
  return combo < 10 ? 3 : 4
}

/** 5、10、15… は節目として、紙ふぶきと特別な音を付ける。 */
export function isMilestone(combo: number): boolean {
  return combo > 0 && combo % 5 === 0
}

/** x と y は中央。life は 1 から始まり、seconds 秒で 0 になると消える。hue は色相（度）。 */
export type Spark = {
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  size: number
  hue: number
  life: number
  seconds: number
}

/** 段階ごとの、火花の色相の範囲。青、だいだい、赤紫、虹色と変わる。 */
const HUES: Record<Tier, [from: number, width: number]> = { 0: [215, 0], 1: [205, 20], 2: [22, 20], 3: [325, 25], 4: [0, 360] }

/** 壊した場所から、四方へ飛ぶ火花。段階が上がるほど、多く、速くなる。random は 0 以上 1 未満を返す。 */
export function burst(x: number, y: number, tier: Tier, random: () => number): Spark[] {
  const [from, width] = HUES[tier]
  return Array.from({ length: tier * 6 }, () => {
    const angle = random() * Math.PI * 2
    const speed = 60 + random() * (80 + tier * 50)
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 200,
      size: 3 + random() * (1 + tier),
      hue: from + random() * width,
      life: 1,
      seconds: 0.4 + random() * 0.3,
    }
  })
}

/** 節目に、左右の下から打ち上げる紙ふぶき。 */
export function confetti(random: () => number): Spark[] {
  return Array.from({ length: 48 }, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1
    return {
      x: side === 1 ? 0 : FIELD.width,
      y: 520,
      vx: side * (60 + random() * 260),
      vy: -(260 + random() * 300),
      gravity: 520,
      size: 6 + random() * 4,
      hue: random() * 360,
      life: 1,
      seconds: 1.1 + random() * 0.5,
    }
  })
}

export function moveSparks(sparks: readonly Spark[], seconds: number): Spark[] {
  return sparks
    .map((spark) => ({
      ...spark,
      x: spark.x + spark.vx * seconds,
      y: spark.y + spark.vy * seconds,
      vy: spark.vy + spark.gravity * seconds,
      life: spark.life - seconds / spark.seconds,
    }))
    .filter((spark) => spark.life > 0)
}
