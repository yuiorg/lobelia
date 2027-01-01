/** リンクを押したときに、弾む動きを見せる。見た目は、.chosen と :active で、それぞれのスタイルシートに書く。 */
export function setUpChosen(links: readonly HTMLAnchorElement[]) {
  // スマホのSafariは、指で触れたことを受け取るページでだけ、:active の見た目を出す
  document.addEventListener('touchstart', () => {}, { passive: true })

  const clear = () => links.forEach((link) => link.classList.remove('chosen'))

  // リンク先はすぐ開き始める。動きは、開くまでの間だけ見せるので、待たせない
  for (const link of links) {
    link.addEventListener('click', (event) => {
      clear()
      // 別のタブで開くときは、このページが残るので印を付けない
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey) link.classList.add('chosen')
    })
  }

  // 「戻る」で帰ってきたときに、押したままの見た目を残さない
  addEventListener('pagehide', clear)
  addEventListener('pageshow', clear)
}
