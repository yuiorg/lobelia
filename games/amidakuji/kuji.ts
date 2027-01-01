export const MIN_PEOPLE = 2
export const MAX_PEOPLE = 8

/** はじめから引いてある横線の段の数。上と下の VISIBLE 段ずつは見せ、間は、たどるまで隠す。 */
export const ROWS = 13
export const VISIBLE = 2

/** 隣り合う縦線の間に引いた横線。gap は左の縦線の番号。 */
export type Bar = {
  gap: number
  /** 上からの位置。はじめからある線は 0, 1, 2… で、遊ぶ人が足した線は、その間の 0.5, 1.5, 2.5…。 */
  row: number
  /** 手で引いたように見せるための、左の端と右の端の上下のずれ。 */
  tilt: readonly [left: number, right: number]
  /** 遊ぶ人が足した線か。 */
  own?: boolean
}

export type Round = {
  people: number
  bars: Bar[]
  /** 下に並ぶ結果。左から何番目に、どの結果があるか。 */
  order: number[]
  /** たどり終えた縦線（上の番号）。 */
  done: number[]
}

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
function randomRow(people: number, random: Random): number[] {
  const gaps: number[] = []
  // 左の端からだけ決めると左に偏るので、順番を混ぜる
  for (const gap of shuffled(people - 1, random)) {
    if (random() < 0.6 && !gaps.includes(gap - 1) && !gaps.includes(gap + 1)) gaps.push(gap)
  }
  return gaps
}

/** people 本の縦線を上からたどり、左から順に、どの縦線から来たかを返す。 */
const arrange = (people: number, rows: readonly number[][]) => {
  const from = Array.from({ length: people }, (_, i) => i)
  for (const gap of rows.flat()) [from[gap], from[gap + 1]] = [from[gap + 1], from[gap]]
  return from
}

/**
 * 横線を引く。見えている線からは行き先を読めないように、隠れた所の並べ替え方を先にくじで決め、
 * そうなるように線を引く。並べ替え方はどれも同じ確率なので、どこを選んでも公平になる。
 */
function drawRows(people: number, random: Random): number[][] {
  const hidden = ROWS - VISIBLE * 2
  const target = shuffled(people, random)
  const free = Array.from({ length: hidden - people }, () => randomRow(people, random))
  // 残りの段で、1段おきに隣と比べて入れ替えると、people 段で必ず目当ての並びになる
  const now = arrange(people, free).map((lane) => target.indexOf(lane))
  const sorting = Array.from({ length: people }, (_, row) => {
    const gaps: number[] = []
    for (let gap = row % 2; gap < people - 1; gap += 2) {
      if (now[gap] < now[gap + 1]) continue
      ;[now[gap], now[gap + 1]] = [now[gap + 1], now[gap]]
      gaps.push(gap)
    }
    return gaps
  })
  const visible = () => Array.from({ length: VISIBLE }, () => randomRow(people, random))
  return [...visible(), ...free, ...sorting, ...visible()]
}

export function createRound(people: number, random: Random = Math.random): Round {
  const bars = drawRows(people, random).flatMap((gaps, row) => gaps.map((gap): Bar => ({ gap, row, tilt: tilt(random) })))
  return { people, bars, order: shuffled(people, random), done: [] }
}

export const isHidden = ({ row, own }: Bar) => !own && row >= VISIBLE && row < ROWS - VISIBLE

/**
 * gap の間の、上から row のあたりを押したとき。
 * 自分で足した線の近くなら消し、そうでなければ、いちばん近い空いた所に足す。場所がなければ null。
 */
export function toggleBar(bars: readonly Bar[], gap: number, row: number, random: Random = Math.random): Bar[] | null {
  const own = bars.filter((bar) => bar.own)
  const near = own.find((bar) => bar.gap === gap && Math.abs(bar.row - row) <= 0.7)
  if (near) return bars.filter((bar) => bar !== near)
  const taken = (at: number) => own.some((bar) => bar.row === at && Math.abs(bar.gap - gap) <= 1)
  const place = Array.from({ length: ROWS - 1 }, (_, i) => i + 0.5)
    .filter((at) => !taken(at))
    .toSorted((a, b) => Math.abs(a - row) - Math.abs(b - row))[0]
  if (place === undefined || Math.abs(place - row) > 2.5) return null
  const [left, right] = tilt(random)
  return [...bars, { gap, row: place, tilt: [left * 0.4, right * 0.4], own: true }]
}

/** 図の上の位置。x は縦線の番号、y は上の端が -1、下の端が ROWS。 */
export type Point = { x: number; y: number }

/** 同じ横線を通る2人の線が重ならないように、上下にずらす幅。 */
const APART = 0.13

/** lane からたどる道。横線を渡るたびに、渡る前とあとの2点が入る。 */
export function pathFrom({ bars }: Pick<Round, 'bars'>, lane: number): Point[] {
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

/** lane の行き先にある結果の番号。 */
export const resultOf = (round: Round, lane: number) => round.order[pathFrom(round, lane).at(-1)!.x]

/** 横線を渡るのにかける長さ。縦の1段を1とする。 */
const CROSS = 1.6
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

/** 保存しておいた途中のくじを読む。読めない値や、人数の合わないものは null。 */
export function parseRound(text: string | null, people: number): Round | null {
  try {
    const { bars, order, done } = JSON.parse(text ?? '') as Round
    const valid =
      order.length === people &&
      order.every((value) => isIndex(value, people)) &&
      new Set(order).size === people &&
      done.every((value) => isIndex(value, people)) &&
      new Set(done).size === done.length &&
      bars.every(({ gap, row, tilt, own }) => isIndex(gap, people - 1) && isIndex(own ? row - 0.5 : row, ROWS) && tilt.length === 2 && tilt.every((value) => Math.abs(value) <= 0.25))
    return valid ? { people, bars, order, done } : null
  } catch {
    return null
  }
}
