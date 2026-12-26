import { RADAR, radar, type Mods } from '../core/build';

/** Biểu đồ sáu trục vẽ từ chỉ số thật của đường tu, linh căn và thiên phú. */
export function radarSvg(mods: Mods): string {
  const at = (k: number, r: number): string => { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; return `${(110 + Math.cos(a) * r).toFixed(1)},${(84 + Math.sin(a) * r).toFixed(1)}`; };
  const v = radar(mods), hexagon = (r: number): string => [0, 1, 2, 3, 4, 5].map((k) => at(k, r)).join(' ');
  return `<svg viewBox="0 0 220 168" role="img" aria-label="${RADAR.map((n, i) => `${n} ${Math.round(v[i] * 100)}`).join(', ')}"><polygon class="web" points="${hexagon(56)}"/><polygon class="web" points="${hexagon(37)}"/><polygon class="web" points="${hexagon(18)}"/><polygon class="area" points="${v.map((x, k) => at(k, x * 56)).join(' ')}"/>${RADAR.map((n, k) => { const [x, y] = at(k, 71).split(','); return `<text x="${x}" y="${Number(y) + 4}">${n}</text>`; }).join('')}</svg>`;
}
