/** 縦線の数。 */
export const LANES = 5

// 当てやすさは、ここの値で決まる。ふつうは運まかせに感じ、とても動体視力のよい人なら、ぎりぎり追えるくらいにする

/** はじめに、下の当たりの場所を見せる時間（ミリ秒）。 */
export const HOLD_MS = 1200
/** そこから上の端まで、線の上を動いていく時間（ミリ秒）。 */
export const SCROLL_MS = 1300

/** くじの全体の高さが、画面に見えている高さの何倍か。 */
export const ZOOM = 2.6
/** 横線の段の数。 */
export const ROWS = 30
/** 上に着いて選ぶときに、まだ見えている段の数。ZOOM と ROWS に合わせ、見える所より少し多くする。残りの段は、縦線の数より多くする。 */
export const VISIBLE = 12
/** それぞれの場所に横線を引く割合。多いほど、追いにくい。 */
const BAR_RATE = 0.6

/** 隣り合う縦線の間に引いた横線。gap は左の縦線の番号。 */
export type Bar = {
  gap: number
  /** 上から何段目か。 */
  row: number
  /** 手で引いたように見せるための、左の端と右の端の上下のずれ。 */
  tilt: readonly [left: number, right: number]
}

/** 1枚のくじ。hits は、下の左から順に、当たりかどうか。 */
export type Kuji = { bars: Bar[]; hits: boolean[] }

/**
 * moving は、選んでから着くまで。
 * この間に閉じても、選び直しにならないように、選んだ所を残す。
 */
export type Game = { kuji: Kuji; streak: number; picked: number | null; phase: 'choosing' | 'moving' | 'over' }

type Random = () => number

