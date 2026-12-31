import type { Wall } from './wall.ts'

/**
 * speed は1秒に進む距離。rows は上の段から順に、# がブロック、. がすき間、
 * ほかの文字はアイテムの入ったブロック（item.ts の ITEM_LETTERS）。
 * walls は動く壁の始めの位置。enemies は出てくる敵の数で、何度も倒して得点を増やし続けられないように限りがある。
 */
export type Stage = { speed: number; rows: readonly string[]; walls?: readonly Wall[]; enemies?: number }

/**
 * どの面にも、ボールがすき間を抜けて、ブロックの奥に入れる道を作る。
 * 奥で跳ね続けると、バーに戻らずに続けて壊せるので、コンボが伸びる。
 */
export const STAGES: readonly Stage[] = [
  {
    speed: 380,
    // 左右のどちらかの端を抜けて、ブロックの上へ
    rows: ['.#P##M#.', '.######.', '.###S##.', '.######.', '.##W###.'],
  },
  {
    speed: 420,
    // 真ん中を抜けて、囲まれた部屋の中へ
    rows: ['##P##L##', '#......#', '#......#', '#M#..###', '###..##W', '##S..###'],
    walls: [{ x: 184, y: 296, vx: 90 }],
  },
  {
    speed: 460,
    // 左右のどちらかの端を抜けて、ふたの下の通路へ
    rows: ['##M##P##', '........', '.###L##.', '.S#####.', '.######.', '.####W#.'],
    enemies: 3,
  },
]
