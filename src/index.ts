// スマホのSafariは、指で触れたことを受け取るページでだけ、:active の見た目を出す
document.addEventListener('touchstart', () => {}, { passive: true })

const links = [...document.querySelectorAll<HTMLAnchorElement>('li a, .desk a')]
const clear = () => links.forEach((link) => link.classList.remove('chosen'))

// ゲームはすぐ開き始める。動きは、開くまでの間だけ見せるので、待たせない
for (const link of links) {
  link.addEventListener('click', (event) => {
    clear()
    // 別のタブで開くときは、一覧が残るので印を付けない
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) link.classList.add('chosen')
  })
}

// 「戻る」で帰ってきたときに、押したままの見た目を残さない
addEventListener('pagehide', clear)
addEventListener('pageshow', clear)
