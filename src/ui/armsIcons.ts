import type { ArmsId } from '../core/arms';

/** Biểu tượng riêng của từng binh khí cho bốn nút: đánh thường, Q, E, R. Trường kiếm dùng bộ gốc ở icons.ts. */
export type ArmsIcon = 'combo' | 'wave' | 'dash' | 'swords';
const svg = (body: string): string => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
const use = (id: string) => (x: number, y: number, rot = 0, k = 1, o = 1): string => `<use href="#ic-${id}" transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" opacity="${o}"/>`;
const spear = use('spear'), axe = use('axe'), fang = use('fang'), arrow = use('arrow'), orb = use('orb'), knife = use('knife'), bow = use('bow');
const around = (n: number, f: (deg: number, i: number) => string): string => Array.from({ length: n }, (_, i) => f((i * 360) / n, i)).join('');
const line = (d: string, c: string, w = 2.4, o = 1): string => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
/** Hình binh khí vẽ một lần, mũi hướng lên, tâm ở gốc tọa độ. Đặt chung chỗ với ICON_DEFS. */
export const ARMS_DEFS = `
<g id="ic-spear"><path d="M-1.6-9H1.6V31H-1.6Z" fill="#8a3a1c" stroke="#2a0c06" stroke-width=".7"/><path d="M-6.500-8C-9-2-7 4-4.500 7C-3 3-1 1 0 1C1 1 3 3 4.500 7C7 4 9-2 6.500-8Z" fill="#ff4a36" stroke="#6a0c08" stroke-width=".8"/><path d="M0-31L5.600-18L2.600-9H-2.600L-5.600-18Z" fill="url(#ic-steel)" stroke="#2a1010" stroke-width=".9"/></g>
<g id="ic-axe"><path d="M-2.200-24H2.200V30H-2.200Z" fill="#6a3c1a" stroke="#241004" stroke-width=".8"/><path d="M2-21C12-28 20-24 23-14C22-4 14 2 2-3Z" fill="url(#ic-gold)" stroke="#4a2606" stroke-width="1.200"/><path d="M-2-21C-12-28-20-24-23-14C-22-4-14 2-2-3Z" fill="url(#ic-gold)" stroke="#4a2606" stroke-width="1.200"/><path d="M23-14C22-4 14 2 2-3M-23-14C-22-4-14 2-2-3" stroke="#fff6dc" stroke-width="1.600" fill="none"/></g>
<g id="ic-fang"><path d="M0-27C7-18 6-4 3 8H-3C-4-4-6-16 0-27Z" fill="url(#ic-steel)" stroke="#2c0a34" stroke-width=".9"/><path d="M-6.500 8H6.500V12H-6.500Z" fill="#e88cff"/><path d="M-2 12H2V22H-2Z" fill="#4a1a5a"/><circle cy="25" r="3.400" fill="none" stroke="#e88cff" stroke-width="1.800"/></g>
<g id="ic-arrow"><path d="M-1.300-16H1.300V24H-1.300Z" fill="#e8d2a0" stroke="#3a2a08" stroke-width=".5"/><path d="M0-30L5.500-15L0-18.500L-5.500-15Z" fill="#fff" stroke="#2a3a08" stroke-width=".9"/><path d="M0 13L6 19V28L0 23L-6 28V19Z" fill="#c8f050" stroke="#3a5a08" stroke-width=".8"/></g>
<g id="ic-bow"><path d="M-4-29C15-20 15 20-4 29" stroke="#3a2006" stroke-width="6.500" fill="none" stroke-linecap="round"/><path d="M-4-29C15-20 15 20-4 29" stroke="#d89a3c" stroke-width="3.800" fill="none" stroke-linecap="round"/><path d="M10-6V6" stroke="#c8f050" stroke-width="5"/></g>
<radialGradient id="ic-pearl" cx=".38" cy=".34"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#a8ccff"/><stop offset="1" stop-color="#2c4ce0"/></radialGradient>
<g id="ic-orb"><circle r="12" fill="#7aa8ff" opacity=".28"/><circle r="8.500" fill="url(#ic-pearl)" stroke="#e4eeff" stroke-width="1"/></g>
<g id="ic-knife"><path d="M0-22L5-6L2.200 4H-2.200L-5-6Z" fill="url(#ic-steel)" stroke="#0c2434" stroke-width=".9"/><path d="M-1.600 4H1.600V13H-1.600Z" fill="#24485e"/><circle cy="16.500" r="3.200" fill="none" stroke="#9fe0ff" stroke-width="1.800"/></g>`;
const cup = '#ffb08a', gold = '#ffd98a', pink = '#f0a8ff', leaf = '#d8ff7a', sky = '#b4ccff', ice = '#b8ecff';
const rock = '<path d="M4 52L16 46L25 53L32 45L40 53L49 46L60 52V60H4Z" fill="#7a4a1e" stroke="#ffd08a" stroke-width="1.400"/>';
export const ARMS_ICONS: Record<Exclude<ArmsId, 'kiem'>, Record<ArmsIcon, string>> = {
  thuong: {
    combo: svg(`${line('M6 48L26 28M14 58L36 36', cup, 2.6, 0.7)}${spear(35, 29, 45, 1.05)}`),
    wave: svg(`${[-52, 52, -26, 26].map((d) => `<g transform="rotate(${d} 32 60)">${spear(32, 32, 0, 0.72, 0.75)}</g>`).join('')}${spear(32, 30, 0, 0.95)}`),
    dash: svg(`<path d="M3 44C12 32 20 52 30 40C38 30 34 24 44 20" stroke="#ff5a3c" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M3 44C12 32 20 52 30 40C38 30 34 24 44 20" stroke="${gold}" stroke-width="2.200" stroke-dasharray="3 4" fill="none"/>${spear(45, 20, 56, 0.72)}${line('M6 20H22M4 58H26', cup, 2.4, 0.8)}`),
    swords: svg(`<ellipse cx="32" cy="52" rx="28" ry="8" fill="#4a0c08" stroke="${cup}" stroke-width="1.800"/><ellipse cx="32" cy="52" rx="16" ry="4.500" fill="none" stroke="${gold}" stroke-width="1.500"/>${spear(10, 38, -14, 0.5, 0.85)}${spear(54, 38, 14, 0.5, 0.85)}${spear(32, 26, 180, 0.95)}`),
  },
  trong: {
    combo: svg(`<path d="M6 40C16 58 44 60 58 40C46 50 20 50 6 40Z" fill="${gold}" opacity=".75"/>${axe(32, 30, 32, 0.95)}`),
    wave: svg(`${rock}<path d="M32 60L26 48L36 42L28 32" stroke="#ff8a2a" stroke-width="4" fill="none"/>${axe(36, 22, 158, 0.78)}`),
    dash: svg(`<path d="M12 18C4 12 4 4 10 2C10 10 18 12 24 14H42C48 12 56 10 56 2C62 6 61 13 53 18L49 34C47 46 41 56 33 56C25 56 19 46 17 34Z" fill="url(#ic-gold)" stroke="#4a2606" stroke-width="1.500"/><circle cx="25" cy="28" r="2.800" fill="#3a1204"/><circle cx="41" cy="28" r="2.800" fill="#3a1204"/><path d="M27 45H39" stroke="#3a1204" stroke-width="3"/><circle cx="33" cy="51" r="4" fill="none" stroke="#fff0c0" stroke-width="2"/>`),
    swords: svg(`<path d="M8 46L24 14L32 26L42 8L58 46Z" fill="#8a5a2a" stroke="#ffd08a" stroke-width="1.500"/><path d="M33 4L27 24L37 30L29 50" stroke="#fff0c0" stroke-width="3.500" fill="none"/>${rock}${around(5, (d) => `<path d="M32 38L34 52H30Z" fill="${gold}" transform="rotate(${d - 144} 32 56)"/>`)}`),
  },
  song: {
    combo: svg(`${line('M8 14C22 18 42 34 54 54', pink, 2, 0.7)}${fang(24, 34, -38, 0.95)}${fang(40, 34, 38, 0.95)}`),
    wave: svg(`<path d="M8 8C32 8 46 28 38 56C36 34 26 18 8 8Z" fill="#d66aff" stroke="#ffe6ff" stroke-width="1.200"/><path d="M56 8C32 8 18 28 26 56C28 34 38 18 56 8Z" fill="#f4c4ff" stroke="#fff" stroke-width="1.200" opacity=".92"/>`),
    dash: svg(`<g fill="#c46aff"><path d="M12 58C10 40 12 30 18 24A7 7 0 1 1 27 24C33 30 33 42 31 58Z" opacity=".35"/></g><g fill="#f6dcff"><path d="M32 60C30 40 32 30 38 24A7.500 7.500 0 1 1 48 24C54 30 56 42 54 60Z"/></g><path d="M37 19H49" stroke="#5a1a6a" stroke-width="3"/>${fang(24, 42, 62, 0.6)}`),
    swords: svg(`${around(8, (d, i) => `<g transform="rotate(${d + 12} 32 32)"><path d="M32 3C40 10 41 18 36 27C37 18 36 10 32 3Z" fill="${i % 2 ? '#f4c4ff' : '#c050f0'}"/></g>`)}<circle cx="32" cy="32" r="6" fill="#2a0a34" stroke="${pink}" stroke-width="2"/>`),
  },
  cung: {
    combo: svg(`${bow(34, 32, 0, 0.98)}${line('M30 4L18 32L30 60', '#f4f0d8', 1.6)}${arrow(38, 32, 90, 0.82)}`),
    wave: svg(`<circle cx="46" cy="18" r="13" fill="none" stroke="${leaf}" stroke-width="2.200" opacity=".8"/><circle cx="36" cy="28" r="9" fill="none" stroke="${leaf}" stroke-width="2" opacity=".55"/>${line('M4 46L20 34M10 58L26 42', leaf, 2.4, 0.7)}${arrow(36, 28, 45, 1.12)}`),
    dash: svg(`${line('M8 54C4 34 14 22 30 20', leaf, 4)}<path d="M4 44L8 58L18 48Z" fill="${leaf}"/>${arrow(43, 14, 90, 0.52)}${arrow(45, 30, 90, 0.52)}${arrow(43, 46, 90, 0.52)}`),
    swords: svg(`<ellipse cx="32" cy="54" rx="27" ry="6.500" fill="#1e3a08" stroke="${leaf}" stroke-width="1.800"/>${arrow(12, 24, 180, 0.6, 0.85)}${arrow(52, 24, 180, 0.6, 0.85)}${arrow(22, 32, 180, 0.72, 0.95)}${arrow(42, 32, 180, 0.72, 0.95)}${arrow(32, 24, 180, 0.8)}`),
  },
  truong: {
    combo: svg(`<path d="M12 60L36 24" stroke="#4a2a5a" stroke-width="5" stroke-linecap="round"/><path d="M12 60L36 24" stroke="#c8a4f0" stroke-width="1.800" stroke-linecap="round"/><path d="M34 27C24 20 26 6 40 4C54 4 60 18 51 26" fill="none" stroke="url(#ic-gold)" stroke-width="4.500" stroke-linecap="round"/>${orb(42, 17, 0, 0.95)}`),
    wave: svg(`${['#ffd76a', '#6fe08a', '#5ab4ff', '#ff6a3c', '#c98a4a'].map((c, i) => `<g transform="rotate(${i * 72} 32 32)">${line('M20 12C24 8 28 7 32 9', c, 2.2, 0.6)}<circle cx="32" cy="12" r="7.500" fill="${c}" stroke="#fff" stroke-width="1.400"/><circle cx="30" cy="10" r="2.200" fill="#fff" opacity=".85"/></g>`).join('')}<circle cx="32" cy="32" r="5" fill="#e4eeff"/>`),
    dash: svg(`<ellipse cx="17" cy="50" rx="14" ry="5" fill="none" stroke="${sky}" stroke-width="2"/><ellipse cx="47" cy="50" rx="14" ry="5" fill="#1c2c7a" stroke="#fff" stroke-width="2"/><path d="M12 46V12M17 46V6M22 46V16" stroke="${sky}" stroke-width="2.400" stroke-dasharray="4 4" opacity=".75"/><path d="M42 47V22A5.500 5.500 0 1 1 52 22V47Z" fill="url(#ic-pearl)" stroke="#fff" stroke-width="1"/>${line('M22 26C28 20 32 20 37 25M37 25L31 26M37 25L37 19', '#fff', 2.2)}`),
    swords: svg(`<circle cx="32" cy="32" r="28" fill="none" stroke="${sky}" stroke-width="2" stroke-dasharray="12 4"/><circle cx="32" cy="32" r="22" fill="#16205c"/><path d="M32 10A22 22 0 0 1 32 54A11 11 0 0 1 32 32A11 11 0 0 0 32 10Z" fill="#f0f4ff"/><circle cx="32" cy="21" r="3.600" fill="#f0f4ff"/><circle cx="32" cy="43" r="3.600" fill="#16205c"/>`),
  },
  phi: {
    combo: svg(`${line('M6 44L18 34M12 56L26 42M26 60L36 46', ice, 2.2, 0.7)}${knife(24, 24, 28, 0.85)}${knife(38, 28, 45, 0.95)}${knife(46, 44, 62, 0.85)}`),
    wave: svg(`${[-60, -40, -20, 0, 20, 40, 60].map((d) => `<g transform="rotate(${d} 32 62)">${knife(32, 22, 0, d ? 0.72 : 0.9, d ? 0.85 : 1)}</g>`).join('')}`),
    dash: svg(`<path d="M10 34C10 12 44 6 54 24M54 24L45 24M54 24L56 14" stroke="${ice}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M54 36C50 56 18 60 10 42M10 42L19 43M10 42L6 52" stroke="${ice}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/><path d="M16 22C30 22 42 32 46 48C38 42 32 40 26 42C26 34 22 28 16 22Z" fill="url(#ic-steel)" stroke="#0c2434" stroke-width="1.200"/>`),
    swords: svg(`${around(8, (d) => `<g transform="rotate(${d} 32 32)">${knife(32, 13, 180, 0.62)}</g>`)}<circle cx="32" cy="32" r="7" fill="#0c2c40" stroke="${ice}" stroke-width="2"/><path d="M32 28L35 32L32 36L29 32Z" fill="#fff"/>`),
  },
};
