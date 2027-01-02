/** 端末の日付で「2027-01-01」の形にする。 */
export function dateKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

const isThisYear = (key: string, now: Date) => key.startsWith(dateKey(now).slice(0, 5))

/** 記録に添える短い日付。「1/2」の形にし、今年でなければ「2026/12/30」のように年も付ける。 */
export function shortDate(key: string, now = new Date()): string {
  const [year, month, day] = key.split('-').map(Number)
  return `${isThisYear(key, now) ? '' : `${year}/`}${month}/${day}`
}

/** shortDate と同じ日付の、読み上げの言い方。 */
export function spokenDate(key: string, now = new Date()): string {
  const [year, month, day] = key.split('-').map(Number)
  return `${isThisYear(key, now) ? '' : `${year}年`}${month}月${day}日`
}

/** 「1月1日（金）」の形にする。 */
export function dateName(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return `${month}月${day}日（${'日月火水木金土'[new Date(year, month - 1, day, 12).getDay()]}）`
}
