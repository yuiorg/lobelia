import type { Block } from './blocks.ts'
import type { Enemy } from './enemy.ts'
import type { ItemKind } from './item.ts'

/** 1回進める間に起きたこと。音や演出を付けるきっかけにする。combo は、そのボールが続けて壊した数。 */
export type GameEvent =
  | { type: 'break'; block: Block; combo: number }
  | { type: 'defeat'; enemy: Enemy }
  | { type: 'combo'; combo: number }
  | { type: 'catch'; kind: ItemKind }
  | { type: 'blast'; x: number; y: number }
  | { type: 'launch' | 'bounce' | 'wall' | 'floor' | 'shrink' | 'lost' | 'over' | 'cleared' | 'completed' }
