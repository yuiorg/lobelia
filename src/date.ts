/** 端末の日付で「2027-01-01」の形にする。 */
export function dateKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** 「1月1日（金）」の形にする。 */
export function dateName(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return `${month}月${day}日（${'日月火水木金土'[new Date(year, month - 1, day, 12).getDay()]}）`
}
