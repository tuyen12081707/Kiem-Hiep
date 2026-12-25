import * as THREE from 'three';
import type { FaceMarks } from './CharacterModels';

export interface FaceLook { skin: number; hair: number; lip: number; brow: number; mark: number; beard: number; lash: number; glow?: boolean }
type P = [number, number];
const css = (c: THREE.Color, a = 1): string => `rgba(${[c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
const srgb = (hex: number): THREE.Color => { const c = new THREE.Color(); c.setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, THREE.LinearSRGBColorSpace); return c; };

/** Vẽ lông mày, viền mắt, môi, má hồng, râu, hoa điền lên texture da theo các mốc UV do Blender đo sẵn. */
export function paintFace(m: FaceMarks, look: FaceLook, size = 1024): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const skin = srgb(look.skin), hair = srgb(look.hair), lip = srgb(look.lip), dark = look.lash;
  const warm = skin.clone().lerp(new THREE.Color(0.78, 0.24, 0.18), 0.35), shade = skin.clone().multiplyScalar(0.72).lerp(new THREE.Color(0.4, 0.16, 0.1), 0.18);
  const px = ([u, v]: P): P => [u * size, (1 - v) * size];
  const mm = (x: number): number => (x / 1000) * m.perMeter[1] * size;
  const mir = (p: P[]): P[] => p.map(([u, v]) => [1 - u, v] as P);
  const path = (pts: P[], close = false): void => {
    const q = pts.map(px);
    g.beginPath();
    g.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    g.lineTo(q[q.length - 1][0], q[q.length - 1][1]);
    if (close) g.closePath();
  };
  const soft = (p: P, r: number, c: THREE.Color, a: number, sx = 1): void => {
    const [x, y] = px(p), R = mm(r), gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
    gr.addColorStop(0, css(c, a)); gr.addColorStop(0.55, css(c, a * 0.45)); gr.addColorStop(1, css(c, 0));
    g.save(); g.translate(x, y); g.scale(sx, 1); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.restore();
  };
  /** Nét cọ có độ dày thay đổi theo chiều dài. */
  const brush = (pts: P[], w: (t: number) => number, color: string, dy: (t: number) => number = () => 0): void => {
    const q = pts.map(px), N = 48;
    const at = (t: number): P => { const k = t * (q.length - 1), i = Math.min(q.length - 2, Math.floor(k)), f = k - i, a = q[Math.max(0, i - 1)], b = q[i], c = q[i + 1], d = q[Math.min(q.length - 1, i + 2)]; const h = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f ** 3); return [h(0), h(1) - mm(dy(t))]; };
    const L: P[] = [], R: P[] = [];
    for (let i = 0; i <= N; i++) { const t = i / N, p = at(t), n = at(Math.min(1, t + 0.02)), o = at(Math.max(0, t - 0.02)), l = Math.hypot(n[0] - o[0], n[1] - o[1]) || 1, x = -(n[1] - o[1]) / l, y = (n[0] - o[0]) / l, k = mm(w(t)) / 2; L.push([p[0] + x * k, p[1] + y * k]); R.push([p[0] - x * k, p[1] - y * k]); }
    g.fillStyle = color;
    g.beginPath(); g.moveTo(L[0][0], L[0][1]); for (const p of L) g.lineTo(p[0], p[1]); for (const p of R.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  };

  const blurred = (blur: number, fn: () => void): void => { g.save(); g.filter = `blur(${mm(blur)}px)`; fn(); g.restore(); };

  g.fillStyle = css(skin);
  g.fillRect(0, 0, size, size);
  const flip = (p: P): P => [1 - p[0], p[1]];
  for (const s of [m.cheek, flip(m.cheek)] as P[]) soft(s, 26, warm, 0.34 + 0.16 * dark);
  soft(m.nose, 13, warm, 0.24); soft(m.chin, 13, warm, 0.16);
  for (const f of [false, true]) {
    const S = (p: P[]): P[] => (f ? mir(p) : p), up = S(m.lidUp), lo = S(m.lidLo), eye = f ? flip(m.eye) : m.eye;
    soft([eye[0], eye[1] + 0.018], 21, shade, 0.42, 1.25);
    if (look.mark === 4) { soft([up[up.length - 4][0], up[up.length - 4][1]], 17, srgb(0xc01f1c), 0.75, 1.2); brush([up[up.length - 7], up[up.length - 1], [up[up.length - 1][0] + (f ? -1 : 1) * 0.035, up[up.length - 1][1] + 0.028]], (t) => 3.4 * (1 - t), css(srgb(0xb01512), 0.9)); }
    // Trong viền mi tô sẫm để mép lưới khít với tròng mắt
    path([...up, ...[...lo].reverse()], true); g.fillStyle = css(srgb(0x2a1512), 1); g.fill();
    // Hốc lệ và mí dưới hồng nhẹ
    brush(lo, (t) => 0.8 + 0.7 * t, css(shade.clone().lerp(hair, 0.55), 0.75), () => -0.3);
    // Mi trên dày dần ra đuôi mắt
    const tail = up[up.length - 1], ex = (f ? -1 : 1) * 0.011 * dark;
    brush([...up, [tail[0] + ex, tail[1] + 0.0105 * dark]], (t) => (1.1 + 2.5 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.62)) * (t > 0.93 ? (1 - t) / 0.07 : 1) * (0.55 + 0.45 * dark), css(srgb(0x120a0a), 0.96), () => 0.55);
    // Nếp mí
    brush(up, (t) => 0.75 * Math.sin(t * Math.PI), css(shade.clone().multiplyScalar(0.62), 0.7), () => 3.4);
    // Lông mày: từng sợi chồng lên nền mảng
    const b = S(m.brow), bw = [(t: number): number => 4.4 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8, (t: number): number => 7.6 * (1 - t) ** 0.55 * Math.min(1, 0.45 + t * 5), (t: number): number => 4.9 * Math.min(1, 0.5 + t * 4) * (t > 0.8 ? (1 - t) / 0.2 : 1), (t: number): number => 7.4 * Math.min(1, 0.5 + t * 4) * (1 - t) ** 0.4][look.brow];
    const lift = [(t: number): number => 1.1 * Math.sin(t * Math.PI), (t: number): number => -1.8 + 5.2 * t, (): number => -0.7, (t: number): number => -1 + 2 * t][look.brow];
    const bc = hair.clone().lerp(srgb(0x1a1210), 0.35);
    brush(b, (t) => bw(t) * 0.86, css(bc, 0.62), lift);
    g.lineCap = 'round';
    for (let i = 0; i < 120; i++) {
      const t = ((i * 0.618) % 1) * 0.96, k = t * (b.length - 1), j = Math.min(b.length - 2, Math.floor(k)), fr = k - j, p = px([b[j][0] + (b[j + 1][0] - b[j][0]) * fr, b[j][1] + (b[j + 1][1] - b[j][1]) * fr]), h = bw(t), o = (((i * 0.377) % 1) - 0.5) * h, dir = f ? -1 : 1, len = mm(2.2 + 1.8 * t);
      const x = p[0], y = p[1] - mm(lift(t)) - mm(o), an = 0.95 - t * 0.95;
      g.strokeStyle = css(bc, 0.72); g.lineWidth = mm(0.42);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dir * Math.cos(an) * len, y - Math.sin(an) * len); g.stroke();
    }
  }
  // Chân tóc: phủ màu da đầu rồi tỉa sợi tơ để viền tóc không bị cắt ngang
  if (look.beard !== 3 || look.brow !== 3) {
    const hc = hair.clone().lerp(srgb(0x1a1210), 0.2), l = m.hairline;
    blurred(2.2, () => { path([[l[0][0] - 0.05, 1], ...l.map(([u, v]) => [u, v + 0.012] as P), [l[l.length - 1][0] + 0.05, 1]], true); g.fillStyle = css(hc, 0.92); g.fill(); });
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const t = (i * 0.618) % 1, k = t * (l.length - 1), j = Math.min(l.length - 2, Math.floor(k)), a = l[j], b = l[j + 1], f = k - j, p = px([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.004]), o = (i * 0.377) % 1, x = (t - 0.5) * 2;
      g.strokeStyle = css(hc, 0.55); g.lineWidth = mm(0.45);
      g.beginPath(); g.moveTo(p[0], p[1] + mm(1 + 3.2 * o)); g.quadraticCurveTo(p[0] - mm(x), p[1] - mm(3), p[0] - mm(x * 3), p[1] - mm(9)); g.stroke();
    }
  }
  // Môi
  blurred(0.5, () => { path([...m.lipUp, ...[...m.lipLo].reverse()], true); g.fillStyle = css(lip.clone().lerp(skin, 0.18), 0.92); g.fill(); });
  blurred(0.7, () => { path([...m.lipUp, ...[...m.lipMid].reverse()], true); g.fillStyle = css(lip.clone().multiplyScalar(0.62), 0.4); g.fill(); });
  brush(m.lipMid, (t) => 0.95 * Math.sin(Math.PI * t), css(lip.clone().multiplyScalar(0.28), 0.9));
  soft([m.lipLo[10][0], (m.lipLo[10][1] * 0.55 + m.lipMid[10][1] * 0.45)], 4.6, new THREE.Color(1, 0.86, 0.82), 0.42, 1.9);
  soft([m.lipLo[10][0], m.lipLo[10][1] - 0.014], 8, shade, 0.38, 1.5);

  // Râu
  if (look.beard > 0) {
    const bc = hair.clone().lerp(srgb(0x1a1210), 0.3), L = m.lipUp[0], R = m.lipUp[20];
    const jaw: P[] = Array.from({ length: 15 }, (_, i) => { const t = i / 14 * 2 - 1; return [0.5 + t * 0.21, m.chin[1] + 0.02 + t * t * 0.15]; });
    if (look.beard === 1) { blurred(4, () => { path([...jaw, [0.66, m.nose[1] - 0.09], [0.5, m.lipLo[10][1] - 0.02], [0.34, m.nose[1] - 0.09]], true); g.fillStyle = css(bc, 0.2); g.fill(); brush([[L[0] - 0.012, L[1] + 0.004], m.philtrum, [R[0] + 0.012, R[1] + 0.004]], () => 7, css(bc, 0.24)); }); }
    if (look.beard >= 2) for (const s of [-1, 1]) for (let i = 0; i < 90; i++) {
      const t = (i * 0.618) % 1, o = ((i * 0.377) % 1), cx = 0.5, e = s < 0 ? L : R, p = px([cx + (e[0] - cx) * (0.10 + 1.12 * t), m.philtrum[1] - 0.004 - 0.020 * t ** 1.8 + 0.010 * o - 0.010 * t]);
      g.strokeStyle = css(bc, 0.8); g.lineWidth = mm(0.5); g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] + s * mm(2.5), p[1] + mm(0.6), p[0] + s * mm(4.6), p[1] + mm(2.2 + 2 * t)); g.stroke();
    }
    if (look.beard === 3) for (let i = 0; i < 170; i++) { const t = ((i * 0.618) % 1) * 2 - 1, o = (i * 0.377) % 1, p = px([0.5 + t * 0.040 * (1 - o * 0.45), m.lipLo[10][1] - 0.022 - o * 0.050]); g.strokeStyle = css(bc, 0.8); g.lineWidth = mm(0.5); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] - t * mm(1.5), p[1] + mm(5)); g.stroke(); }
  }
  // Dấu ấn trên mặt
  const [fx, fy] = px(m.forehead);
  if (look.mark === 1) { g.fillStyle = css(srgb(0xc2202a), 0.95); for (let i = 0; i < 5; i++) { g.save(); g.translate(fx, fy); g.rotate((i / 5) * Math.PI * 2); g.beginPath(); g.ellipse(0, -mm(3), mm(1.6), mm(2.7), 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = css(srgb(0xf2c14e)); g.beginPath(); g.arc(fx, fy, mm(1.1), 0, 7); g.fill(); }
  if (look.mark === 2) { g.fillStyle = css(srgb(0xd8401c), 0.95); for (const [x, h, w] of [[0, 13, 3.2], [-3.4, 8, 2.2], [3.4, 8, 2.2]]) { g.beginPath(); g.moveTo(fx + mm(x), fy - mm(h - 4)); g.quadraticCurveTo(fx + mm(x + w), fy + mm(1), fx + mm(x * 0.5), fy + mm(4.5)); g.quadraticCurveTo(fx + mm(x - w), fy + mm(1), fx + mm(x), fy - mm(h - 4)); g.fill(); } }
  if (look.mark === 3) { const e = m.eye, s: P[] = [[e[0] + 0.008, e[1] + 0.13], [e[0] + 0.002, e[1] + 0.04], [e[0] - 0.004, e[1] - 0.05], [e[0] - 0.014, e[1] - 0.13]]; blurred(0.5, () => brush(s, (t) => 2.8 * Math.sin(Math.PI * t), css(srgb(0x9a4a3e), 0.75))); brush(s, (t) => 1.0 * Math.sin(Math.PI * t), css(srgb(0xf0c8b8), 0.8)); }
  if (look.mark === 5) for (const s of [-1, 1]) for (const [y, l] of [[-0.05, 0.10], [-0.085, 0.13], [-0.12, 0.09]]) { const x = 0.5 + s * 0.30; brush([[x, m.eye[1] + y + 0.02], [x - s * l * 0.5, m.eye[1] + y - 0.004], [x - s * l, m.eye[1] + y + 0.012]], (t) => 3.4 * (1 - t), css(srgb(0x5a0a14), 0.9)); }
  return cv;
}
export function faceTexture(cv: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
