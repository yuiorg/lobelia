/** best は今までの最高得点。before は、今のゲームを始めたときの最高得点。 */
export type Best = { best: number; before: number }

/** 保存した文字から作る。読めない値なら 0 点から始める。 */
export function createBest(saved: string | null): Best {
  const value = Number(saved)
  const best = Number.isSafeInteger(value) && value > 0 ? value : 0
  return { best, before: best }
}

/** 得点が変わるたびに呼ぶ。得点が減るのは、最初からやり直したときだけ。 */
export function updateBest({ best, before }: Best, oldScore: number, score: number): Best {
  return { best: Math.max(best, score), before: score < oldScore ? best : before }
}

export function isNewBest({ best, before }: Best): boolean {
  return best > before
}
