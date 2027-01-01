/**
 * 終わった画面の結果を、1行に1つずつ「得点 1200」のように並べる。idが result-rows の dl に出す。
 * 数だけ、絵だけを1行に詰めると、どれが何の数かわからなくなるので、必ず言葉の見出しを付ける。
 */
export function showResultRows(rows: readonly (readonly [label: string, value: string])[]) {
  const list = document.querySelector<HTMLElement>('#result-rows')!
  list.hidden = rows.length === 0
  list.innerHTML = rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')
}
