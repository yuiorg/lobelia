import { icon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'

/** カードを使ったときに起きること。書いてある順ではなく、守り、攻撃、状態、引く、の順に起きる。 */
export type Effect = {
  damage?: number
  /** 攻撃する回数。なければ1回。 */
  times?: number
  /** 自分の守りと同じだけダメージを与える。 */
  damageByBlock?: boolean
  block?: number
  heal?: number
  draw?: number
  energy?: number
  /** 敵に「すき」があるときだけ戻るエネルギー。 */
  energyIfExposed?: number
  /** 敵に付ける状態 */
  poison?: number
  weak?: number
  expose?: number
  doublePoison?: boolean
  /** 自分に付き、戦いが終わるまで続く状態 */
  power?: number
  thorns?: number
  blockEachTurn?: number
  poisonEachTurn?: number
  drawEachTurn?: number
}

export type Kind = 'attack' | 'guard' | 'skill'
type Spec = { cost: number; effect: Effect }
type Definition = { name: string; kind: Kind; base: Spec; up: Spec; /** 使うと、その戦いの間はなくなる。 */ once?: boolean }

const spec = (cost: number, effect: Effect): Spec => ({ cost, effect })

/** 数字を変えたら `node games/deck-building/balance.ts` で、強すぎたり弱すぎたりしないか確かめる。 */
export const CARDS = {
  slash: { name: '斬る', kind: 'attack', base: spec(1, { damage: 6 }), up: spec(1, { damage: 9 }) },
  guard: { name: '構える', kind: 'guard', base: spec(1, { block: 5 }), up: spec(1, { block: 8 }) },
  opening: { name: '足払い', kind: 'attack', base: spec(2, { damage: 8, expose: 2 }), up: spec(2, { damage: 11, expose: 3 }) },

  quick: { name: '早斬り', kind: 'attack', base: spec(0, { damage: 4 }), up: spec(0, { damage: 7 }) },
  double: { name: '二段斬り', kind: 'attack', base: spec(1, { damage: 5, times: 2 }), up: spec(1, { damage: 7, times: 2 }) },
  heavy: { name: '大振り', kind: 'attack', base: spec(2, { damage: 20 }), up: spec(2, { damage: 27 }) },
  finisher: { name: '必殺の一撃', kind: 'attack', base: spec(3, { damage: 32 }), up: spec(3, { damage: 42 }) },
  flow: { name: '流し斬り', kind: 'attack', base: spec(1, { damage: 8, draw: 1 }), up: spec(1, { damage: 11, draw: 1 }) },
  bash: { name: '盾打ち', kind: 'attack', base: spec(1, { damage: 5, block: 4 }), up: spec(1, { damage: 7, block: 6 }) },
  venomBlade: { name: '毒の刃', kind: 'attack', base: spec(1, { damage: 6, poison: 3 }), up: spec(1, { damage: 8, poison: 5 }) },
  chase: { name: '追い打ち', kind: 'attack', base: spec(1, { damage: 7, energyIfExposed: 1 }), up: spec(1, { damage: 10, energyIfExposed: 1 }) },
  ram: { name: '体当たり', kind: 'attack', base: spec(1, { block: 4, damageByBlock: true }), up: spec(1, { block: 8, damageByBlock: true }) },
  drain: { name: '吸い取る', kind: 'attack', once: true, base: spec(2, { damage: 11, heal: 4 }), up: spec(2, { damage: 15, heal: 7 }) },

  wall: { name: '鉄壁', kind: 'guard', base: spec(2, { block: 12 }), up: spec(2, { block: 17 }) },
  dodge: { name: '身をかわす', kind: 'guard', base: spec(1, { block: 6, draw: 1 }), up: spec(1, { block: 9, draw: 1 }) },
  glare: { name: 'にらむ', kind: 'guard', base: spec(1, { block: 3, weak: 1 }), up: spec(1, { block: 5, weak: 2 }) },
  trap: { name: '落とし穴', kind: 'guard', base: spec(1, { block: 5, expose: 1 }), up: spec(1, { block: 7, expose: 2 }) },

  strength: { name: '力をためる', kind: 'skill', once: true, base: spec(1, { power: 3, draw: 1 }), up: spec(1, { power: 4, draw: 1 }) },
  poison: { name: '毒の小びん', kind: 'skill', base: spec(1, { poison: 5 }), up: spec(1, { poison: 7 }) },
  brew: { name: '毒を煮つめる', kind: 'skill', once: true, base: spec(0, { doublePoison: true }), up: spec(0, { poison: 3, doublePoison: true }) },
  swamp: { name: '毒の霧', kind: 'skill', once: true, base: spec(1, { poisonEachTurn: 3 }), up: spec(1, { poisonEachTurn: 4 }) },
  spirit: { name: '気合い', kind: 'skill', once: true, base: spec(0, { energy: 2 }), up: spec(0, { energy: 2, draw: 1 }) },
  plan: { name: '作戦', kind: 'skill', once: true, base: spec(0, { draw: 2 }), up: spec(0, { draw: 2, block: 5 }) },
  thorns: { name: 'とげの鎧', kind: 'skill', once: true, base: spec(1, { thorns: 4, block: 4 }), up: spec(1, { thorns: 6, block: 6 }) },
  stance: { name: '見切り', kind: 'skill', once: true, base: spec(1, { blockEachTurn: 3 }), up: spec(1, { blockEachTurn: 5 }) },
  focus: { name: '集中', kind: 'skill', once: true, base: spec(0, { drawEachTurn: 1 }), up: spec(0, { drawEachTurn: 1, block: 6 }) },
  heal: { name: '手当て', kind: 'skill', once: true, base: spec(1, { heal: 5 }), up: spec(1, { heal: 9 }) },
} satisfies Record<string, Definition>

export type CardId = keyof typeof CARDS
export type Card = { readonly id: CardId; readonly up: boolean }

export const isCardId = (id: unknown): id is CardId => typeof id === 'string' && Object.hasOwn(CARDS, id)
export const definitionOf = (card: Card): Definition => CARDS[card.id]
export const specOf = (card: Card): Spec => definitionOf(card)[card.up ? 'up' : 'base']
export const nameOf = (card: Card) => definitionOf(card).name + (card.up ? '＋' : '')

const card = (id: CardId): Card => ({ id, up: false })
const STARTER_IDS: readonly CardId[] = ['slash', 'guard', 'opening']
/** 勝ったあとに選べるカード。はじめから持っているものは出さない。 */
export const REWARDS = (Object.keys(CARDS) as CardId[]).filter((id) => !STARTER_IDS.includes(id))

export const starterDeck = (): Card[] => [
  ...Array.from({ length: 5 }, () => card('slash')),
  ...Array.from({ length: 4 }, () => card('guard')),
  card('opening'),
]

/** カードの効き目の1つ。picture はカードに描く絵と数字、text は読み上げる文。 */
export type Line = { picture: string; text: string }

/** カードに書く効き目。damageOf に戦いの計算を渡すと、今の状態で実際に与えるダメージになる。 */
export function describe(card: Card, damageOf = (base: number) => base, block?: number): Line[] {
  const { effect: e } = specOf(card)
  const lines: Line[] = []
  const add = (icons: Icon | readonly Icon[], number: number | string, text: string) =>
    lines.push({ picture: [icons].flat().map((name) => icon(name)).join('') + number, text })
  if (e.block) add('shield', e.block, `守り${e.block}`)
  if (e.damageByBlock) {
    const damage = block === undefined ? '' : damageOf(block)
    lines.push({
      picture: `${icon('shield')}→${icon('sword')}${damage}`,
      text: block === undefined ? '守りと同じダメージ' : `${damage}ダメージ（守りと同じ）`,
    })
  }
  if (e.damage) add('sword', `${damageOf(e.damage)}${e.times ? `×${e.times}` : ''}`, `${damageOf(e.damage)}ダメージ${e.times ? `×${e.times}回` : ''}`)
  if (e.heal) add('heart', `+${e.heal}`, `体力${e.heal}回復`)
  if (e.poison) add('poison', e.poison, `毒${e.poison}`)
  if (e.doublePoison) add('poison', '×2', '敵の毒が2倍')
  if (e.weak) add('weak', e.weak, `脱力${e.weak}`)
  if (e.expose) add('expose', e.expose, `すき${e.expose}`)
  if (e.power) add('power', e.power, `力${e.power}`)
  if (e.thorns) add('thorns', e.thorns, `とげ${e.thorns}`)
  if (e.blockEachTurn) add(['cycle', 'shield'], e.blockEachTurn, `毎ターン守り${e.blockEachTurn}`)
  if (e.poisonEachTurn) add(['cycle', 'poison'], e.poisonEachTurn, `毎ターン毒${e.poisonEachTurn}`)
  if (e.drawEachTurn) add(['cycle', 'draw'], `+${e.drawEachTurn}`, `毎ターン＋${e.drawEachTurn}枚`)
  if (e.energy) add('bolt', `+${e.energy}`, `エネルギー＋${e.energy}`)
  if (e.energyIfExposed) {
    lines.push({ picture: `${icon('expose')}→${icon('bolt')}+${e.energyIfExposed}`, text: `すきがあれば、エネルギー＋${e.energyIfExposed}` })
  }
  if (e.draw) add('draw', e.draw, `${e.draw}枚引く`)
  if (definitionOf(card).once) add('once', '', '使い切り')
  return lines
}
