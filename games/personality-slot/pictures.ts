/** リールの絵。机の引き出しに入っていそうな物を、64×64 の中に描く。 */
const PICTURES = {
  rocket: `<path d="M26 47h12l-6 14z" fill="#f59a23"/><path d="M29 47h6l-3 8z" fill="#ffe27a"/>
    <path d="M22 32L11 43v9l12-6zM42 32l11 11v9l-12-6z" fill="#3b78cf"/>
    <path d="M32 4C43 13 45 30 40 48H24C19 30 21 13 32 4z" fill="#fff"/>
    <path d="M32 4C37 8 40 13 41.500 19H22.500C24 13 27 8 32 4z" fill="#e5553f"/>
    <circle cx="32" cy="29" r="5.500" fill="#7cc4ee"/>`,
  loupe: `<path d="M39 39L56 56" stroke-width="13"/><path d="M41 41L56 56" stroke="#c98243" stroke-width="7"/>
    <circle cx="26" cy="26" r="19" fill="#c9eaf9"/><circle cx="26" cy="26" r="19" stroke="#f2b632" stroke-width="5"/>
    <circle cx="26" cy="26" r="21.500"/><path d="M15 25c0-6 4-10 9-11" stroke="#fff" stroke-width="4"/>`,
  dice: `<g transform="rotate(-10 32 32)"><rect x="10" y="10" width="44" height="44" rx="10" fill="#fff"/>
    <g stroke="none" fill="#22304a"><circle cx="21" cy="21" r="4.500"/><circle cx="43" cy="21" r="4.500"/><circle cx="21" cy="43" r="4.500"/><circle cx="43" cy="43" r="4.500"/></g>
    <circle cx="32" cy="32" r="5.500" fill="#e5553f" stroke="none"/></g>`,
  turtle: `<path d="M12 42l-7 4 8 2z" fill="#a5cf4c"/><path d="M15 43v9a4 4 0 0 0 8 0v-7zM37 45v7a4 4 0 0 0 8 0v-9z" fill="#a5cf4c"/>
    <path d="M44 44V34c0-7 4-11 9-11s8 4 8 8-3 7-7 7c-1 5-4 8-10 8z" fill="#a5cf4c"/>
    <path d="M9 45C9 28 17 17 29 17s20 11 20 28z" fill="#3f9b6d"/><path d="M21 31l8-6 8 6-3 9H24zM29 17v8M21 31l-9 1M37 31l9 1"/>
    <circle cx="54.500" cy="29.500" r="2" fill="#22304a" stroke="none"/>`,
  crayon: `<g transform="rotate(40 32 32)"><path d="M23 18L29 4h6l6 14z" fill="#f06a8a"/><path d="M23 18h18v42H23z" fill="#f06a8a"/>
    <path d="M23 25h18v28H23z" fill="#ffd3de"/><path d="M27 34c3-4 7 4 10 0M27 43c3-4 7 4 10 0" stroke="#d9436a"/></g>`,
  book: `<path d="M5 15v38l27 4 27-4V15L32 19z" fill="#3b78cf"/><path d="M9 11c9-2 17 0 23 5v37c-6-5-14-7-23-5z" fill="#fff"/><path d="M55 11c-9-2-17 0-23 5v37c6-5 14-7 23-5z" fill="#fff"/>
    <path d="M15 20c4-.5 8 0 11 2M15 28c4-.5 8 0 11 2M15 36c4-.5 8 0 11 2M38 22c3-2 7-2.500 11-2M38 30c3-2 7-2.500 11-2" stroke="#8ba3c7"/>`,
  ball: `<circle cx="32" cy="32" r="25" fill="#fff"/><path d="M32 7c-9 7-12 15-12 25s3 18 12 25C18 57 7 46 7 32S18 7 32 7z" fill="#3b9fd8"/>
    <path d="M32 7c9 7 12 15 12 25s-3 18-12 25c14 0 25-11 25-25S46 7 32 7z" fill="#f2b632"/><circle cx="32" cy="32" r="25"/>
    <path d="M14 24c1-4 4-7 7-9" stroke="#fff" stroke-width="4"/>`,
  chest: `<path d="M7 29c0-12 5-18 12-18h26c7 0 12 6 12 18z" fill="#c98243"/><path d="M7 29h50v25H7z" fill="#a9652c"/>
    <path d="M14 13v41M50 13v41" stroke="#f2b632" stroke-width="5"/><path d="M7 29c0-12 5-18 12-18h26c7 0 12 6 12 18v25H7zM7 29h50"/>
    <path d="M26 24h12v9a6 6 0 0 1-12 0z" fill="#ffe27a"/><path d="M32 29v4"/>`,
  drum: `<path d="M8 25v22c0 6 11 11 24 11s24-5 24-11V25z" fill="#e5553f"/><path d="M8 29l8 24 8-18 8 23 8-23 8 18 8-24" stroke="#ffe27a"/>
    <path d="M8 25v22c0 6 11 11 24 11s24-5 24-11V25"/><ellipse cx="32" cy="25" rx="24" ry="10" fill="#fffaf0"/>
    <path d="M13 6l16 16M51 6L36 22" stroke-width="6"/><path d="M13 6l16 16M51 6L36 22" stroke="#edc98f" stroke-width="2.500"/>
    <circle cx="29" cy="22" r="3.500" fill="#edc98f"/><circle cx="36" cy="22" r="3.500" fill="#edc98f"/>`,
  magnet: `<path d="M10 20v14a22 22 0 0 0 44 0V20H40v14a8 8 0 0 1-16 0V20z" fill="#e5553f"/>
    <path d="M10 20h14v10H10zM40 20h14v10H40z" fill="#dfe6ee"/><path d="M17 5v8M8 8l3 6M26 8l-3 6M47 5v8M38 8l3 6M56 8l-3 6" stroke="#f2a51e" stroke-width="3"/>`,
  umbrella: `<path d="M32 30v20a6.500 6.500 0 0 0 13 0" stroke-width="7"/><path d="M32 30v20a6.500 6.500 0 0 0 13 0" stroke="#f2b632" stroke-width="3"/>
    <path d="M32 5v6" stroke-width="4"/><path d="M5 35C6 20 17 10 32 10s26 10 27 25c-5-5-13-5-18 0-5-5-13-5-18 0-5-5-13-5-18 0z" fill="#8f7bd6"/>
    <path d="M23 35c0-11 3-19 9-25 6 6 9 14 9 25-5-5-13-5-18 0z" fill="#c9bdf2"/>`,
  balloon: `<path d="M32 47c-5 5 5 7 0 14"/><path d="M32 42l-5 6h10z" fill="#3fae8c"/>
    <path d="M32 4c11 0 18 8 18 18S41 43 32 43 14 32 14 22 21 4 32 4z" fill="#5fcfab"/><path d="M21 21c0-5 3-9 7-10" stroke="#fff" stroke-width="4"/>`,
}

export type Picture = keyof typeof PICTURES

/** 絵の HTML。名前は文字で添えるので、絵は読み上げない。 */
export const picture = (name: Picture) =>
  `<svg class="picture" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#22304a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${PICTURES[name]}</svg>`
