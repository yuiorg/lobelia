import { BALL } from './ball.ts'
import { burst, confetti, isMilestone, moveSparks, tierOf, totalBonus } from './combo.ts'
import type { Spark, Tier } from './combo.ts'
import type { GameBall } from './game.ts'
import { drawIcon } from '../../src/icons.ts'
import { FIELD } from './paddle.ts'

/** 数字の大きさと、下に並べる炎の数。段階 4 の色は虹色に変わり続ける。 */
const STYLES: Record<Tier, { color: string; size: number; flames: number }> = {
  0: { color: '#2f6fc4', size: 0, flames: 0 },
  1: { color: '#2f6fc4', size: 56, flames: 0 },
  2: { color: '#d9691b', size: 72, flames: 1 },
  3: { color: '#d6337f', size: 90, flames: 2 },
  4: { color: '', size: 108, flames: 3 },
}

/** 数字を出す場所。ブロック、動く壁、敵のどれとも重ならない、下の空いた所にする。 */
const CENTER = { x: FIELD.width / 2, y: 460 } as const

/** 終わったコンボの合計を見せておく秒数。 */
const RESULT_SECONDS = 1.1
const TRAIL_SECONDS = 0.24

type Ring = { x: number; y: number; life: number; tier: Tier }

/** 全面クリアの花火を打ち上げ続ける秒数と、間隔。 */
const PARTY_SECONDS = 2.5
const FIREWORK_SECONDS = 0.22

