/** ひとりの見た目。それぞれ、art.ts の絵と下の名前の番号。 */
export type Face = { body: number; eyes: number; hat: number; color: number }

/** 読み上げの名前。目で見なくても、聞いて覚えられるようにする。 */
export const BODIES = ['まるい', 'のっぽの', 'しかくい', 'さんかくの', 'おばけの', 'もこもこの']
export const EYES = ['ひとつ目', 'ふたつ目', 'みっつ目', 'ねむり目']
export const HATS = ['つの', 'ねこ耳', 'ぼうし', 'アンテナ', 'はっぱ', 'リボン']
export const COLORS = ['赤い', '黄色い', '緑の', '水色の', '紫の', '茶色い']

export const nameOf = ({ body, eyes, hat, color }: Face) => `${COLORS[color]}、${BODIES[body]}、${EYES[eyes]}、${HATS[hat]}`

/** 違うところの数（0〜4）。 */
export const difference = (a: Face, b: Face) =>
  Number(a.body !== b.body) + Number(a.eyes !== b.eyes) + Number(a.hat !== b.hat) + Number(a.color !== b.color)

const ALL: readonly Face[] = BODIES.flatMap((_, body) =>
  EYES.flatMap((_, eyes) => HATS.flatMap((_, hat) => COLORS.map((_, color) => ({ body, eyes, hat, color })))),
)

/** 色の見分けにくい人も遊べるように、色だけが違う子は出さない。 */
const sameShape = (a: Face, b: Face) => a.body === b.body && a.eyes === b.eyes && a.hat === b.hat

const pick = <T>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)]

/**
 * まだ見ていない子を1人選ぶ。
 * lookalike が null なら、今までの誰とも、できるだけ似ていない子にする。
 * 数なら、今までの誰かと、違うところがその数だけの子にする。
 */
export function newFace(seen: readonly Face[], lookalike: number | null, random: () => number): Face {
  const nearest = ALL.filter((face) => !seen.some((other) => sameShape(face, other))).map((face) => ({
    face,
    gap: Math.min(4, ...seen.map((other) => difference(face, other))),
  }))
  const furthest = Math.max(...nearest.map(({ gap }) => gap))
  const wanted = Math.min(lookalike ?? furthest, furthest)
  const matching = nearest.filter(({ gap }) => gap === wanted)
  return pick(matching.length > 0 ? matching : nearest, random).face
}
