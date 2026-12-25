import * as THREE from 'three';
import type { CharacterModel, Piece, Region } from './CharacterModels';
import { JOINTS, type JointName } from './clips';

/** Pháp y dựng bằng code, gắn vào đúng bộ xương của nhân vật: giáp vai xếp lớp, vân kiên, ngọc quan, đai ngọc. Số 0 là không mặc. */
export interface RegaliaDef { name: string; pauldron: { layers: number; point: number; wide: number; rise: number } | null; crown: number; collar: number; /** Hai dải phi bạch bay sau vai. */ streamers: boolean; motif: 'cloud' | 'wave' | 'star' | 'leaf' }
export const REGALIA: RegaliaDef[] = [
  { name: 'Không', pauldron: null, crown: 0, collar: 0, streamers: false, motif: 'cloud' },
  { name: 'Vân Kiếm', pauldron: { layers: 3, point: 0.055, wide: 1, rise: 0.05 }, crown: 1, collar: 0.05, streamers: true, motif: 'cloud' },
  { name: 'Huyền Giáp', pauldron: { layers: 4, point: 0.012, wide: 1.22, rise: 0.012 }, crown: 0.7, collar: 0.075, streamers: false, motif: 'wave' },
  { name: 'Tinh Bào', pauldron: null, crown: 1.35, collar: 0.1, streamers: true, motif: 'star' },
  { name: 'Linh Vũ', pauldron: { layers: 2, point: 0.09, wide: 0.9, rise: 0.075 }, crown: 0.85, collar: 0.06, streamers: true, motif: 'leaf' },
];
type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

