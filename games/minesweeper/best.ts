/** 保存してあった最短時間（ミリ秒）を読む。記録がないか、壊れていれば null */
export function parseBest(saved: string | null): number | null {
  // Number('') は 0 になるので、0 も記録なしとみなす
  const value = Number(saved)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** 今までの最短より速いか。初めての記録も true */
export function isFaster(milliseconds: number, best: number | null): boolean {
  return best === null || milliseconds < best
}
