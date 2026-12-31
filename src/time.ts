/** ミリ秒を「1分05秒」の形にする。digits は秒の小数の桁数で、端数は切り捨てる。 */
export function formatTime(milliseconds: number, digits: 0 | 1 = 0): string {
  // 小数の誤差で桁がずれないように、最小の単位の整数にしてから分ける
  const unit = 10 ** digits
  const total = Math.floor((milliseconds * unit) / 1000)
  const minutes = Math.floor(total / (60 * unit))
  const seconds = ((total % (60 * unit)) / unit).toFixed(digits)
  if (minutes === 0) return `${seconds}秒`
  return `${minutes}分${seconds.padStart(digits === 0 ? 2 : 4, '0')}秒`
}

/** 時計の絵と並べる、「1:05」の形。 */
export function clockTime(milliseconds: number, digits: 0 | 1 = 0): string {
  const unit = 10 ** digits
  const total = Math.floor((milliseconds * unit) / 1000)
  const seconds = ((total % (60 * unit)) / unit).toFixed(digits)
  return `${Math.floor(total / (60 * unit))}:${seconds.padStart(digits === 0 ? 2 : 4, '0')}`
}
