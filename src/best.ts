/** 保存した文字列を最高得点に戻す。なかったり壊れていたりしたら 0 にする。 */
export function parseBest(saved: string | null): number {
  const value = Number(saved)
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}
