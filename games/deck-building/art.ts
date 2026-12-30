import type { Kind } from './cards.ts'
import type { EnemyId } from './enemies.ts'

const svg = (size: number, body: string) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`

/** 白目と黒目。x は顔の中心から目までの幅。 */
const eyes = (y: number, x: number, r = 7) =>
  [60 - x, 60 + x].map((cx) => `<circle cx="${cx}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${cx}" cy="${y + 1}" r="${r / 2}" fill="#1d2433"/>`).join('')
/** 怒った眉 */
const brows = (y: number, x: number) =>
  `<path d="M${60 - x - 8} ${y - 5}l14 6M${60 + x + 8} ${y - 5}l-14 6" stroke="#1d2433" stroke-width="4" stroke-linecap="round"/>`

const ENEMY_ART: Record<EnemyId, string> = {
  slime: `<path d="M60 22c8 16 42 30 42 58 0 18-16 24-42 24s-42-6-42-24c0-28 34-42 42-58z" fill="#4fb3d9"/>
    <path d="M36 62c2-8 8-14 14-18" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round" fill="none"/>
    ${eyes(72, 15)}<path d="M50 88q10 8 20 0" stroke="#1d2433" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  mushroom: `<path d="M42 62h36l6 34q-24 14-48 0z" fill="#f3e3c8"/><path d="M12 64c0-28 22-46 48-46s48 18 48 46c0 8-96 8-96 0z" fill="#8d4fb0"/>
    <g fill="#e9c9f7"><circle cx="38" cy="44" r="8"/><circle cx="64" cy="32" r="7"/><circle cx="86" cy="50" r="8"/></g>
    ${eyes(80, 10, 5)}${brows(74, 10)}<path d="M54 94q6-5 12 0" stroke="#1d2433" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  bee: `<g fill="#cfe4f7" stroke="#8fb2d3" stroke-width="2"><ellipse cx="34" cy="36" rx="24" ry="14" transform="rotate(28 34 36)"/><ellipse cx="86" cy="36" rx="24" ry="14" transform="rotate(-28 86 36)"/></g>
    <path d="M60 114l-7-14h14z" fill="#1d2433"/><ellipse cx="60" cy="72" rx="27" ry="33" fill="#f2b630"/>
    <path d="M34 80h52M38 92h44" stroke="#1d2433" stroke-width="8"/>
    <path d="M50 42q-4-16-14-18M70 42q4-16 14-18" stroke="#1d2433" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${eyes(60, 11)}${brows(52, 11)}`,
  bear: `<g fill="#7a4f33"><circle cx="28" cy="32" r="15"/><circle cx="92" cy="32" r="15"/><path d="M16 112c0-20 10-30 44-30s44 10 44 30z"/><circle cx="60" cy="58" r="42"/></g>
    <g fill="#b98560"><circle cx="28" cy="32" r="7"/><circle cx="92" cy="32" r="7"/><ellipse cx="60" cy="72" rx="20" ry="16"/></g>
    <ellipse cx="60" cy="64" rx="7" ry="5" fill="#1d2433"/><path d="M46 78q14-8 28 0l-4 6-5-4-5 5-5-5-5 4z" fill="#fff"/>
    ${eyes(48, 17)}${brows(40, 17)}`,
  bat: `<g fill="#5b4a86"><path d="M46 58C34 34 16 34 4 40c8 4 8 12 8 20 8-2 12 2 14 10 6-4 12-2 20 6z"/><path d="M74 58c12-24 30-24 42-18-8 4-8 12-8 20-8-2-12 2-14 10-6-4-12-2-20 6z"/>
    <path d="M42 48l-2-22 14 12h12l14-12-2 22z"/><circle cx="60" cy="64" r="24"/></g>
    ${eyes(60, 10, 6)}${brows(53, 10)}<path d="M50 74h20l-4 9-3-7h-6l-3 7z" fill="#fff"/>`,
  spider: `<g stroke="#3c3f55" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M40 62L18 44 8 62M38 72L14 66 6 88M42 82L22 86l-8 22M80 62l22-18 10 18M82 72l24-6 8 22M78 82l20 4 8 22"/></g>
    <circle cx="60" cy="46" r="27" fill="#4b4f6b"/><path d="M60 26l7 11-7 11-7-11z" fill="#e2574c"/><circle cx="60" cy="76" r="22" fill="#5d6283"/>
    ${eyes(74, 9, 6)}<g fill="#fff"><circle cx="47" cy="62" r="3"/><circle cx="73" cy="62" r="3"/><path d="M52 88l4 9 3-9zM68 88l-4 9-3-9z"/></g>`,
  golem: `<g fill="#8b93a3"><rect x="4" y="50" width="22" height="46" rx="8"/><rect x="94" y="50" width="22" height="46" rx="8"/><rect x="34" y="88" width="20" height="24" rx="5"/><rect x="66" y="88" width="20" height="24" rx="5"/></g>
    <rect x="24" y="42" width="72" height="54" rx="10" fill="#a5adbc"/><rect x="36" y="12" width="48" height="38" rx="8" fill="#b9c0cd"/>
    <path d="M34 60l12 8-6 10M80 88l-8-10 8-8" stroke="#737b8c" stroke-width="3" fill="none"/>
    <g fill="#ffb347"><rect x="44" y="26" width="11" height="8" rx="2"/><rect x="65" y="26" width="11" height="8" rx="2"/></g><path d="M50 42h20" stroke="#5a6273" stroke-width="4"/>`,
  eye: `<g stroke="#8a2f4b" stroke-width="7" stroke-linecap="round" fill="none"><path d="M36 28Q26 20 26 8M60 22V6M84 28q10-8 10-20M30 92q-8 6-8 18M60 98v14M90 92q8 6 8 18"/></g>
    <circle cx="60" cy="60" r="42" fill="#c04a6b"/><ellipse cx="60" cy="60" rx="34" ry="27" fill="#fff"/><circle cx="60" cy="60" r="17" fill="#e0a21c"/>
    <ellipse cx="60" cy="60" rx="6" ry="15" fill="#1d2433"/><path d="M28 54l9 4M92 54l-9 4M32 70l7-3M88 70l-7-3" stroke="#e2574c" stroke-width="2.500"/>
    <path d="M22 44q38-34 76 0-38-14-76 0z" fill="#9c3754"/>`,
  armor: `<path d="M60 4q14 6 10 20H54q-8-12 6-20z" fill="#d1453b"/><path d="M24 112q-4-44 14-52h44q18 8 14 52z" fill="#6c7a94"/>
    <g fill="#8f9db6"><circle cx="28" cy="70" r="14"/><circle cx="92" cy="70" r="14"/><path d="M34 60V44q0-24 26-24t26 24v16q-26 12-52 0z"/></g>
    <path d="M38 42h44v9H38z" fill="#1d2433"/><g fill="#ff6b57"><circle cx="50" cy="46.500" r="3.500"/><circle cx="70" cy="46.500" r="3.500"/></g>
    <path d="M60 52v12M50 56v6M70 56v6" stroke="#4a566e" stroke-width="3"/><path d="M60 74v36" stroke="#4a566e" stroke-width="3"/>
    <path d="M106 112V40l4-14 4 14v72z" fill="#c9d3e4"/><path d="M100 84h20" stroke="#a37a2c" stroke-width="6"/>`,
  ghost: `<path d="M20 108V58q0-42 40-42t40 42v50l-13-11-13 11-14-11-14 11-13-11z" fill="#dfe6f7" stroke="#a9b8dc" stroke-width="3"/>
    <g fill="#36406b"><ellipse cx="46" cy="54" rx="7" ry="10"/><ellipse cx="74" cy="54" rx="7" ry="10"/><ellipse cx="60" cy="78" rx="8" ry="11"/></g>
    <g fill="#8fd4ff"><circle cx="46" cy="55" r="3"/><circle cx="74" cy="55" r="3"/></g><path d="M20 70q-12 0-14-12M100 70q12 0 14-12" stroke="#a9b8dc" stroke-width="8" stroke-linecap="round" fill="none"/>`,
  wizard: `<path d="M22 112q2-46 38-46t38 46z" fill="#3b3560"/><ellipse cx="60" cy="58" rx="24" ry="22" fill="#1d1b33"/>
    <g fill="#ffd34d"><circle cx="51" cy="60" r="5"/><circle cx="69" cy="60" r="5"/></g>
    <path d="M12 52q48-18 96 0-10 8-48 6T12 52z" fill="#5d529c"/><path d="M34 46Q46 10 74 4q-6 10 4 20l8 22q-26-8-52 0z" fill="#5d529c"/><path d="M36 42q24-8 48 0" stroke="#ffd34d" stroke-width="5" fill="none"/>
    <path d="M104 112V52" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><circle cx="104" cy="46" r="9" fill="#d95fd0"/>`,
  king: `<path d="M8 114Q10 62 60 62t52 52z" fill="#7c1f35"/><path d="M34 114q2-34 26-34t26 34z" fill="#2a2440"/>
    <g fill="#e9dcc0"><path d="M30 40Q8 34 10 6q8 16 30 18zM90 40q22-6 20-34-8 16-30 18z"/></g>
    <path d="M28 46q0-28 32-28t32 28q0 38-32 46-32-8-32-46z" fill="#4a3b78"/>
    <path d="M40 22l6-14 7 9 7-12 7 12 7-9 6 14q-20-7-40 0z" fill="#ffd34d"/>
    <g fill="#ff5a45"><path d="M38 46l18 8q-12 8-18-8zM82 46l-18 8q12 8 18-8z"/></g>
    <path d="M44 70q16 10 32 0l-4 9-5-4-4 7h-6l-4-7-5 4z" fill="#fff"/>`,
}

export const enemyArt = (id: EnemyId) => svg(120, ENEMY_ART[id])

const ICONS: Record<Kind, string> = {
  attack: '<path d="M20 3l1 5-10 10-4-4L17 4zM6 13l6 6M3 21l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  guard: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  skill: '<path d="M12 3l2.500 6.500L21 12l-6.500 2.500L12 21l-2.500-6.500L3 12l6.500-2.500z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
}
export const icon = (kind: Kind) => svg(24, ICONS[kind])