export function shuffled(count: number, random: Random = Math.random): number[] {
  const list = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** 段の端が、上下の段とぶつからない大きさにする。 */
const tilt = (random: Random): [number, number] => [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3]

/** 1段ぶんの横線を引く場所。隣どうしは、つながって見えるので引かない。 */
function randomRow(random: Random): number[] {
  const gaps: number[] = []
  // 左の端からだけ決めると左に偏るので、順番を混ぜる
  for (const gap of shuffled(LANES - 1, random)) {
    if (random() < BAR_RATE && !gaps.includes(gap - 1) && !gaps.includes(gap + 1)) gaps.push(gap)
  }
  return gaps
}

/** 縦線を上からたどり、左から順に、どの縦線から来たかを返す。 */
const arrange = (rows: readonly number[][]) => {
  const from = Array.from({ length: LANES }, (_, i) => i)
  for (const gap of rows.flat()) [from[gap], from[gap + 1]] = [from[gap + 1], from[gap]]
  return from
}

/**
 * 横線を引く。見えている線からは行き先を読めないように、隠れた所の並べ替え方を先にくじで決め、
 * そうなるように線を引く。並べ替え方はどれも同じ確率なので、どこを選んでも公平になる。
 */
function drawRows(random: Random): number[][] {
  const hidden = ROWS - VISIBLE
  const target = shuffled(LANES, random)
  const free = Array.from({ length: hidden - LANES }, () => randomRow(random))
  // 残りの段で、1段おきに隣と比べて入れ替えると、縦線と同じ数の段で必ず目当ての並びになる
  const now = arrange(free).map((lane) => target.indexOf(lane))
  const sorting = Array.from({ length: LANES }, (_, row) => {
    const gaps: number[] = []
    for (let gap = row % 2; gap < LANES - 1; gap += 2) {
      if (now[gap] < now[gap + 1]) continue
      ;[now[gap], now[gap + 1]] = [now[gap + 1], now[gap]]
      gaps.push(gap)
    }
    return gaps
  })
  const visible = Array.from({ length: VISIBLE }, () => randomRow(random))
  // 並べ替えの終わりのほうは線が少なくなりやすい。よく見える下の端に来ないように、上下を逆にする
  return [...visible, ...[...free, ...sorting].reverse()]
}

/** 続けて streak 回当てたあとのくじにある、はずれの数。2回当てるごとに1つ増え、当たりは1つは残る。 */
export const missesAt = (streak: number) => Math.min(LANES - 1, 1 + Math.floor(streak / 2))

export function createKuji(misses: number, random: Random = Math.random): Kuji {
  const bars = drawRows(random).flatMap((gaps, row) => gaps.map((gap): Bar => ({ gap, row, tilt: tilt(random) })))
  return { bars, hits: shuffled(LANES, random).map((result) => result >= misses) }
}

export const createGame = (streak = 0, random: Random = Math.random): Game => ({
  kuji: createKuji(missesAt(streak), random),
  streak,
  picked: null,
  phase: 'choosing',
})

/** 上に着いて選ぶときに、もう画面の外にある線か。 */
export const isHidden = ({ row }: Bar) => row >= VISIBLE

/** 図の上の位置。x は縦線の番号、y は上の端が -1、下の端が ROWS。 */
export type Point = { x: number; y: number }

/** 横線を渡る線を、渡るほうへ少し下げて描く幅。 */
const APART = 0.13

/** lane からたどる道。横線を渡るたびに、渡る前とあとの2点が入る。 */
export function pathFrom({ bars }: Pick<Kuji, 'bars'>, lane: number): Point[] {
  const points: Point[] = [{ x: lane, y: -1 }]
  let x = lane
  for (const { gap, row, tilt } of bars.toSorted((a, b) => a.row - b.row)) {
    if (gap !== x && gap + 1 !== x) continue
    const [here, there] = gap === x ? tilt : [tilt[1], tilt[0]]
    points.push({ x, y: row + here - APART })
    x = gap === x ? gap + 1 : gap
    points.push({ x, y: row + there + APART })
  }
  return [...points, { x, y: ROWS }]
}

/** lane をたどると着く、下の左からの番号。 */
export const endOf = (kuji: Pick<Kuji, 'bars'>, lane: number) => pathFrom(kuji, lane).at(-1)!.x

export const isHit = (kuji: Kuji, lane: number) => kuji.hits[endOf(kuji, lane)]

/** 横線を渡るのにかける長さ。縦の1段を1とする。 */
const CROSS = 1.2
const lengthOf = (a: Point, b: Point) => (a.x === b.x ? b.y - a.y : CROSS)

export const pathLength = (points: readonly Point[]) =>
  points.slice(1).reduce((sum, point, i) => sum + lengthOf(points[i], point), 0)

/** 道のはじめから length だけ進んだ所まで。最後の点が、今いる所になる。 */
export function pathUntil(points: readonly Point[], length: number): Point[] {
  const passed = [points[0]]
  for (const [i, to] of points.slice(1).entries()) {
    const from = points[i]
    const step = lengthOf(from, to)
    if (length < step) {
      const part = Math.max(0, length / step)
      return [...passed, { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }]
    }
    passed.push(to)
    length -= step
  }
  return passed
}

const isIndex = (value: unknown, count: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < count

/** 保存しておいた途中のゲームを読む。読めない値は null。 */
export function parseGame(text: string | null): Game | null {
  try {
    const { kuji, streak, picked, phase } = JSON.parse(text ?? '') as Game
    const { bars, hits } = kuji
    const valid =
      Number.isSafeInteger(streak) &&
      streak >= 0 &&
      hits.length === LANES &&
      hits.every((hit) => typeof hit === 'boolean') &&
      hits.filter((hit) => !hit).length === missesAt(streak) &&
      bars.every(({ gap, row, tilt }) => isIndex(gap, LANES - 1) && isIndex(row, ROWS) && tilt.length === 2 && tilt.every((value) => Math.abs(value) <= 0.25)) &&
      (phase === 'choosing' ? picked === null : (phase === 'moving' || phase === 'over') && isIndex(picked, LANES))
    return valid ? { kuji: { bars, hits }, streak, picked, phase } : null
  } catch {
    return null
  }
}