function piece(region: Region, geo: THREE.BufferGeometry, w: [JointName, number][]): Piece {
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  const n = geo.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) w.forEach(([j, k], q) => { si[i * 4 + q] = JOINTS.indexOf(j); sw[i * 4 + q] = k; });
  return { part: 'base', region, count: n, position: geo.attributes.position.array as Float32Array, normal: geo.attributes.normal.array as Float32Array, uv: new Float32Array(n * 2), ao: new Float32Array(n).fill(1), skinIndex: si, skinWeight: sw, index: Uint32Array.from((geo.index as THREE.BufferAttribute).array), morphs: {} };
}
/** Lưới điểm P[hàng][cột] thành mặt cong, pháp tuyến quay ra xa tâm. */
function sheet(P: V[][], center: V): THREE.BufferGeometry {
  const a = P.length, b = P[0].length, g = new THREE.BufferGeometry(), idx: number[] = [];
  for (let i = 0; i < a - 1; i++) for (let j = 0; j < b - 1; j++) { const k = i * b + j; idx.push(k, k + b, k + 1, k + 1, k + b, k + b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat().flatMap((p) => [p.x, p.y, p.z]), 3)); g.setIndex(idx); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal; let s = 0;
  for (let i = 0; i < p.count; i++) s += (p.getX(i) - center.x) * n.getX(i) + (p.getY(i) - center.y) * n.getY(i) + (p.getZ(i) - center.z) * n.getZ(i);
  if (s < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const cord = (pts: V[], r: number, seg = 18): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 5, false);
const disc = (r: number, d: number, at: V): THREE.BufferGeometry => new THREE.LatheGeometry([[0.0008, d], [r * 0.7, d * 0.95], [r, d * 0.55], [r, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 20).rotateX(Math.PI / 2).translate(at.x, at.y, at.z);
/** Phiến mỏng hình lá, gốc ở at, mọc theo hướng dir. */
function blade(at: V, dir: V, len: number, width: number, bend: V): THREE.BufferGeometry {
  const side = dir.clone().cross(v3(0, 0, 1)).normalize(), P: V[][] = [];
  if (side.lengthSq() < 0.5) side.set(1, 0, 0);
  const out = side.clone().cross(dir).normalize();
  for (let i = 0; i <= 8; i++) { const t = i / 8, w = width * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.8 + 0.0006, c = at.clone().addScaledVector(dir, len * t).addScaledVector(bend, t * t); P.push([-1, -0.5, 0, 0.5, 1].map((u) => c.clone().addScaledVector(side, u * w).addScaledVector(out, (1 - u * u) * w * 0.35))); }
  return sheet(P, at.clone().addScaledVector(out, -1));
}

const CACHE = new Map<string, Piece[]>();
export function regaliaPieces(kind: number, id: string, model: CharacterModel, hat: boolean): Piece[] {
  const key = `${kind}|${id}|${hat}`, hit = CACHE.get(key), d = REGALIA[kind];
  if (hit) return hit;
  const out: Piece[] = [], b = model.bind;
  if (!d || kind === 0) return out;
  if (d.pauldron) for (const s of ['R', 'L'] as const) {
    const { layers, point, wide, rise } = d.pauldron, sx = s === 'R' ? -1 : 1, A = b[`sh${s}`], ax = b[`el${s}`].clone().sub(A).normalize(), up = v3(sx, 0.95, 0), outv = up.addScaledVector(ax, -up.dot(ax)).normalize(), fw = ax.clone().cross(outv), c = A.clone().addScaledVector(ax, 0.03);
    for (let i = layers - 1; i >= 0; i--) {
      const P: V[][] = [], edge: V[] = [], k = 0.55 + (0.3 * i) / Math.max(1, layers - 1), w: [JointName, number][] = [[`sh${s}`, k], ['chest', 1 - k]];
      for (let q = 0; q <= 16; q++) {
        const a = (-1.3 + (q / 16) * 2.6) * Math.min(1.1, wide), tip = Math.max(0, Math.cos(a)) ** 3, row: V[] = [];
        for (const [u, lift] of [[0, -0.004], [0, 0.004], [0.35, 0.009], [0.75, 0.012], [1, 0.02], [1.03, 0.012]]) {
          const r = 0.077 * wide + 0.008 * i + lift + 0.012 * u + rise * tip * u * u * (1.15 - i * 0.2);
          row.push(A.clone().addScaledVector(ax, -0.022 + i * 0.036 + u * (0.056 + point * tip)).addScaledVector(outv, Math.cos(a) * r).addScaledVector(fw, Math.sin(a) * r * 0.95));
        }
        P.push(row); edge.push(row[4]);
      }
      out.push(piece(i % 2 ? 'robe2' : 'metal', sheet(P, c), w), piece('trim', cord(edge, 0.0036, 32), w));
    }
    const stud = A.clone().addScaledVector(outv, 0.1 * wide).addScaledVector(ax, 0.002);
    out.push(piece('gem', new THREE.SphereGeometry(0.013, 10, 8).translate(stud.x, stud.y, stud.z), [[`sh${s}`, 0.55], ['chest', 0.45]]));
  }
  if (d.collar) {
    // Vân kiên bốn cánh phủ trên vai: hạ từng điểm xuống đúng mặt áo
    const robe = model.pieces.filter((p) => p.part === 'base' && ['robe', 'trim', 'inner', 'skin'].includes(p.region)), neck = b.head, P: V[][] = [], rim: V[] = [];
    const top = (x: number, z: number): number => { let y = -1; for (const p of robe) { const a = p.position; for (let i = 0; i < a.length; i += 3) { const dx = a[i] - x, dz = a[i + 2] - z; if (dx * dx + dz * dz < 0.0009 && a[i + 1] > y && a[i + 1] < neck.y - 0.01) y = a[i + 1]; } } return y; };
    const cz = b.shL.z * 0.5 + neck.z * 0.5, H = Array.from({ length: 41 }, (_, q) => { const a = (q / 40) * Math.PI * 2; return Array.from({ length: 6 }, (_, i) => { const lobe = Math.abs(Math.cos(a * 2)) ** 0.7, r = 0.082 + (i / 5) * (0.052 + d.collar * lobe), x = Math.sin(a) * r * 1.12, z = cz + Math.cos(a) * r; return { x, z, y: top(x, z) }; }); });
    for (const row of H) { for (let i = 1; i < 6; i++) if (row[i].y < row[i - 1].y - 0.055) row[i].y = row[i - 1].y - 0.045; }
    for (let it = 0; it < 3; it++) for (let q = 0; q < 40; q++) for (let i = 0; i < 6; i++) H[q][i].y = Math.max(H[q][i].y, (H[(q + 39) % 40][i].y + H[(q + 1) % 40][i].y) / 2);
    H[40] = H[0];
    for (const row of H) { P.push(row.map((p) => v3(p.x, p.y + 0.012, p.z))); rim.push(v3(row[5].x, row[5].y + 0.013, row[5].z)); }
    out.push(piece(kind === 2 ? 'metal' : 'robe2', sheet(P, v3(0, neck.y - 0.25, cz)), [['chest', 1]]), piece('trim', cord(rim, 0.0042, 90), [['chest', 1]]));
    out.push(piece('metal', disc(0.026, 0.012, v3(0, rim[0].y - 0.004, rim[0].z)), [['chest', 1]]), piece('gem', new THREE.SphereGeometry(0.013, 12, 8).translate(0, rim[0].y - 0.004, rim[0].z + 0.012), [['chest', 1]]));
  }
  // Đai ngọc và ngọc bội
  const wy = b.hips.y + model.waist[3] + 0.04, wz = model.waist[1] + 0.03, hips: [JointName, number][] = [['hips', 1]];
  out.push(piece('metal', disc(0.05, 0.02, v3(0, wy, wz)), hips), piece('gem', new THREE.SphereGeometry(0.022, 14, 10).scale(1, 1, 0.6).translate(0, wy, wz + 0.018), hips));
  for (const sx of [-1, 1]) {
    out.push(piece('metal', blade(v3(sx * 0.03, wy, wz + 0.004), v3(sx, 0.25, -0.25).normalize(), 0.085, 0.014, v3(0, 0.018, -0.012)), hips), piece('metal', blade(v3(sx * 0.03, wy - 0.01, wz + 0.004), v3(sx, -0.35, -0.25).normalize(), 0.065, 0.011, v3(0, -0.012, -0.01)), hips));
    const x = sx * model.waist[0] * 0.72, z = model.waist[1] * 0.78 + 0.05;
    out.push(piece('trim', cord([v3(x, wy - 0.03, z), v3(x * 1.06, wy - 0.12, z + 0.03), v3(x * 1.1, wy - 0.2, z + 0.045)], 0.0028), hips), piece('gem', new THREE.TorusGeometry(0.02, 0.0065, 8, 20).translate(x * 1.1, wy - 0.225, z + 0.047), hips), piece('trim', new THREE.ConeGeometry(0.013, 0.12, 8).translate(x * 1.1, wy - 0.31, z + 0.05), hips));
  }
  if (d.crown && !hat) {
    // Ngọc quan: các cánh kim loại dựng quanh chỏm tóc, viên ngọc ở giữa
    const h = 0.072 * d.crown, y = model.top + 0.004, z = b.head.z - 0.005, w: [JointName, number][] = [['head', 1]];
    for (let i = -3; i <= 3; i++) { const a = i * 0.42, at = v3(Math.sin(a) * 0.05, y - 0.004 - Math.abs(i) * 0.003, z + Math.cos(a) * 0.05), dir = v3(Math.sin(a) * 0.42, 1, Math.cos(a) * 0.2).normalize(); out.push(piece('metal', blade(at, dir, h * (1.25 - Math.abs(i) * 0.17), 0.0135, v3(Math.sin(a) * 0.022, 0, -0.012)), w)); }
    out.push(piece('metal', new THREE.TorusGeometry(0.052, 0.006, 8, 36).rotateX(Math.PI / 2).translate(0, y - 0.006, z), w), piece('gem', new THREE.SphereGeometry(0.0125, 12, 10).scale(1, 1.35, 0.8).translate(0, y + 0.014, z + 0.058), w));
    if (d.crown > 0.8) for (const sx of [-1, 1]) out.push(piece('metal', blade(v3(sx * 0.05, y, z), v3(sx, 0.55, -0.35).normalize(), 0.13 * d.crown, 0.011, v3(0, 0.045, -0.02)), w), piece('trim', cord([v3(sx * 0.115, y + 0.05, z - 0.03), v3(sx * 0.125, y - 0.03, z - 0.03), v3(sx * 0.12, y - 0.12, z - 0.028)], 0.0018), w));
  }
  CACHE.set(key, out);
  return out;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const mix = (a: number, b: number, t: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/** Hoa văn thêu cho tà áo (quấn quanh người) và áo choàng. */
export function brocade(c: { robe: number; robe2: number; trim: number; inner: number }, motif: RegaliaDef['motif'], cape: boolean): THREE.CanvasTexture {
  const W = cape ? 512 : 1024, H = 512, el = document.createElement('canvas'); el.width = W; el.height = H;
  const x = el.getContext('2d') as CanvasRenderingContext2D, base = cape ? c.robe2 : c.robe, deep = cape ? c.robe : c.robe2, g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, hex(base)); g.addColorStop(0.45, mix(base, deep, 0.12)); g.addColorStop(1, mix(base, deep, 0.72)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.lineCap = x.lineJoin = 'round';
  /** Vân mây: vài vòng xoắn nối nhau, thêm đuôi gió. */
  const curl = (px: number, py: number, r: number, dir: number): void => { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 4.6, q = r * (1 - t * 0.82); x.lineTo(px + dir * Math.cos(a) * q, py - Math.sin(a) * q); } x.stroke(); };
  const cloud = (px: number, py: number, s: number, dir: number): void => { curl(px, py, s, dir); curl(px + dir * s * 1.5, py + s * 0.35, s * 0.7, dir); curl(px - dir * s * 1.35, py + s * 0.4, s * 0.62, -dir); x.beginPath(); x.moveTo(px - dir * s * 2.6, py + s * 1.05); x.bezierCurveTo(px - dir * s, py + s * 1.5, px + dir * s, py + s * 0.7, px + dir * s * 3.4, py + s * 1.1); x.stroke(); };
  const star = (px: number, py: number, s: number): void => { x.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? s * 0.3 : s; x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.fill(); };
  const leaf = (px: number, py: number, s: number, rot: number): void => { x.save(); x.translate(px, py); x.rotate(rot); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * 0.32, -s * 0.5, 0, -s); x.quadraticCurveTo(-s * 0.32, -s * 0.5, 0, 0); x.fill(); x.restore(); };
  // Vải sáng thì thêu chỉ đậm, vải tối thì thêu chỉ sáng
  const lum = new THREE.Color(base).getHSL({ h: 0, s: 0, l: 0 }).l, ink = lum > 0.7 ? mix(c.robe2, c.trim, 0.3) : mix(c.trim, c.inner, 0.25), n = cape ? 3 : 7;
  x.strokeStyle = x.fillStyle = ink;
  for (let i = 0; i < n; i++) {
    const px = ((i + 0.5) / n) * W, py = H * (0.7 + (i % 2) * 0.05), dir = i % 2 ? -1 : 1;
    x.globalAlpha = 0.92; x.lineWidth = 6;
    if (motif === 'cloud') { cloud(px, py, 34, dir); x.globalAlpha = 0.5; x.lineWidth = 4; cloud(px + 40 * dir, H * 0.47, 20, -dir); }
    else if (motif === 'wave') for (let r = 3; r > 0; r--) { x.beginPath(); x.arc(px, H * 0.86, r * 22, Math.PI, 0); x.stroke(); x.beginPath(); x.arc(px + W / n / 2, H * 0.78, r * 20, Math.PI, 0); x.stroke(); }
    else if (motif === 'star') { star(px, py, 26); x.lineWidth = 2.5; x.beginPath(); x.arc(px, py, 42, 0, 7); x.stroke(); for (let k = 0; k < 5; k++) star(px + Math.sin(k * 2.4 + i) * 62, py - 60 - k * 42, 9 - k); }
    else for (let k = 0; k < 6; k++) { leaf(px + dir * (k % 2 ? 9 : -9), py + 40 - k * 34, 46 - k * 3, (k % 2 ? 0.8 : -0.8) * dir); }
  }
  // Viền gấu và nẹp hai mép
  x.globalAlpha = 1; x.fillStyle = hex(c.trim);
  x.fillRect(0, H * 0.925, W, H * 0.075); x.fillStyle = mix(c.trim, 0, 0.35); x.fillRect(0, H * 0.955, W, 4);
  x.fillStyle = hex(c.trim); for (const px of [0, W - W * 0.018]) x.fillRect(px, 0, W * 0.018, H);
  x.strokeStyle = mix(c.trim, c.inner, 0.4); x.lineWidth = 3; x.beginPath(); x.moveTo(0, H * 0.9); x.lineTo(W, H * 0.9); x.stroke();
  if (cape) { x.globalAlpha = 0.85; x.lineWidth = 5; x.beginPath(); x.arc(W / 2, H * 0.34, 78, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H * 0.34, 90, 0, 7); x.stroke(); if (motif === 'star') star(W / 2, H * 0.34, 62); else { x.lineWidth = 6; cloud(W / 2, H * 0.32, 26, 1); } }
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  return t;
}