/** コンボの演出。数字、火花、輪、ボールの尾、画面のゆれを持つ。reduced が true を返す間は、数字だけを動かさずに出す。 */
export function createComboView(font: string, reduced: () => boolean, random: () => number = Math.random) {
  let combo = 0
  /** 増えた瞬間に 1 になり、すぐ 0 へ戻る。数字を弾ませるのに使う。 */
  let pop = 0
  /** 終わったコンボの表示が消えるまでの残り。1 から 0 へ減る。 */
  let result = 0
  let shake = 0
  let time = 0
  /** 花火を打ち上げる残りの秒数と、次の1発までの秒数。 */
  let party = 0
  let nextFirework = 0
  let sparks: Spark[] = []
  let rings: Ring[] = []
  let trail: { x: number; y: number; life: number; tier: Tier }[] = []

  const colorOf = (tier: Tier) => (tier === 4 ? `hsl(${(time * 240) % 360} 80% 45%)` : STYLES[tier].color)

  return {
    /** コンボが増えた。x と y は壊した場所の中央。 */
    hit(next: number, x: number, y: number) {
      const tier = tierOf(next)
      // 1つ目では、前のコンボの合計を消さずに残しておく
      if (tier === 0) return
      combo = next
      result = 0
      if (reduced()) return
      pop = 1
      sparks.push(...burst(x, y, tier, random))
      if (tier >= 2) rings.push({ x, y, life: 1, tier })
      if (tier >= 3) shake = 1
      if (isMilestone(combo)) sparks.push(...confetti(random))
    },

    /** 面が終わったか、ボールを落とした。画面の中央に出る絵と重ならないように、数字をすぐに消す。 */
    clear() {
      combo = 0
      result = 0
    },

    /** 面のクリアを祝う紙ふぶき。全面クリア（full）では、花火も打ち上げ続ける。 */
    celebrate(full: boolean) {
      if (reduced()) return
      sparks.push(...confetti(random))
      if (!full) return
      sparks.push(...confetti(random))
      party = PARTY_SECONDS
      nextFirework = 0
    },

    /** ボーナスのボールが着いたときの火花。 */
    spark(x: number, y: number) {
      if (!reduced()) sparks.push(...burst(x, y, 2, random))
    },

    /** 次の面や、もう一度に進んだら、花火をやめる。 */
    endParty() {
      party = 0
    },

    move(seconds: number, balls: readonly GameBall[]) {
      time += seconds
      pop = Math.max(pop - seconds / 0.25, 0)
      shake = Math.max(shake - seconds / 0.25, 0)
      if (party > 0) {
        party -= seconds
        nextFirework -= seconds
        if (nextFirework <= 0) {
          nextFirework = FIREWORK_SECONDS
          const x = 60 + random() * (FIELD.width - 120)
          const y = 90 + random() * 330
          sparks.push(...burst(x, y, 4, random), ...burst(x, y, 4, random))
          rings.push({ x, y, life: 1, tier: 3 })
        }
      }
      sparks = moveSparks(sparks, seconds)
      rings = rings.map((ring) => ({ ...ring, life: ring.life - seconds / 0.4 })).filter((ring) => ring.life > 0)
      if (result > 0) {
        result = Math.max(result - seconds / RESULT_SECONDS, 0)
        if (result === 0) combo = 0
      }
      // 出している数字のボールがバーに戻るか落ちたら、そのコンボは終わり
      if (combo > 0 && result === 0 && !balls.some((ball) => ball.combo === combo)) result = 1
      for (const { x, y, combo } of balls) {
        const tier = tierOf(combo)
        if (tier >= 2 && !reduced()) trail.push({ x, y, life: 1, tier })
      }
      trail = trail.map((dot) => ({ ...dot, life: dot.life - seconds / TRAIL_SECONDS })).filter((dot) => dot.life > 0)
    },

    /** 画面をゆらす量。遊ぶじゃまにならないよう、数 px にとどめる。 */
    offset(): { x: number; y: number } {
      const strength = shake * shake * (tierOf(combo) === 4 ? 5 : 3)
      return { x: Math.sin(time * 90) * strength, y: Math.cos(time * 70) * strength }
    },

    /** ブロックやボールより奥に描く、数字とボールの尾。 */
    drawBack(context: CanvasRenderingContext2D) {
      const tier = tierOf(combo)
      if (tier > 0) {
        const { size, flames } = STYLES[tier]
        const scale = 1 + pop * pop * 0.35
        context.save()
        // ボールが見えにくくならないように、ふだんは薄くし、増えた瞬間だけ濃くする
        context.globalAlpha = result > 0 ? Math.min(result * 2, 1) * 0.75 : 0.4 + pop * 0.5
        context.translate(CENTER.x, CENTER.y)
        context.scale(scale, scale)
        context.rotate(Math.sin(pop * Math.PI) * 0.06 * (combo % 2 === 0 ? 1 : -1))
        context.fillStyle = colorOf(tier)
        context.textAlign = 'center'
        context.font = `800 ${size}px ${font}`
        context.fillText(`×${combo}`, 0, 0)
        if (result > 0) {
          context.font = `700 28px ${font}`
          context.fillText(`+${totalBonus(combo)}`, 0, 38)
        } else {
          for (let i = 0; i < flames; i++) drawIcon(context, 'flame', (i - (flames - 1) / 2) * 30, 28, colorOf(tier), 1.2)
        }
        context.restore()
      }

      for (const { x, y, life, tier } of trail) {
        context.globalAlpha = life * 0.45
        context.fillStyle = tier === 4 ? `hsl(${(time * 240 + life * 330) % 360} 85% 55%)` : colorOf(tier)
        context.beginPath()
        context.arc(x, y, BALL.radius * life, 0, Math.PI * 2)
        context.fill()
      }
      context.globalAlpha = 1
    },

    /** ブロックより手前に描く、輪と火花。 */
    drawFront(context: CanvasRenderingContext2D) {
      for (const { x, y, life, tier } of rings) {
        context.globalAlpha = life * 0.8
        context.strokeStyle = colorOf(tier)
        context.lineWidth = 1 + life * tier * 1.5
        context.beginPath()
        context.arc(x, y, 14 + (1 - life) * (20 + tier * 16), 0, Math.PI * 2)
        context.stroke()
      }
      for (const { x, y, vx, vy, size, hue, life } of sparks) {
        context.save()
        context.globalAlpha = Math.min(life * 2, 1)
        context.fillStyle = `hsl(${hue} 85% 52%)`
        context.translate(x, y)
        context.rotate(Math.atan2(vy, vx))
        context.fillRect(-size, -size / 4, size * 2, size / 2)
        context.restore()
      }
      context.globalAlpha = 1
    },
  }
}
