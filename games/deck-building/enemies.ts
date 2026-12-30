/** 敵の1回の行動。守りを固め、攻撃し、状態を付ける。 */
export type Move = {
  attack?: number
  times?: number
  block?: number
  heal?: number
  /** 敵自身の力を上げる。 */
  power?: number
  /** 遊んでいる人に付ける状態 */
  poison?: number
  weak?: number
  expose?: number
}

/** 敵は moves を上から順に行い、最後まで行ったらはじめに戻る。 */
type Definition = { name: string; hp: number; moves: readonly Move[] }

export const ENEMIES = {
  slime: { name: 'スライム', hp: 34, moves: [{ attack: 7 }, { attack: 5, block: 5 }, { attack: 10 }] },
  mushroom: { name: '毒キノコ', hp: 32, moves: [{ poison: 3 }, { attack: 7 }, { attack: 5, weak: 1 }] },
  bee: { name: '大バチ', hp: 29, moves: [{ attack: 3, times: 2 }, { attack: 4, poison: 2 }, { power: 2, block: 4 }] },
  bear: { name: '森の大グマ', hp: 68, moves: [{ attack: 9 }, { attack: 6, expose: 2 }, { attack: 5, times: 2 }, { power: 2, block: 8 }] },

  bat: { name: '吸血コウモリ', hp: 52, moves: [{ attack: 4, times: 3 }, { attack: 9, heal: 6 }, { weak: 2, block: 6 }] },
  spider: { name: '洞窟グモ', hp: 56, moves: [{ attack: 6, poison: 3 }, { attack: 12 }, { expose: 2, block: 8 }] },
  golem: { name: 'ゴーレム', hp: 64, moves: [{ block: 14 }, { attack: 16 }, { attack: 10, block: 6 }] },
  eye: { name: '大目玉', hp: 98, moves: [{ weak: 2, expose: 2 }, { attack: 11 }, { attack: 3, times: 4 }, { power: 2, block: 10 }] },

  armor: { name: 'さまようよろい', hp: 76, moves: [{ attack: 14 }, { attack: 9, block: 12 }, { power: 2, block: 8 }] },
  ghost: { name: 'ゆうれい', hp: 72, moves: [{ weak: 2, poison: 3 }, { attack: 8, times: 2 }, { attack: 15, expose: 1 }] },
  wizard: { name: '黒魔法使い', hp: 76, moves: [{ power: 2, block: 10 }, { attack: 5, times: 3 }, { attack: 18 }] },
  king: {
    name: '魔王',
    hp: 135,
    moves: [{ attack: 14 }, { attack: 5, times: 3 }, { weak: 2, expose: 2, block: 12 }, { attack: 19 }, { power: 2, heal: 8 }],
  },
} satisfies Record<string, Definition>

export type EnemyId = keyof typeof ENEMIES

export const isEnemyId = (id: unknown): id is EnemyId => typeof id === 'string' && Object.hasOwn(ENEMIES, id)
export const enemyOf = (id: EnemyId): Definition => ENEMIES[id]

/** 3つの場所を順に進む。それぞれ2回戦い、3回目に boss が出る。 */
export const PLACES: readonly { name: string; enemies: readonly EnemyId[]; boss: EnemyId }[] = [
  { name: '森', enemies: ['slime', 'mushroom', 'bee'], boss: 'bear' },
  { name: '洞窟', enemies: ['bat', 'spider', 'golem'], boss: 'eye' },
  { name: '城', enemies: ['armor', 'ghost', 'wizard'], boss: 'king' },
]
export const FIGHTS_PER_PLACE = 3
export const FIGHTS = PLACES.length * FIGHTS_PER_PLACE

export type Level = 'easy' | 'normal' | 'hard'
export const LEVELS: readonly Level[] = ['easy', 'normal', 'hard']
/** 敵の体力と、攻撃の強さに掛ける数。 */
export const LEVEL_RATES: Record<Level, { hp: number; attack: number }> = {
  easy: { hp: 0.9, attack: 0.85 },
  normal: { hp: 1.05, attack: 1.08 },
  hard: { hp: 1.1, attack: 1.15 },
}
