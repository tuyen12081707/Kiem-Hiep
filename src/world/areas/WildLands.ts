import * as THREE from 'three';
import { mainFights } from '../../core/cave';
import { fbm2, lerp, makeRng, smoothstep, TAU } from '../../core/math';
import { SITES, type Node, type SiteId } from '../../core/sites';
import { TOUCH } from '../../engine/device';
import { fadeTall, fxMaterial, pbr } from '../../engine/materials';
import { reliefOf } from '../relief';
import type { Area } from '../Area';
import type { Look } from '../caveLooks';
import { CollisionWorld } from '../Collision';
import { Footing } from '../footing';
import { BODY, FRONT, girth, hasKit, ledges, Scenery, summit, type Paint, type PieceId, type PutOptions } from '../kit';
import { buddhaStatue, CloudSea, combine, curvedRoof, distantPeaks, Falling, godRays, grassTuft, guardianLion, instanced, Lanterns, MAT, MistCards, plantedSword, Portal, rockGeometry, Shrine, solid, stoneLantern, terrain, waterMaterial, type Placement } from '../props';

/** Bán kính và chiều cao phần thân đặc của công trình, tính ở cỡ 1. */
const BULK: Partial<Record<PieceId, readonly [number, number]>> = { house: [4.3, 6], pagoda: [5.4, 16], pavilion: [3.6, 6], hall: [10, 12], tower: [2.1, 9] };
/** Mép đất: vực mây, vách dựng, nước hoặc dung nham, hay đồng trống. */
type Rim = 'cliff' | 'wall' | 'water' | 'lava' | 'open';
interface Plants { kinds: PieceId[]; colors: number[]; count: number; /** Khoảng cách tới mép đường. */ near: number; far: number; size: [number, number]; bloom?: boolean }
interface Theme {
  name: string; subtitle: string; rim: Rim; ground: () => THREE.Material; rock: number; moss: number; /** Sàn các bãi. */ floor: number;
  fall: [count: number, a: number, b: number, size: number, speed: number, light: number, glow: number]; mist: [color: number, alpha: number];
  lamp: number; paint: Paint; bridge: 'stone' | 'plank'; /** Lan can đá quanh mép. */ rail?: boolean; /** Có suối chảy dưới cầu. */ streams?: boolean;
  /** Núi trụ quanh khu: gần, xa, chiều cao, chân núi lún dưới bãi thấp nhất. */ peaks: { near: number; far: number; tall: [number, number]; sink: number; tint: number; /** Đình trên đỉnh. */ crown?: boolean } | null;
  plants: Plants[]; shrubs: number[]; grass: number | null; deco: (k: Kit) => void;
}
/** Chỗ ngồi thiền quanh cây đào giữa Tiên Thành, xếp hai vòng cung nhìn ra lối vào. */
export const MATS: { x: number; z: number; yaw: number }[] = [-1.05, -0.62, -0.2, 0.2, 0.62, 1.05].map((a, i) => { const r = i % 2 ? 5.6 : 4.5; return { x: Math.sin(a) * r, z: 15.5 - Math.cos(a) * r, yaw: Math.PI + a * -0.6 }; });
/** Gỗ của cảnh, mờ đi khi che người chơi. */
const timber = (color = 0x4a1f16): THREE.MeshStandardMaterial => pbr({ color, roughness: 0.75 }, { surface: 'wood', nearFade: 'cut' });
interface Spot { x: number; z: number; a: number }
/** Đồ nghề để bày cảnh: đặt vật ở mép bãi, tránh lối đi và chỗ đứng của quân. */
interface Kit {
  group: THREE.Group; col: CollisionWorld; rng: () => number; nodes: readonly Node[]; end: Node; start: Node; height: (x: number, z: number) => number;
  /** Dời một điểm ra ngoài cho tới khi cách mép đường đủ `need`, kẹt thì trả về null. */ clear: (x: number, z: number, need: number) => { x: number; z: number } | null; /** Như trên, theo bề ngang của vật ở đúng tầm thân người. */ settle: (x: number, z: number, wide: (y0: number, y1: number) => number) => { x: number; z: number } | null;
  /** Khoảng cách tới biên, âm là trong bãi. */ edge: (x: number, z: number) => number;
  /** Các điểm quanh bãi i ở cách mép d (âm là phía trong), bỏ những điểm chắn lối đi. */ ringAt: (i: number, count: number, d: number, turn?: number) => Spot[];
  /** Điểm rải ngẫu nhiên ngoài biên trong khoảng cách cho trước. */ outside: (count: number, near: number, far: number) => { x: number; z: number; d: number }[];
  /** Hàng điểm men theo toàn bộ mép đất. */ fence: (d: number, step: number) => Spot[];
  light: (x: number, y: number, z: number, color: number, power?: number) => void; block: (x: number, z: number, r: number, tall?: boolean) => void; each: ((dt: number) => void)[];
  put: (id: PieceId, list: Placement[], o?: PutOptions) => void;
  /** Chờ đất dựng xong mới đặt, `soil` là độ cao của đúng tam giác được vẽ: trên vách dốc nó lệch công thức cả mét, vật sẽ treo lơ lửng. */ after: (f: (soil: (x: number, z: number) => number) => void) => void;
  /** Rải một mẫu ngoài mép đường. out: quay mặt ra đường. */ scatter: (id: PieceId, count: number, near: number, far: number, size: [number, number], o?: { out?: boolean; sink?: number; tilt?: number; y?: number }) => void;
  /** Công trình cuối nhánh ngắm cảnh thứ i. */ vista: (i: number, id: PieceId, scale: number, radius: number, lift: number) => void;
  /** Cổng bắc ngang nút i. */ gatehouse: (i: number, id: 'gate' | 'fort', scale: number) => void;
  /** Công trình sát bãi i, bên trái hoặc phải đường đi. */ beside: (i: number, id: PieceId, radius: number, sides: readonly number[], scale?: number) => void;
  /** Công trình đặt tại điểm cho trước, quay mặt về võ đài. */ annex: (id: PieceId, x: number, z: number, radius: number, scale: number) => void;
  /** Công trình lớn sau lưng võ đài. */ behind: (id: PieceId, gap: number, scale: number, lift: number) => void;
  /** Tường thành chạy ngang nút i, mỗi bên n đoạn. */ wallRow: (i: number, n: number, sink?: number) => void;
  isles: (count: number, near: number, far: number, size: [number, number], tops: (PieceId | '')[]) => void; islet: (id: PieceId, count: number, near: number, far: number, scale: number) => void;
  waterfall: (side: number, tall: number, wide: number) => void; oasis: (side: number) => void;
}
const glow = (color: number, power = 3): THREE.MeshStandardMaterial => pbr({ color: 0x000000, emissive: color, emissiveIntensity: power });
const lean = (rng: () => number, k: number): number => (rng() - 0.5) * k;

/** Cây khô trụi lá. */
function deadTree(seed: number, h: number): THREE.BufferGeometry {
  const rng = makeRng(seed), list: THREE.BufferGeometry[] = [], limb = (o: THREE.Vector3, d: THREE.Vector3, l: number, r: number, left: number): void => {
    const m = o.clone().addScaledVector(d, l * 0.5).add(new THREE.Vector3(lean(rng, l * 0.3), lean(rng, l * 0.12), lean(rng, l * 0.3))), e = o.clone().addScaledVector(d, l);
    list.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([o, m, e]), 6, r, 5));
    if (left) for (let i = 0; i < 3; i++) { const a = rng() * TAU; limb(o.clone().lerp(e, 0.55 + i * 0.2), new THREE.Vector3(Math.cos(a) * 0.8, 0.35 + rng() * 0.5, Math.sin(a) * 0.8).normalize(), l * 0.55, r * 0.5, left - 1); }
  };
  limb(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(lean(rng, 0.3), 1, lean(rng, 0.3)).normalize(), h * 0.6, h * 0.035, 2);
  return combine(list);
}
/** Tinh thể mọc thành cụm. */
function crystals(seed: number): THREE.BufferGeometry {
  const rng = makeRng(seed), list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) { const h = 0.7 + rng() * 1.6, r = 0.12 + rng() * 0.14, a = rng() * TAU, d = i ? 0.2 + rng() * 0.45 : 0; list.push(new THREE.CylinderGeometry(r * 0.75, r, h, 6).translate(0, h / 2, 0), new THREE.ConeGeometry(r * 0.75, r * 2.4, 6).translate(0, h + r * 1.2, 0)); for (const g of list.slice(-2)) g.rotateZ(i ? 0.25 + rng() * 0.4 : 0).rotateY(a).translate(Math.cos(a) * d, -0.15, -Math.sin(a) * d); }
  return combine(list);
}
/** Cột đá tròn có đế và đầu cột; gãy thì cụt ngang. */
function column(h: number, r: number, broken: boolean): THREE.BufferGeometry {
  const list = [new THREE.CylinderGeometry(r, r * 1.08, h, 14).translate(0, h / 2, 0), new THREE.CylinderGeometry(r * 1.6, r * 1.8, 0.4, 8).translate(0, 0.2, 0)];
  if (broken) list.push(new THREE.CylinderGeometry(r * 0.5, r, 0.5, 7).rotateZ(0.3).translate(r * 0.2, h + 0.1, 0)); else list.push(new THREE.CylinderGeometry(r * 1.6, r * 1.1, 0.4, 8).translate(0, h, 0));
  return combine(list);
}
function pillars(k: Kit, i: number, count: number, h: number, mat: THREE.Material, broken = 0, lamp?: number): void {
  const whole: Placement[] = [], cut: Placement[] = [];
  k.ringAt(i, count, -1.1).forEach((p, n) => {
    const y = k.height(p.x, p.z), snapped = n / count < broken !== (n % 2 === 0 && broken > 0);
    (snapped ? cut : whole).push({ x: p.x, y: y - 0.1, z: p.z, rot: p.a });
    k.block(p.x, p.z, 0.72, true);
    if (lamp !== undefined && !snapped) { k.group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1).translate(p.x, y + h + 0.45, p.z), glow(lamp))); k.light(p.x, y + h, p.z, lamp, 18); }
  });
  if (whole.length) k.group.add(instanced(column(h, 0.42, false), mat, whole));
  if (cut.length) k.group.add(instanced(column(h * 0.42, 0.42, true), mat, cut));
}
function stand(k: Kit, geo: THREE.BufferGeometry, mat: THREE.Material, count: number, near: number, far: number, size: [number, number], sink = 0.15, tilt = 0.2): void {
  const p = geo.attributes.position, wide = (s: number, y0: number, y1: number): number => { let r = 0; for (let i = 0; i < p.count; i++) { const y = (p.getY(i) - sink) * s; if (y > y0 && y < y1) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)) * s + y * tilt * 0.6); } return r; };
  const list = k.outside(count, near, far).flatMap((q): Placement[] => { const s = lerp(size[0], size[1], k.rng()), at = k.settle(q.x, q.z, (a, b) => wide(s, a, b)), tail = { rot: k.rng() * TAU, scale: s, tiltX: lean(k.rng, tilt), tiltZ: lean(k.rng, tilt) }; return at ? [{ ...tail, x: at.x, y: -sink * s, z: at.z }] : []; });
  k.after((soil) => k.group.add(instanced(geo, mat, list.map((q) => ({ ...q, y: q.y + soil(q.x, q.z) })))));
}
/** Vật có va chạm đặt trong mép từng bãi đánh. */
function props(k: Kit, geo: THREE.BufferGeometry, mat: THREE.Material, per: number, r: number, size: [number, number], light?: [number, number], turn = 0): void {
  const list: Placement[] = [];
  k.nodes.forEach((n, i) => { if (n.fight && n !== k.end) for (const p of k.ringAt(i, per, -0.55, turn + i)) { const s = lerp(size[0], size[1], k.rng()), y = k.height(p.x, p.z); list.push({ x: p.x, y: y - 0.05, z: p.z, rot: p.a, scale: s }); k.block(p.x, p.z, r * s); if (light) k.light(p.x, y + light[1] * s, p.z, light[0], 9); } });
  if (list.length) k.group.add(instanced(geo, mat, list));
}
const DARK = (): THREE.Material => pbr({ color: 0x2b2730, roughness: 0.8 }, { surface: 'rock', moss: 0 });


/** Đèn đá dọc đường. */
function lanternPosts(k: Kit, color: number): void {
  const lamp = stoneLantern(MAT.stone(0.3), glow(color, 3.4));
  k.nodes.forEach((n, i) => { if (n === k.end || n.span) return; for (const p of k.ringAt(i, n.fight ? 4 : 2, -0.6, i * 1.7)) { const l = lamp.clone(), y = k.height(p.x, p.z); l.position.set(p.x, y, p.z); k.group.add(l); k.block(p.x, p.z, 0.42); k.light(p.x, y + 1.5, p.z, color, 10); } });
}
/** Sen nổi trên mặt nước. */
function lotus(k: Kit, count: number, color: number): void {
  const spots = k.outside(count, 2.4, 24).filter((p) => k.height(p.x, p.z) < -0.7);
  if (!spots.length) return;
  const petal = (tilt: number, r: number, n: number, l: number): THREE.BufferGeometry[] => Array.from({ length: n }, (_, i): THREE.BufferGeometry => new THREE.SphereGeometry(0.5, 6, 5).scale(0.26 * l, 0.07, 0.62 * l).translate(0, 0, r).rotateX(-tilt).rotateY((i / n) * TAU + tilt));
  const flower = combine([...petal(0.35, 0.3, 8, 0.8), ...petal(0.95, 0.2, 6, 0.7)]), leaf = new THREE.CircleGeometry(0.72, 14, 0.25, TAU - 0.5).rotateX(-Math.PI / 2);
  k.group.add(instanced(leaf, pbr({ color: 0x3c8a5c, roughness: 0.5, side: THREE.DoubleSide }), spots.map((p, i) => ({ x: p.x, y: -0.45 + (i % 5) * 0.004, z: p.z, rot: k.rng() * TAU, scale: 0.6 + k.rng() * 0.9 })), { cast: false }));
  k.group.add(instanced(flower, pbr({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.22 }), spots.filter((_, i) => i % 3 === 0).map((p) => ({ x: p.x + 0.3, y: -0.3, z: p.z, rot: k.rng() * TAU, scale: 0.6 + k.rng() * 0.5 })), { cast: false }));
}
/** Nấm phát sáng, có cây cao quá đầu người. */
function mushrooms(k: Kit, count: number, light: number, cap: number): void {
  const stem = new THREE.CylinderGeometry(0.07, 0.12, 1, 7).translate(0, 0.5, 0), top = new THREE.SphereGeometry(0.5, 14, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.94, 0), gill = new THREE.CircleGeometry(0.48, 14).rotateX(Math.PI / 2).translate(0, 0.95, 0);
  const list = k.outside(count, 0.4, 7).flatMap((q, i): Placement[] => { const tail = { rot: k.rng() * TAU, scale: i % 9 === 0 ? 2.6 + k.rng() * 2.4 : 0.4 + k.rng() * 1.1, tiltX: lean(k.rng, 0.3), tiltZ: lean(k.rng, 0.3) }, s = tail.scale, p = k.clear(q.x, q.z, s * (s > 2.4 ? 0.3 : 0.62));
    return p ? [{ ...tail, x: p.x, y: 0, z: p.z }] : []; });
  // Cây to mọc trên vách dốc: cắm gốc theo mép thấp nhất, không thì nửa gốc treo lơ lửng
  k.after((soil) => { for (const p of list) p.y = Math.min(...[0, 1, 2, 3].map((a) => soil(p.x + Math.cos(a * 1.57) * p.scale! * 0.14, p.z + Math.sin(a * 1.57) * p.scale! * 0.14))) - 0.05; k.group.add(instanced(stem, pbr({ color: 0xc8d0b8, roughness: 0.8 }), list), instanced(top, pbr({ color: cap, roughness: 0.5, emissive: light, emissiveIntensity: 0.45 }), list), instanced(gill, glow(light, 1.5), list, { cast: false })); });
}
/** Đụn cát lớn ngoài xa. */
function dunes(k: Kit): void {
  const g = new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setX(i, x + p.getY(i) * 0.35); p.setY(i, p.getY(i) * (0.85 + fbm2(x * 2 + 5, z * 2) * 0.3)); } g.computeVertexNormals();
  k.group.add(instanced(g, pbr({ color: 0xdcae6c, roughness: 1 }, { surface: 'rock', moss: 0 }), k.outside(26, 24, 60).map((q) => ({ x: q.x, y: -1, z: q.z, rot: 0.6 + lean(k.rng, 0.5), scale: 12 + k.rng() * 16, sy: 0.26 + k.rng() * 0.14 })), { cast: false }));
}
/** Hạc trắng lượn vòng. */
function cranes(k: Kit, count: number, up: number): void {
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.35, 1.5, 0.12, 0.1, 1.5, 0.12, 0.1, 0, 0, -0.35, 2.6, 0, -0.35], 3)); wing.computeVertexNormals();
  const body = combine([new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.9, 3.2), new THREE.CylinderGeometry(0.035, 0.06, 1, 5).rotateX(Math.PI / 2 - 0.1).translate(0, 0.08, 1), new THREE.CylinderGeometry(0.03, 0.02, 1, 4).rotateX(Math.PI / 2).translate(0, 0, -1)]), white = pbr({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
  const all = Array.from({ length: count }, (_, i) => { const g = new THREE.Group(), l = new THREE.Mesh(wing, white), r = new THREE.Mesh(wing, white), n = k.nodes[Math.floor((i / count) * k.nodes.length)]; r.scale.x = -1; g.add(new THREE.Mesh(body, white), l, r); k.group.add(g); return { g, l, r, n, p: i * 0.35, R: 18 + (i % 4) * 5, y: n.y + up + (i % 4) * 2.4 }; });
  let t = 0; k.each.push((dt) => { t += dt; for (const c of all) { const a = t * 0.16 + c.p; c.g.position.set(c.n.x + Math.sin(a) * c.R, c.y + Math.sin(t * 0.5 + c.p) * 1.5, c.n.z + Math.cos(a) * c.R); c.g.rotation.y = a + Math.PI / 2; const f = Math.sin(t * 3.2 + c.p * 5) * 0.42; c.l.rotation.z = f; c.r.rotation.z = -f; } });
}
/** Dòng nước đổ, bọt dày ở chân. */
const cascade = (hot: boolean): THREE.ShaderMaterial => fxMaterial(/* glsl */ `void main(){ float x=vUv.x, y=vUv.y; float s=fbm2(vec2(x*9.,y*7.+uTime*${hot ? '.35' : '1.5'})), q=fbm2(vec2(x*26.,y*16.+uTime*${hot ? '.6' : '2.6'})); float a=smoothstep(.22,.62,s*.7+q*.5);
  float e=smoothstep(0.,.18,x)*smoothstep(1.,.82,x); vec3 c=${hot ? 'mix(vec3(.35,.05,.01),vec3(1.5,.55,.10),a)' : 'mix(vec3(.55,.74,.84),vec3(1.02),a)'}; gl_FragColor=vec4(wuxiaFog(c,vWPos),e*${hot ? '1.' : '(.42+.5*a)*smoothstep(0.,.25,y)'}); }`, {}, { blending: THREE.NormalBlending });
function fallSheet(w: number, h: number, out: number): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(w, h, 10, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / h; p.setX(i, p.getX(i) * (1 + t * 0.6)); p.setZ(i, Math.sqrt(Math.max(0, t)) * out + Math.cos((p.getX(i) / w) * 3) * 0.5); } g.computeVertexNormals(); return g.translate(0, -h / 2, 0); }
function lavaFalls(k: Kit): void {
  const mat = cascade(true), rock = pbr({ color: 0x3c302e, roughness: 1 }, { surface: 'cliff', moss: 0 }), list = k.outside(9, 16, 34);
  for (const p of list) { const h = 14 + k.rng() * 12, near = k.nodes.reduce((b, n) => (Math.hypot(n.x - p.x, n.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? n : b)), a = Math.atan2(near.x - p.x, near.z - p.z), m = new THREE.Mesh(fallSheet(4, h + 2, 2.4), mat); m.position.set(p.x + Math.sin(a) * 4.6, h - 1, p.z + Math.cos(a) * 4.6); m.rotation.y = a; k.group.add(m, solid(rockGeometry(14).scale(6, h * 0.95, 5), rock, p.x, -1, p.z, a)); }
}

const THEMES: Record<SiteId, Theme> = {
  truc: {
    name: 'Rừng Trúc Thanh Phong', subtitle: 'Gió qua ngọn trúc, sát khí ẩn trong tiếng lá', rim: 'open', ground: () => pbr({ vertexColors: true, roughness: 1 }, { surface: 'forest' }), rock: 0x8c8a7c, moss: 1, floor: 0x8f8c7c,
    fall: [420, 0x8fae3c, 0xd0c050, 0.12, 0.7, 1.4, 0], mist: [0xc4d8c0, 0.4], lamp: 0xffa040,
    paint: { moss: 0.8, roof: 0x5a7a70, stone: 0xdcdccc, cliff: 0xa8a694, turf: 0x7ca044 }, bridge: 'stone', peaks: { near: 14, far: 24, tall: [48, 100], sink: 14, tint: 0x9aa494 },
    plants: [{ kinds: ['bamboo_a', 'bamboo_b'], colors: [0x7cb440, 0x96c44c, 0x68a03c, 0xaac858], count: 420, near: 0.9, far: 19, size: [0.8, 1.25] }, { kinds: ['tree_a', 'tree_c'], colors: [0xffb4cc, 0xffd0dc], count: 12, near: 1, far: 5, size: [0.8, 1.1], bloom: true }], shrubs: [0x5c9a3c, 0x78ac44, 0x4c8638], grass: 0x8cb848, streams: true,
    deco: (k) => {
      lanternPosts(k, 0xffa040); k.gatehouse(13, 'gate', 0.82); k.vista(0, 'pavilion', 1.05, 4.3, 0.2); k.vista(1, 'house', 1, 5.2, 0.4); for (const [i, s] of [[6, 1], [12, -1]] as const) k.beside(i, 'house', 5.2, [s], 0.95); k.waterfall(0, 15, 6); lotus(k, 60, 0xffb0d4);
    },
  },
  tu: {
    name: 'Cổ Tự Hoang Phế', subtitle: 'Đèn lồng còn đỏ, người tụng kinh đã hóa tro', rim: 'cliff', ground: () => pbr({ color: 0xa8957c, roughness: 1 }, { surface: 'cliff', moss: 0.8 }), rock: 0x9c8468, moss: 0.6, floor: 0xa8977c,
    fall: [420, 0xd8501c, 0xf0a02c, 0.15, 0.65, 1.15, 0], mist: [0xe8b890, 0.36], lamp: 0xff7a30,
    paint: { moss: 0.7, roof: 0x8c6a44, stone: 0xe4d4bc, cliff: 0xb09272, turf: 0x9a8a44, paint: 0xe8d4c0 }, bridge: 'stone', rail: true, peaks: { near: 15, far: 26, tall: [60, 120], sink: 38, tint: 0xac9074 },
    plants: [{ kinds: ['tree_a', 'tree_b', 'tree_c'], colors: [0xd83a1c, 0xe8641c, 0xf09a2c, 0xc02c20], count: 210, near: 0.4, far: 6, size: [0.6, 1.2] }, { kinds: ['pine_a'], colors: [0x5c7040, 0x4c6038], count: 30, near: 0.6, far: 5, size: [0.6, 1] }], shrubs: [0xc8602c, 0xd89434, 0x8c7c3c], grass: 0xc09a48,
    deco: (k) => {
      lanternPosts(k, 0xff7a30); k.gatehouse(1, 'gate', 0.95); k.gatehouse(4, 'gate', 0.8); k.gatehouse(14, 'gate', 1); k.behind('hall', 20, 1.05, 3.5); k.vista(0, 'pagoda', 0.92, 5.8, 0.3); k.vista(1, 'pavilion', 1.05, 4.3, 0.2);
      for (const [i, s] of [[2, -1], [7, 1], [9, -1], [12, 1]] as const) k.beside(i, 'house', 5.4, [s], 1.05); k.beside(12, 'pagoda', 7, [-1], 0.62);
      const b = buddhaStatue(), e = k.end; for (const s of [-1, 1]) { const x = e.x + s * (e.r - 1.8), z = e.z + 5; k.group.add(solid(b.clone().scale(1.7, 1.7, 1.7), MAT.stone(0.5), x, 0, z, -s * Math.PI / 2)); k.block(x, z, 1.95, true); }
      pillars(k, k.nodes.length - 1, 12, 5.6, pbr({ color: 0xa03a24, roughness: 0.6 }, { surface: 'wood' }), 0.35, 0xff7a30); cranes(k, 6, 16);
    },
  },
  hoa: {
    name: 'Đỉnh Hoa Sơn', subtitle: 'Võ đài quyết chiến giữa biển mây', rim: 'cliff', ground: () => pbr({ color: 0xb4ae9e, roughness: 1 }, { surface: 'cliff', moss: 1 }), rock: 0xa8a294, moss: 0.8, floor: 0xa8a8a0,
    fall: [320, 0xffb4cc, 0xffffff, 0.06, 0.45, 1.1, 0], mist: [0xeaf2fa, 0.5], lamp: 0x58d8ff,
    paint: { moss: 0.6, roof: 0x3f8fae, stone: 0xfffaf0, cliff: 0xbdb5a4, turf: 0x7a9a48 }, bridge: 'stone', rail: true, peaks: { near: 20, far: 30, tall: [90, 160], sink: 60, tint: 0xb4ac9c, crown: true },
    plants: [{ kinds: ['pine_a', 'pine_b'], colors: [0x4c7a4c, 0x3c6a48, 0x608a50], count: 120, near: 0.4, far: 5, size: [0.55, 1.05] }, { kinds: ['tree_a', 'tree_c'], colors: [0xffa8c8, 0xffc4d8, 0xff90b8], count: 60, near: 0.4, far: 3, size: [0.6, 1], bloom: true }], shrubs: [0x5c8a40, 0x78a04c, 0x48784c], grass: 0x8cb054,
    deco: (k) => {
      lanternPosts(k, 0xffb050); k.gatehouse(1, 'gate', 0.8); k.gatehouse(13, 'gate', 1.05); k.behind('hall', 22, 1.15, 6); k.vista(0, 'pavilion', 1.1, 4.5, 0.2); k.vista(1, 'pagoda', 0.95, 6, 0.3); k.isles(14, 26, 84, [5, 12], ['pavilion', 'tree_a', 'tree_b', 'pavilion']); cranes(k, 12, 14); k.waterfall(1, 40, 5);
      const sword = pbr({ color: 0xdfe8f0, roughness: 0.25, metalness: 0.9 }, { surface: 'metal' });
      const big = combine([new THREE.CylinderGeometry(0.55, 0.05, 9, 4).scale(1, 1, 0.28).translate(0, 4.4, 0), new THREE.BoxGeometry(2.6, 0.3, 0.6).translate(0, 9, 0), new THREE.CylinderGeometry(0.16, 0.16, 1.9, 10).translate(0, 10.1, 0), new THREE.SphereGeometry(0.3, 12, 8).translate(0, 11.2, 0)]);
      for (const p of k.ringAt(k.nodes.length - 1, 8, 2.6)) k.group.add(solid(big.clone(), sword, p.x, k.height(p.x, p.z) - 0.6, p.z, p.a));
      pillars(k, k.nodes.length - 1, 8, 2.2, MAT.stone(0.2), 0, 0x58d8ff);
    },
  },
  trai: {
    name: 'Hắc Phong Trại', subtitle: 'Trại cướp giữa khe núi', rim: 'open', ground: () => pbr({ vertexColors: true, roughness: 1 }, { surface: 'forest' }), rock: 0x7a6a58, moss: 0.4, floor: 0x6f5f4c,
    fall: [160, 0xff9a3c, 0xffd080, 0.03, -0.4, 0.6, 1.6], mist: [0xc8a47c, 0.2], lamp: 0xff8a3c,
    paint: { cliff: 0xa87e58, moss: 0.35, roof: 0x7a6048, stone: 0xc8b496 }, bridge: 'plank', peaks: { near: 12, far: 22, tall: [46, 84], sink: 16, tint: 0xa87e58 },
    plants: [{ kinds: ['tree_a', 'tree_b'], colors: [0xe08a2c, 0xd0622a, 0xe8b040, 0xb84a24], count: 60, near: 1.6, far: 16, size: [0.8, 1.25] }, { kinds: ['pine_a', 'pine_b'], colors: [0x4c6a3c, 0x5c7844], count: 26, near: 3, far: 18, size: [0.8, 1.2] }], shrubs: [0xb88434, 0xa0622c, 0x7c8a3c], grass: 0xb09a4c,
    deco: (k) => {
      k.scatter('tent', 16, 3.2, 8, [0.9, 1.2], { out: true });
      for (const i of [2, 6, 8, 13]) k.beside(i, 'tower', 2.6, [1]);
      k.vista(0, 'tower', 1.1, 2.6, 0.2); k.gatehouse(1, 'gate', 0.92);
      const wood = timber(0x5a3a24), log = combine([new THREE.CylinderGeometry(0.15, 0.17, 2.9, 7).translate(0, 1.4, 0), new THREE.ConeGeometry(0.15, 0.45, 7).translate(0, 3.07, 0)]);
      k.group.add(instanced(log, wood, k.fence(0.75, 0.36).map((p) => ({ x: p.x, y: k.height(p.x, p.z) - 0.2, z: p.z, rot: k.rng() * TAU, sy: 0.85 + k.rng() * 0.3, tiltX: lean(k.rng, 0.09), tiltZ: lean(k.rng, 0.09) }))));
      if (!hasKit()) stand(k, combine([new THREE.ConeGeometry(2.3, 2.9, 6, 1, true).translate(0, 1.45, 0), new THREE.CylinderGeometry(0.05, 0.05, 3.6, 5).translate(0, 1.8, 0)]), pbr({ color: 0x7c4a34, roughness: 0.95, side: THREE.DoubleSide }, { surface: 'cloth' }), 12, 3.4, 7, [0.9, 1.25], 0.05, 0.05);
      const fire = glow(0xff7a24, 2.4), pit = combine([0, 1, 2, 3, 4].map((i) => new THREE.CylinderGeometry(0.07, 0.09, 1.1, 6).rotateZ(1.05).translate(0.28, 0.24, 0).rotateY((i / 5) * TAU)));
      props(k, pit, wood, 3, 0.55, [1, 1.2], [0xff8a3c, 0.9]);
      k.group.add(instanced(new THREE.ConeGeometry(0.22, 0.75, 7).translate(0, 0.45, 0), fire, k.nodes.flatMap((n, i) => (n.fight && n !== k.end ? k.ringAt(i, 3, -0.55, i) : [])).map((p) => ({ x: p.x, y: k.height(p.x, p.z), z: p.z }))));
      // Cờ trại quanh võ đài
      const flag = pbr({ color: 0x181414, roughness: 0.9, side: THREE.DoubleSide }, { surface: 'cloth' });
      for (const p of k.ringAt(k.nodes.length - 1, 10, -0.7)) { k.group.add(solid(new THREE.CylinderGeometry(0.06, 0.08, 5.4, 6).translate(0, 2.7, 0), wood, p.x, k.height(p.x, p.z), p.z), solid(new THREE.PlaneGeometry(0.95, 2.6, 3, 6).translate(0.52, 3.9, 0), flag, p.x, k.height(p.x, p.z), p.z, p.a)); k.block(p.x, p.z, 0.2); }
      for (const p of k.ringAt(k.nodes.length - 1, 5, -1.7, 0.4)) { k.group.add(solid(combine([new THREE.CylinderGeometry(0.5, 0.3, 0.4, 10, 1).translate(0, 1.15, 0), new THREE.CylinderGeometry(0.06, 0.4, 1, 6).translate(0, 0.5, 0)]), MAT.stone(0.1), p.x, k.height(p.x, p.z), p.z), new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 8).translate(p.x, 1.75, p.z), fire)); k.block(p.x, p.z, 0.5); k.light(p.x, 2, p.z, 0xff8a3c, 20); }
    },
  },
  song: {
    name: 'Vong Xuyên Độ', subtitle: 'Bến đò không có khách về', rim: 'water', ground: () => pbr({ color: 0x54645f, roughness: 0.95 }, { surface: 'rock', moss: 0.55 }), rock: 0x4c5a58, moss: 0.6, floor: 0x5e6c69,
    fall: [150, 0x58ffe0, 0xb4fff0, 0.032, -0.16, 0.5, 1.8], mist: [0x5c90a8, 0.2], lamp: 0xffb060,
    paint: { roof: 0x3f7478, moss: 0.6, cliff: 0x5f706c, paper: 0xffb060, paperGlow: 1.5 }, bridge: 'stone', rail: true, peaks: { near: 14, far: 22, tall: [50, 96], sink: 12, tint: 0x5f706c },
    plants: [{ kinds: ['willow'], colors: [0x5fae8c, 0x78c49c, 0x4c9a80], count: 44, near: 0.7, far: 2.4, size: [0.75, 1.15] }], shrubs: [0x4c9a7c, 0x3c7c68], grass: 0x5c9a7c,
    deco: (k) => {
      k.scatter('boat', 14, 4, 16, [0.9, 1.25], { y: -0.42 }); lotus(k, 520, 0xff9ccc);
      k.vista(0, 'pagoda', 0.62, 4.6, 0.3); k.vista(1, 'pavilion', 0.95, 4, 0.2); k.gatehouse(0, 'gate', 0.7);
      k.islet('pavilion', 9, 22, 46, 0.9);
      stand(k, deadTree(4, 6.5), timber(0x2c2a28), 10, 0.7, 2.2, [0.7, 1.25], 0.1, 0.25);
      const lamp = stoneLantern(MAT.stone(0.6), glow(0x4ce8d0, 3.4));
      k.nodes.forEach((n, i) => { for (const p of k.ringAt(i, n.fight ? 4 : 1, -0.65, i * 1.3)) { const l = lamp.clone(); l.position.set(p.x, k.height(p.x, p.z), p.z); k.group.add(l); k.block(p.x, p.z, 0.42); k.light(p.x, 1.4, p.z, 0x4ce8d0, 11); } });
      // Đò cũ và đèn hoa đăng trôi trên sông
      const hull = new THREE.SphereGeometry(1, 18, 9, 0, TAU, Math.PI / 2, Math.PI / 2).scale(0.85, 0.7, 2.6), boat = combine([hull, new THREE.BoxGeometry(1.5, 0.06, 0.4).translate(0, -0.08, 0.7), new THREE.BoxGeometry(1.5, 0.06, 0.4).translate(0, -0.08, -0.9), new THREE.CylinderGeometry(0.03, 0.03, 3.4, 5).rotateX(1).translate(0.9, 0.6, -1.2)]);
      const boats = instanced(boat, pbr({ color: 0x43301f, roughness: 0.85, side: THREE.DoubleSide }, { surface: 'wood' }), k.outside(hasKit() ? 0 : 7, 3, 11).map((p) => ({ x: p.x, y: -0.12, z: p.z, rot: k.rng() * TAU, tiltZ: lean(k.rng, 0.16) })));
      const wish = instanced(combine([new THREE.CylinderGeometry(0.17, 0.1, 0.16, 8), new THREE.SphereGeometry(0.1, 8, 6).translate(0, 0.14, 0)]), glow(0xffa850, 2.2), k.outside(190, 1.8, 22).map((p) => ({ x: p.x, y: -0.36, z: p.z })), { cast: false });
      k.group.add(boats, wish);
      let t = 0; k.each.push((dt) => { t += dt; boats.position.y = Math.sin(t * 0.8) * 0.06; wish.position.set(Math.sin(t * 0.14) * 0.9, Math.sin(t * 1.1) * 0.03, Math.cos(t * 0.11) * 0.9); });
      pillars(k, k.nodes.length - 1, 9, 4.4, MAT.stone(0.7), 0.4, 0x4ce8d0);
    },
  },
  tuyet: {
    name: 'Tuyết Vực Cô Thành', subtitle: 'Thành trống giữa bão tuyết', rim: 'open', ground: () => pbr({ color: 0xdfe8f2, vertexColors: true, roughness: 0.92 }, { surface: 'drift' }), rock: 0x8c9cae, moss: 0, floor: 0x9fb0c2,
    fall: [900, 0xffffff, 0xdcecff, 0.05, 1.7, 1.1, 0.1], mist: [0xe4eef8, 0.42], lamp: 0x9fdcff,
    paint: { roof: 0x5c7488, stone: 0xdce4ee, cliff: 0x93a4b6, cap: 0xf0f6ff, paint: 0xd8dcec, paper: 0xffc070, turf: 0xf0f6ff }, bridge: 'stone', rail: true, peaks: { near: 14, far: 26, tall: [60, 120], sink: 18, tint: 0x8c9cb0 },
    plants: [{ kinds: ['pine_a', 'pine_b'], colors: [0xe4eef8, 0xc4d6e2, 0x8fb0b4], count: 90, near: 1.4, far: 20, size: [0.75, 1.3] }, { kinds: ['tree_c'], colors: [0xff8aa4, 0xffa8b8], count: 16, near: 1.2, far: 5, size: [0.8, 1.1], bloom: true }], shrubs: [0xe8f2fa, 0xc0d4de], grass: null,
    deco: (k) => {
      k.gatehouse(1, 'fort', 0.95); k.wallRow(1, 7); k.wallRow(13, 8); k.gatehouse(13, 'gate', 0.95);
      for (const [i, s] of [[2, -1], [4, -1], [6, 1], [8, -1], [10, 1]] as const) k.beside(i, 'house', 5.4, [s]);
      k.behind('hall', 17, 0.85, 3); k.vista(0, 'pagoda', 0.8, 5.4, 0.3);
      const ice = pbr({ color: 0x9fd4f4, roughness: 0.12, metalness: 0.1, emissive: 0x2a78a8, emissiveIntensity: 0.55 });
      stand(k, crystals(7), ice, 34, 0.7, 5, [0.8, 2], 0.05, 0.3);
      props(k, crystals(11), ice, 4, 0.75, [0.7, 1], [0x8ad4ff, 1.2]);
      // Tường thành đổ và cổng vòm trước võ đài
      const wall = MAT.stone(0), rows = combine(Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(1.24, 0.7, 1.1).translate((i % 4) * 1.28 - 1.9 + ((i >> 2) & 1) * 0.5, 0.35 + (i >> 2) * 0.72, 0)));
      if (!hasKit()) k.group.add(instanced(rows, wall, k.fence(1.6, 5.6).map((p, i) => ({ x: p.x, y: k.height(p.x, p.z) - 0.35 - (i % 3) * 0.4, z: p.z, rot: p.a + Math.PI / 2, sy: 1.35, tiltZ: lean(k.rng, 0.12) }))));
      pillars(k, k.nodes.length - 1, 12, 5.6, wall, 0.35, 0x9fdcff);
    },
  },
  cot: {
    name: 'Vạn Cốt Quật', subtitle: 'Hang chôn vạn xác', rim: 'wall', ground: () => pbr({ color: 0x5c5a48, roughness: 1 }, { surface: 'rock', moss: 0.12 }), rock: 0x605c4c, moss: 0.1, floor: 0x5c5848,
    fall: [180, 0xa8ff60, 0xe0ffb0, 0.026, -0.22, 0.4, 1.5], mist: [0x7c8c58, 0.42], lamp: 0xdce8a8,
    paint: { cliff: 0x6c6a56, moss: 0.2, stone: 0xa8a48c, bark: 0x9c9880 }, bridge: 'plank', peaks: null,
    plants: [], shrubs: [0x7fae54, 0x5c8a5c], grass: 0x8cae5c,
    deco: (k) => {
      mushrooms(k, 150, 0xa8ff70, 0x5c8a3c); k.vista(0, 'pagoda', 0.5, 3.6, 0.2);
      const bone = pbr({ color: 0xd8ceb0, roughness: 0.7 }, { surface: 'plain' });
      // Sườn thú khổng lồ bắc qua lối đi
      const rib = combine([-1, 1].map((s): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[4.9, -0.6], [5.5, 2.2], [4.2, 4.6], [1.7, 6], [0.25, 6.3]].map(([x, y]) => new THREE.Vector3(x * s, y, (6.3 - y) * 0.12))), 20, 0.22, 7)).concat(new THREE.SphereGeometry(0.5, 9, 7).scale(1, 0.8, 1.5).translate(0, 6.3, 0))), ribs: Placement[] = [];
      for (let i = 0; i + 1 < k.nodes.length; i++) { const a = k.nodes[i], b = k.nodes[i + 1], n = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 3); if (b.span) continue; for (let s = 1; s < n; s++) { const t = s / n, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); const r = lerp(a.r, b.r, t); if (r < 4.8) ribs.push({ x, y: k.height(x, z), z, rot: Math.atan2(b.x - a.x, b.z - a.z), scale: Math.max(0.9 + k.rng() * 0.15, (r + 0.3) / 5) }); } }
      k.group.add(instanced(rib, bone, ribs));
      const skull = combine([new THREE.SphereGeometry(0.3, 12, 9).scale(0.85, 0.95, 1).translate(0, 0.3, 0), new THREE.BoxGeometry(0.28, 0.16, 0.22).translate(0, 0.06, 0.17)]), heap = combine(Array.from({ length: 16 }, (_, i) => { const l = i < 8 ? 0 : i < 13 ? 1 : 2, a = i * 2.4, r = [0.85, 0.5, 0.15][l]; return skull.clone().rotateY(a).translate(Math.cos(a) * r, l * 0.42, Math.sin(a) * r); }));
      props(k, heap, bone, 4, 1, [0.75, 1]);
      stand(k, skull, bone, 160, 0.2, 3, [0.7, 1.3], 0.1, 0.9);
      stand(k, crystals(21), pbr({ color: 0x3c5a1c, roughness: 0.25, emissive: 0x86e03c, emissiveIntensity: 1.1 }), 30, 0.4, 2.6, [0.6, 1.5], 0.05, 0.5);
      k.nodes.forEach((n, i) => { for (const p of k.ringAt(i, n.fight ? 3 : 1, 0.6, i)) k.light(p.x, k.height(p.x, p.z) + 1.8, p.z, 0xa8ff60, 13); });
      const tusk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.4, 0], [0.5, 2.4, 0], [-0.3, 4.8, 0], [-2, 6.4, 0]].map((p) => new THREE.Vector3(...p))), 18, 0.3, 8);
      k.group.add(instanced(tusk, bone, k.ringAt(k.nodes.length - 1, 14, -0.5).map((p) => { k.block(p.x, p.z, 0.42); return { x: p.x, y: 0, z: p.z, rot: p.a - Math.PI / 2 }; })));
    },
  },
  sa: {
    name: 'Lạc Nhật Sa Hải', subtitle: 'Mặt trời không lặn hẳn', rim: 'open', ground: () => pbr({ color: 0xd8ac6c, roughness: 1 }, { surface: 'drift' }), rock: 0xb8885c, moss: 0, floor: 0xb89468,
    fall: [320, 0xe8c080, 0xfff0c8, 0.03, 0.12, 0.9, 0.1], mist: [0xf0c890, 0.32], lamp: 0xffb050,
    paint: { roof: 0xb07840, stone: 0xe0c090, cliff: 0xc8905c, cap: 0xe6bc7c, paint: 0xe8c8a0, turf: 0xd8ac6c }, bridge: 'plank', peaks: { near: 9, far: 20, tall: [34, 70], sink: 14, tint: 0xc08858 },
    plants: [{ kinds: ['tree_c'], colors: [0xc8a848, 0xa89a3c], count: 9, near: 2, far: 12, size: [0.7, 1] }], shrubs: [0xb09a4c, 0xc8a85c], grass: 0xc8a860,
    deco: (k) => {
      k.scatter('pagoda', 4, 14, 26, [0.7, 1], { sink: 9, tilt: 0.22 }); k.scatter('tent', 9, 4, 12, [0.9, 1.3], { out: true }); k.scatter('house', 7, 7, 18, [0.9, 1.1], { sink: 1.9, tilt: 0.16 });
      k.gatehouse(1, 'gate', 0.95); k.gatehouse(12, 'fort', 0.9); k.wallRow(12, 6, 1.4); k.oasis(0);
      const sand = MAT.paving(0, 1.1, 0xb89468);
      props(k, column(2.6, 0.4, true), sand, 4, 0.7, [0.85, 1.1]);
      const b = buddhaStatue(), sunk = pbr({ color: 0xb08a60, roughness: 0.95 }, { surface: 'rock', moss: 0 });
      for (const [i, s] of [[2, 4.4], [6, 3.4], [10, 3.8]] as const) { const n = k.nodes[i], side = Math.sign(n.x) || 1, x = n.x + side * (n.r + 5), z = n.z; k.group.add(solid(b.clone().scale(s, s, s), sunk, x, k.height(x, z) - 1.6 * s * 0.5, z, side > 0 ? -Math.PI / 2 : Math.PI / 2)); }
      dunes(k); stand(k, deadTree(9, 4), timber(0x7a5a3c), 9, 1, 6, [0.7, 1.2]);
      stand(k, column(6.5, 0.62, true), sand, 14, 3, 12, [0.8, 1.6], 0.6, 0.5);
      pillars(k, k.nodes.length - 1, 12, 5.2, sand, 0.5, 0xffb050);
    },
  },
  lo: {
    name: 'Thiên Hỏa Lô', subtitle: 'Lò luyện trong lòng núi lửa', rim: 'lava', ground: () => pbr({ color: 0x4a3a36, roughness: 0.95 }, { surface: 'cliff', moss: 0 }), rock: 0x3c302e, moss: 0, floor: 0x54443e,
    fall: [260, 0xff6a1c, 0xffc060, 0.032, -0.9, 0.5, 2], mist: [0x8c3c20, 0.3], lamp: 0xff7a2c,
    paint: { cliff: 0x54423c, moss: 0, stone: 0x8c7468, roof: 0x5a3028, paint: 0xa88074, paper: 0xff7a30, paperGlow: 1.6 }, bridge: 'plank', rail: true, peaks: { near: 14, far: 22, tall: [40, 90], sink: 12, tint: 0x40302c },
    plants: [], shrubs: [0x6c3428, 0x8c4024], grass: null,
    deco: (k) => {
      stand(k, deadTree(9, 5.5), timber(0x241a18), 22, 0.8, 5, [0.7, 1.2], 0.1); lavaFalls(k); k.gatehouse(13, 'fort', 0.8); k.vista(0, 'tower', 1.1, 2.6, 0.2); for (const i of [2, 7, 12]) k.beside(i, 'tower', 2.4, [-1]);
      stand(k, rockGeometry(9), DARK(), 40, 1.5, 14, [1, 3.4], 0.25, 0.4);
      const iron = pbr({ color: 0x3c3434, roughness: 0.5, metalness: 0.75 }, { surface: 'metal' });
      props(k, combine([new THREE.CylinderGeometry(0.62, 0.42, 0.6, 12).translate(0, 1, 0), ...[0, 1, 2].map((i) => new THREE.CylinderGeometry(0.07, 0.1, 0.9, 6).rotateZ(0.2).translate(0.42, 0.42, 0).rotateY((i / 3) * TAU))]), iron, 4, 0.62, [0.9, 1.1], [0xff7a2c, 1.7]);
      k.group.add(instanced(new THREE.SphereGeometry(0.46, 12, 8).scale(1, 0.5, 1).translate(0, 1.28, 0), glow(0xff6a1c, 1.9), k.nodes.flatMap((n, i) => (n.fight && n !== k.end ? k.ringAt(i, 4, -0.55, i) : [])).map((p) => ({ x: p.x, y: k.height(p.x, p.z), z: p.z }))));
      // Lò lớn sau võ đài
      const e = k.end, z = e.z + e.r + 6.5;
      k.group.add(solid(combine([new THREE.CylinderGeometry(4.4, 3.2, 5.6, 20).translate(0, 5.2, 0), new THREE.TorusGeometry(4.5, 0.42, 8, 26).rotateX(Math.PI / 2).translate(0, 8, 0), new THREE.TorusGeometry(3.7, 0.3, 8, 26).rotateX(Math.PI / 2).translate(0, 3.6, 0), ...[0, 1, 2].map((i) => new THREE.CylinderGeometry(0.5, 0.75, 6, 8).rotateZ(0.16).translate(3.4, 0.6, 0).rotateY((i / 3) * TAU + 0.5)), ...[-1, 1].map((s) => new THREE.TorusGeometry(1.2, 0.26, 8, 18).translate(s * 4.4, 9.2, 0))]), iron, e.x, 0, z), new THREE.Mesh(new THREE.CircleGeometry(4, 28).rotateX(-Math.PI / 2).translate(e.x, 7.9, z), glow(0xff6a1c, 1.6)));
      k.light(e.x, 7, z - 4, 0xff7a2c, 60);
      pillars(k, k.nodes.length - 1, 8, 4.6, DARK(), 0, 0xff7a2c);
    },
  },
  loi: {
    name: 'Tử Điện Lôi Trì', subtitle: 'Ao sét treo giữa trời', rim: 'cliff', ground: () => pbr({ color: 0x7a7a84, roughness: 0.95 }, { surface: 'cliff', moss: 0.1 }), rock: 0x5c5a74, moss: 0.1, floor: 0x807e8c,
    fall: [200, 0xb49cff, 0xeae0ff, 0.028, -0.5, 0.5, 2], mist: [0x8078b8, 0.5], lamp: 0xa88cff,
    paint: { cliff: 0x716e8c, moss: 0.25, stone: 0xa8a4c4, roof: 0x5a4c9c, paint: 0xb8b0d8, paper: 0xb49cff, turf: 0x5c6a7c }, bridge: 'plank', rail: true, peaks: { near: 14, far: 26, tall: [70, 130], sink: 46, tint: 0x6a6888 },
    plants: [{ kinds: ['pine_a', 'pine_b'], colors: [0x5c7c8c, 0x4c6880, 0x7088a0], count: 60, near: 0.5, far: 3.4, size: [0.55, 1] }], shrubs: [0x6c7cb0, 0x5c6c94, 0x8478c0], grass: 0x7c84b4,
    deco: (k) => {
      k.isles(16, 22, 70, [3, 10], ['pavilion', 'pine_a', '']); k.vista(0, 'pavilion', 0.9, 4, 0.2); k.gatehouse(17, 'gate', 0.85);
      const iron = pbr({ color: 0x4a4660, roughness: 0.4, metalness: 0.8 }, { surface: 'metal' }), spire = combine([new THREE.CylinderGeometry(0.1, 0.26, 4.4, 6).translate(0, 2.2, 0), new THREE.TorusGeometry(0.42, 0.06, 6, 16).rotateX(Math.PI / 2).translate(0, 3.2, 0), new THREE.TorusGeometry(0.3, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0, 3.8, 0)]), orb = glow(0xa88cff, 3.6);
      const tips: Placement[] = [], add = (i: number, n: number): void => { const l = k.ringAt(i, n, -0.6, i); k.group.add(instanced(spire, iron, l.map((p) => ({ x: p.x, y: k.height(p.x, p.z) - 0.1, z: p.z })))); for (const p of l) { const y = k.height(p.x, p.z); tips.push({ x: p.x, y: y + 4.55, z: p.z }); k.block(p.x, p.z, 0.3); k.light(p.x, y + 4.2, p.z, 0xa88cff, 16); } };
      k.nodes.forEach((n, i) => { if (n.fight) add(i, n === k.end ? 10 : 4); });
      k.group.add(instanced(new THREE.IcosahedronGeometry(0.24, 1), orb, tips, { cast: false }));
      stand(k, crystals(5), pbr({ color: 0x6a50c0, roughness: 0.15, emissive: 0x5a34d0, emissiveIntensity: 0.9 }), 36, 0.3, 1.6, [0.7, 1.7], 0.1, 0.5);
    },
  },
  cung: {
    name: 'Thiên Ma Cung', subtitle: 'Cung điện chỉ có người quỳ', rim: 'wall', ground: () => pbr({ color: 0x7c7074, roughness: 1 }, { surface: 'cliff', moss: 0 }), rock: 0x4a4448, moss: 0, floor: 0x5e565c,
    fall: [140, 0xff4a5c, 0xffa0a8, 0.03, -0.3, 0.5, 1.6], mist: [0x5c2434, 0.34], lamp: 0xff4a5c,
    paint: { roof: 0x3a2c44, stone: 0x6c6078, paint: 0x9a6070, paper: 0xff4a5c, paperGlow: 1.5, gold: 0xc87a4c, cliff: 0x443c4e, moss: 0 }, bridge: 'stone', rail: true, peaks: { near: 12, far: 22, tall: [60, 110], sink: 10, tint: 0x342c3c },
    plants: [{ kinds: ['tree_a', 'tree_c'], colors: [0xc0203c, 0x8c1c34, 0xe03c50], count: 46, near: 1.2, far: 9, size: [0.7, 1.05], bloom: true }], shrubs: [0x7c2438, 0x5c1c30], grass: null,
    deco: (k) => {
      k.gatehouse(1, 'gate', 1.05); k.gatehouse(4, 'fort', 0.95); k.gatehouse(14, 'gate', 1.05);
      for (const [i, s] of [[5, 1], [9, -1]] as const) k.beside(i, 'hall', 15, [s], 0.62); for (const [i, s] of [[2, -1], [7, -1], [11, 1]] as const) k.beside(i, 'house', 5.6, [s], 1.15); k.vista(0, 'pagoda', 0.85, 5.8, 0.4);
      const black = pbr({ color: 0x2c2430, roughness: 0.35, metalness: 0.2 }, { surface: 'wood' }), lamps = new Lanterns();
      k.nodes.forEach((n, i) => { if (n.fight && n !== k.end) pillars(k, i, 8, 6.4, black); });
      const lion = MAT.stone(0), g = guardianLion();
      for (const i of [1, 3, 4, 13, 14]) for (const s of [-1, 1]) { const n = k.nodes[i], x = n.x + s * (n.r - 0.9), z = n.z; k.group.add(solid(g.clone(), lion, x, k.height(x, z), z, Math.PI)); k.block(x, z, 0.95); }
      // Cổng mái cong ở mỗi quãng hẹp
      if (!hasKit()) for (const i of [1, 3, 6]) { const n = k.nodes[i], y = k.height(n.x, n.z + 1.5), w = n.r + 0.9; k.group.add(solid(combine([-1, 1].map((s): THREE.BufferGeometry => new THREE.CylinderGeometry(0.34, 0.38, 6, 12).translate(s * w, 3, 0)).concat(new THREE.BoxGeometry(w * 2 + 1.6, 0.6, 0.5).translate(0, 5.3, 0))), timber(0x5a1420), n.x, y, n.z + 1.5), solid(curvedRoof(w + 1.7, 1.9, 1.7, w, 0.7), MAT.roof(0), n.x, y + 5.7, n.z + 1.5)); for (const s of [-1, 1]) { lamps.add(n.x + s * (w - 1), y + 5, n.z + 1.5, 1.2); k.light(n.x + s * (w - 1), y + 4, n.z + 1.5, 0xff5a4c, 16); } }
      k.group.add(lamps.group); k.each.push(() => lamps.update());
      pillars(k, k.nodes.length - 1, 14, 7.4, black, 0, 0xff4a5c);
      // Ngai đen
      const e = k.end, z = e.z + e.r + 2.6;
      k.behind('hall', 21, 1.1, 5);
      k.group.add(solid(combine([new THREE.BoxGeometry(9, 1.4, 5).translate(0, 0.5, 0), new THREE.BoxGeometry(6.4, 1.1, 3.6).translate(0, 1.7, 0.4), new THREE.BoxGeometry(2.6, 0.7, 1.5).translate(0, 2.6, 0.5), new THREE.BoxGeometry(2.8, 4.6, 0.5).translate(0, 4.6, 1.4), ...[-1, 1].map((s) => new THREE.ConeGeometry(0.4, 2.6, 5).rotateZ(-s * 0.35).translate(s * 1.5, 7.6, 1.4))]), black, e.x, 0, z)); k.light(e.x, 5, z - 2, 0xff4a5c, 40);
    },
  },
  hoang: {
    name: 'Cửu U Hoàng Tuyền', subtitle: 'Nơi kẻ thù cũ xếp hàng chờ', rim: 'wall', ground: () => pbr({ color: 0x46524a, roughness: 1 }, { surface: 'rock', moss: 0.2 }), rock: 0x3c4844, moss: 0.2, floor: 0x485450,
    fall: [220, 0x60ffb8, 0xd0ffe8, 0.03, -0.24, 0.4, 1.7], mist: [0x4c8c74, 0.5], lamp: 0x50ffb0,
    paint: { cliff: 0x4c5c54, moss: 0.6, stone: 0x8ca498, roof: 0x3c6458, paint: 0x8cb0a0, paper: 0x60ffc0, paperGlow: 1.4 }, bridge: 'plank', peaks: { near: 12, far: 20, tall: [46, 90], sink: 12, tint: 0x3c4c46 },
    plants: [{ kinds: ['willow'], colors: [0x3cae88, 0x2c8c74, 0x58d0a0], count: 48, near: 0.6, far: 5, size: [0.8, 1.35] }], shrubs: [0x2c9474, 0x44b890, 0x2c7464], grass: 0x3ca884, streams: true,
    deco: (k) => {
      mushrooms(k, 170, 0x60ffd0, 0x2c7c74); lotus(k, 260, 0x80ffe0); k.vista(0, 'pagoda', 0.62, 4.6, 0.2); k.vista(1, 'pavilion', 0.95, 4, 0.2); k.scatter('boat', 6, 4, 14, [0.9, 1.2], { y: -0.5 }); k.gatehouse(14, 'gate', 0.8);
      // Bỉ ngạn đỏ hai bên đường
      const petal = combine(Array.from({ length: 8 }, (_, i): THREE.BufferGeometry => new THREE.PlaneGeometry(0.05, 0.34, 1, 3).translate(0, 0.17, 0).rotateX(0.95).rotateY((i / 8) * TAU).translate(0, 0.5, 0)).concat(new THREE.CylinderGeometry(0.012, 0.016, 0.5, 4).translate(0, 0.25, 0)));
      const red = pbr({ color: 0xd8202c, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x8a0c14, emissiveIntensity: 0.6 }, { wind: 'grass' }), list: Placement[] = [], x0 = Math.min(...k.nodes.map((n) => n.x - n.r)), x1 = Math.max(...k.nodes.map((n) => n.x + n.r));
      for (let i = 0; i < 9000 && list.length < 1300; i++) { const x = lerp(x0, x1, k.rng()), z = lerp(k.start.z - 5, k.end.z + k.end.r, k.rng()), d = k.edge(x, z); if (d > 0.8 || d < -2.6 || k.rng() > smoothstep(-2.6, -0.4, d)) continue; list.push({ x, y: k.height(x, z) - 0.03, z, rot: k.rng() * TAU, scale: 0.8 + k.rng() * 0.7 }); }
      k.group.add(instanced(petal, red, list, { cast: false }));
      const grave = combine([new THREE.BoxGeometry(0.75, 1.3, 0.2).translate(0, 0.65, 0), new THREE.CylinderGeometry(0.375, 0.375, 0.2, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 1.3, 0), new THREE.BoxGeometry(1, 0.2, 0.5).translate(0, 0.1, 0)]);
      props(k, grave, MAT.stone(0.5), 6, 0.5, [0.9, 1.2]);
      stand(k, grave, MAT.stone(0.5), 60, 0.5, 3.4, [0.8, 1.3], 0.1, 0.35);
      stand(k, deadTree(14, 7), timber(0x24201f), 12, 0.8, 5, [0.7, 1.2], 0.1);
      k.nodes.forEach((n, i) => { for (const p of k.ringAt(i, n.fight ? 3 : 1, 0.2, i * 2)) { const y = k.height(p.x, p.z) + 2.1; k.group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2).translate(p.x, y, p.z), glow(0x50ffb0, 3))); k.light(p.x, y, p.z, 0x50ffb0, 14); } });
      pillars(k, k.nodes.length - 1, 10, 5.4, DARK(), 0, 0x50ffb0);
    },
  },
  tien: {
    name: 'Trụy Tiên Đài', subtitle: 'Mảnh trời vỡ trôi giữa mây', rim: 'cliff', ground: () => pbr({ color: 0xc8bca0, roughness: 0.9 }, { surface: 'cliff', moss: 0.25 }), rock: 0xb0a488, moss: 0.2, floor: 0xd0c4a4,
    fall: [260, 0xffe08a, 0xfff8dc, 0.035, 0.3, 0.7, 1.2], mist: [0xffe8c0, 0.45], lamp: 0xffd060,
    paint: { roof: 0xd89a3c, stone: 0xfff4dc, cliff: 0xc4b494, moss: 0.4, turf: 0x9cae50, paint: 0xfff0dc }, bridge: 'stone', rail: true, peaks: { near: 12, far: 26, tall: [70, 130], sink: 54, tint: 0xb8a688 },
    plants: [{ kinds: ['tree_a', 'tree_b', 'tree_c'], colors: [0xffb0c8, 0xffc8d8, 0xffdc80, 0xff98b8], count: 90, near: 0.4, far: 3, size: [0.6, 1], bloom: true }], shrubs: [0x9cb050, 0xc0b04c, 0xffb0c8], grass: 0xb8c05c,
    deco: (k) => {
      k.isles(20, 20, 80, [4, 13], ['pavilion', 'tree_a', 'pagoda', 'tree_b']); k.vista(0, 'pagoda', 0.7, 5, 0.3); k.vista(1, 'pavilion', 1, 4.2, 0.2); k.gatehouse(0, 'gate', 0.8); cranes(k, 14, 12);
      const marble = pbr({ color: 0xe0d6bc, roughness: 0.45 }, { surface: 'rock', moss: 0.05 });
      k.nodes.forEach((n, i) => { if (n.fight && n !== k.end) pillars(k, i, 6, 5, marble, 0.4, 0xffd060); });
      pillars(k, k.nodes.length - 1, 14, 6.8, marble, 0.3, 0xffd060);
      const e = k.end;
      for (let i = 0; i < 22; i++) { const a = k.rng() * TAU, r = e.r - 2.6 + k.rng() * 1.8, x = e.x + Math.sin(a) * r, z = e.z + Math.cos(a) * r; if (Math.cos(a) < -0.75) continue; const s = plantedSword(0xffd060, 0.5, 1.1 + k.rng() * 0.5); s.position.set(x, -0.2, z); s.rotation.set(lean(k.rng, 0.5), a, lean(k.rng, 0.5)); k.group.add(s); k.block(x, z, 0.36); }
      // Cổng trời gãy sau lưng Boss
      const ring = new THREE.TorusGeometry(7, 0.55, 10, 60, Math.PI * 1.62).rotateZ(-0.35).translate(0, 6.6, 0), z = e.z + e.r + 3.5; k.group.add(solid(ring, MAT.gold(), e.x, 0, z), solid(new THREE.TorusGeometry(5.6, 0.12, 8, 60, Math.PI * 1.5).rotateZ(0.6).translate(0, 6.6, 0), glow(0xffd060, 2.4), e.x, 0, z)); k.light(e.x, 6, z - 2, 0xffd060, 40);
    },
  },
  thanh: {
    name: 'Tiên Thành', subtitle: 'Bốn phương tu sĩ, một sân hoa đào', rim: 'cliff', ground: () => pbr({ color: 0xb4ae9c, roughness: 1 }, { surface: 'cliff', moss: 1 }), rock: 0xa8a294, moss: 0.8, floor: 0xb0aa9c,
    fall: [320, 0xe88aa6, 0xffd9e4, 0.15, 0.6, 1.1, 0], mist: [0xe4eef8, 0.4], lamp: 0xffb050,
    paint: { moss: 0.5, roof: 0x3f94a8, stone: 0xfffaf0, cliff: 0xbdb29c, turf: 0x7fa048 }, bridge: 'stone', rail: true, peaks: { near: 18, far: 28, tall: [70, 140], sink: 56, tint: 0xb4ac98, crown: true },
    plants: [{ kinds: ['tree_a', 'tree_c', 'tree_b'], colors: [0xffa8c8, 0xffc8da, 0xff94b8], count: 70, near: 0.5, far: 5, size: [0.6, 1.05], bloom: true }, { kinds: ['pine_a', 'pine_b'], colors: [0x4c7a4c, 0x608a50], count: 26, near: 0.6, far: 5, size: [0.6, 1] }], shrubs: [0x5c8a40, 0x78a04c, 0xffa8c4], grass: 0x8cb054,
    deco: (k) => {
      lanternPosts(k, 0xffb050); k.gatehouse(1, 'gate', 1.05); k.gatehouse(2, 'gate', 0.9); k.behind('hall', 21, 1.15, 5); k.vista(0, 'pagoda', 1, 6.2, 0.4); k.vista(1, 'pavilion', 1.25, 5.2, 0.2);
      const e = k.end; for (const [a, id] of [[0.95, 'house'], [2.2, 'house'], [-0.95, 'house'], [-2.2, 'house'], [0.55, 'pagoda'], [-0.55, 'pagoda']] as const) k.annex(id, e.x + Math.sin(a) * (e.r + (id === 'house' ? 5.4 : 8)), e.z + Math.cos(a) * (e.r + (id === 'house' ? 5.4 : 8)), id === 'house' ? 6 : 6.4, id === 'house' ? 1.1 : 0.62);
      k.isles(14, 24, 84, [5, 12], ['pavilion', 'tree_a', 'tree_b', 'pagoda']); cranes(k, 12, 12); k.waterfall(0, 30, 5); k.waterfall(1, 30, 5);
      const lion = guardianLion(); for (const s of [-1, 1]) for (const [z, y] of [[-32.5, -7], [-15.5, 0]]) { const m = solid(lion, MAT.stone(0.1), s * 4, y, z, Math.PI); m.scale.setScalar(1.1); k.group.add(m); k.block(s * 4, z, 1); }
      // Bệ cây đào cổ thụ giữa sân và vòng bồ đoàn
      k.group.add(solid(new THREE.CylinderGeometry(1.9, 2.1, 0.5, 40), MAT.stone(0.2), 0, 0.25, 15.5), solid(combine(MATS.map((m) => new THREE.CylinderGeometry(0.52, 0.56, 0.09, 28).translate(m.x, 0.045, m.z))), pbr({ color: 0xb89a5a, roughness: 1 }, { surface: 'cloth' }))); k.block(0, 15.5, 2.1);
      k.put('tree_a', [{ x: 0, y: 0.4, z: 15.5, rot: 0.6, scale: 1.35, color: new THREE.Color(0xffa4c4) }], { bloom: true }); k.put('bush', Array.from({ length: 9 }, (_, i) => ({ x: Math.sin(i * 0.7) * 1.3, y: 0.42, z: 15.5 + Math.cos(i * 0.7) * 1.3, rot: i, scale: 0.6, color: new THREE.Color(i % 2 ? 0x78a04c : 0xffb4cc) })), { cast: false });
      const urn = combine([new THREE.CylinderGeometry(0.9, 0.62, 0.9, 20).translate(0, 1, 0), new THREE.TorusGeometry(0.92, 0.09, 8, 24).rotateX(Math.PI / 2).translate(0, 1.45, 0), ...[0, 1, 2].map((i): THREE.BufferGeometry => new THREE.CylinderGeometry(0.1, 0.13, 0.7, 8).translate(0.5, 0.32, 0).rotateY((i * TAU) / 3))]);
      k.group.add(solid(urn, pbr({ color: 0x9c7a3c, roughness: 0.4, metalness: 0.8 }, { surface: 'metal' }), 0, 0, 27)); k.block(0, 27, 1.1); k.light(0, 1.9, 27, 0xff9440, 14);
    },
  },
};
/** Dung nham: vỏ nguội trôi trên nền đỏ. Màu mảng lớn giữ dưới 1 để quầng sáng không trắng xóa. */
const lavaMaterial = (): THREE.ShaderMaterial => fxMaterial(/* glsl */ `void main(){ vec2 p=vWPos.xz*.16; float w=fbm2(p*1.3+uTime*.03), n=fbm2(p*2.4+w*2.2-vec2(uTime*.025,uTime*.04)), k=smoothstep(.62,.38,n);
  float vein=smoothstep(.09,0.,abs(n-.5)); vec3 c=mix(vec3(.05,.018,.014),vec3(.62,.12,.018),k); c+=vec3(1.1,.42,.08)*vein*(.6+.4*sin(uTime*.7+w*9.)); gl_FragColor=vec4(wuxiaFog(c,vWPos),1.); }`,
{}, { transparent: false, depthWrite: true, blending: THREE.NormalBlending });

/** Trời và nắng của ba màn đầu và Tiên Thành. */
const MAIN: Record<'bamboo' | 'temple' | 'huashan' | 'town', Look & { site: SiteId }> = {
  bamboo: { site: 'truc', light: { tone: { shade: 0xdff2ee, lit: 0xfff6e0, contrast: 1.12 }, sunColor: 0xffe6b8, sunIntensity: 3.4, sunDir: [0.55, 0.72, 0.42], sky: 0xb8dcc8, ground: 0x566030, hemi: 1, env: 0.5, exposure: 1.02, bloom: 0.36, fogColor: 0xb4d0bc, fogDensity: 0.0058, fogShape: [-0.4, 0.3, 0.5, 0.8], sunGlow: 0xffe6a8, wind: 1 }, sky: { top: 0x4a92c0, mid: 0x9ccfd4, horizon: 0xdce8cc, sunColor: 0xffe8b8, sunSize: 0.0006, stars: 0, clouds: 0.55, cloudLit: 0xfdfaf0, cloudDark: 0xaec4c0 } },
  temple: { site: 'tu', light: { tone: { shade: 0xf0e8ff, lit: 0xfff4e4, contrast: 1.06 }, sunColor: 0xffb070, sunIntensity: 3.3, sunDir: [-0.72, 0.42, 0.5], sky: 0xa89cc4, ground: 0x5a4030, hemi: 0.85, env: 0.5, exposure: 1.05, bloom: 0.42, fogColor: 0xd8aa94, fogDensity: 0.0042, fogShape: [-18, 0.24, 0.2, 0.7], sunGlow: 0xffa860, wind: 0.8 }, sky: { top: 0x3464a8, mid: 0xa494b4, horizon: 0xf8c090, sunColor: 0xffc080, sunSize: 0.0012, stars: 0.15, clouds: 0.72, cloudLit: 0xffd8b8, cloudDark: 0x8c708c } },
  town: { site: 'thanh', light: { tone: { shade: 0xe2ecff, lit: 0xfffaee, contrast: 1.12 }, sunColor: 0xfff0d4, sunIntensity: 3.1, sunDir: [-0.5, 0.66, -0.42], sky: 0xa8c8f4, ground: 0x6a6a58, hemi: 0.95, env: 0.55, exposure: 0.98, bloom: 0.32, fogColor: 0xb8cfe6, fogDensity: 0.0036, fogShape: [-22, 0.14, 0.24, 0.6], sunGlow: 0xffe8c0, wind: 0.8 }, sky: { top: 0x2c70c4, mid: 0x7cb4e8, horizon: 0xeef0ea, sunColor: 0xfff4dc, sunSize: 0.0009, stars: 0, clouds: 0.6, cloudLit: 0xffffff, cloudDark: 0xa4bcd8 } },
  huashan: { site: 'hoa', light: { tone: { shade: 0xe0ebff, lit: 0xfffaf2, contrast: 1.12 }, sunColor: 0xfff0d8, sunIntensity: 3, sunDir: [0.55, 0.6, -0.55], sky: 0xa8c8f0, ground: 0x6a7060, hemi: 0.9, env: 0.5, exposure: 0.98, bloom: 0.36, fogColor: 0xb4cce4, fogDensity: 0.0038, fogShape: [-34, 0.12, 0.3, 0.6], sunGlow: 0xffe8c4, wind: 1.3 }, sky: { top: 0x2f6cb8, mid: 0x7cb0e0, horizon: 0xdce8f2, sunColor: 0xfff4e0, sunSize: 0.0009, stars: 0, clouds: 0.62, cloudLit: 0xffffff, cloudDark: 0xaac0da } },
};
/** f0, f1: quãng phẳng ở hai đầu, phần giữa mới dốc. */
interface Seg { a: Node; b: Node; l: number; span: boolean; f0: number; f1: number }
const flatPart = (n: Node): number => (n.fight ? n.r - 0.3 : n.r * 0.45);
function seg(a: Node, b: Node, span = !!b.span): Seg {
  const l = Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z)), f = [flatPart(a), flatPart(b)], low = a.y < b.y ? 0 : 1;
  // Quá dốc thì bớt quãng phẳng của nút thường. Bãi đánh phải phẳng hết sàn, không thì sàn che lên một cái hố hoặc bậc thang đè lên sàn
  for (const i of [low, 1 - low]) if (!(i ? b : a).fight) f[i] = Math.max(0, f[i] - Math.max(0, Math.abs(b.y - a.y) / 0.7 - (l - f[0] - f[1])));
  return { a, b, l, span, f0: f[0], f1: f[1] };
}
/** Nhịp cầu: bắt đầu và kết thúc trong mặt đất một chút; cầu đá vồng lên, cầu ván võng xuống. Lòng cầu rộng hơn lối đi, lan can nằm đúng biên. */
const DECK = 1.6, camber = (l: number, u: number, stone: boolean, sag: number): number => (stone ? 2.6 * (l / 16) * 0.8 * Math.max(0, Math.cos((u - 0.5) * Math.PI)) ** 0.9 : -sag * Math.sin(u * Math.PI) ** 2);

/** Mọi màn chơi dùng chung một cách dựng: chuỗi bãi đất theo `SITES`, mép đất, cây cối và công trình theo chủ đề. */
export function buildWild(look?: Look): Area {
  const id = look?.site ?? 'trai', { main: nodes, sides } = SITES[id], th = THEMES[id], group = new THREE.Group(), rng = makeRng(1301 + Object.keys(SITES).indexOf(id) * 97);
  const start = nodes[0], next = nodes[1], end = nodes[nodes.length - 1], stone = th.bridge === 'stone';
  const chains = [nodes, ...sides.map((s) => [nodes[s.from], ...s.nodes])], segs = chains.flatMap((c) => c.slice(1).map((b, i) => seg(c[i], b)));
  /** Nền đất dựng thêm cho công trình ngoài biên, người chơi không bước lên được. */
  const pads: Seg[] = [], pad = (x: number, z: number, r: number, y: number, from?: Node): void => { const n: Node = { x, z, r, y }; pads.push(seg(from ?? n, n, false)); };
  const bounds = chains.map((c) => ({ type: 'path' as const, points: c.map((n) => ({ x: n.x, z: n.z, r: n.r })) })), flat = new CollisionWorld(() => 0, bounds), lane = new CollisionWorld(() => 0, chains.map((c) => ({ type: 'path' as const, points: c.map((n) => ({ x: n.x, z: n.z, r: 1.9 })) })));
  const along = (s: Seg, x: number, z: number): { t: number; d: number } => { const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, t = Math.min(1, Math.max(0, ((x - s.a.x) * dx + (z - s.a.z) * dz) / (s.l * s.l))); return { t, d: Math.hypot(x - s.a.x - dx * t, z - s.a.z - dz * t) - lerp(s.a.r, s.b.r, t) }; };
  const run = (s: Seg): number => Math.max(0.5, s.l - s.f0 - s.f1), steep = (s: Seg): boolean => !s.span && Math.abs(s.b.y - s.a.y) / run(s) > 0.24, rise = (s: Seg, t: number): number => lerp(s.a.y, s.b.y, Math.min(1, Math.max(0, (t * s.l - s.f0) / run(s))));
  /** Khoảng cách tới đất thật (không tính cầu) và độ cao mặt đất tại đó, trộn mượt giữa các đoạn. */
  const tips = chains.map((c) => c[c.length - 1]), land = (x: number, z: number): { d: number; y: number } => {
    let best = Infinity; const hit: { d: number; y: number }[] = [];
    // Bãi cuối mỗi nhánh là trọn một vòng tròn như biên đi lại, không thì hai vai võ đài hụt đất
    for (const n of tips) { const d = Math.hypot(x - n.x, z - n.z) - n.r; hit.push({ d, y: n.y }); best = Math.min(best, d); }
    for (const s of segs) if (s.span) { for (const n of [s.a, s.b]) { const d = Math.hypot(x - n.x, z - n.z) - n.r; hit.push({ d, y: n.y }); best = Math.min(best, d); } } else { const { t, d } = along(s, x, z); hit.push({ d, y: rise(s, t) }); best = Math.min(best, d); }
    for (const s of pads) { const { t, d } = along(s, x, z); hit.push({ d, y: rise(s, t) }); best = Math.min(best, d); }
    let w = 0, y = 0; for (const h of hit) { const k = Math.exp(-(h.d - best) * 1.6); w += k; y += h.y * k; }
    return { d: best, y: y / w };
  };
  const bottom = Math.min(...nodes.map((n) => n.y)), wet = th.rim === 'water' || th.rim === 'lava', level = th.rim === 'lava' ? -0.9 : wet || th.streams ? -0.5 : -1e3;
  const ground = (x: number, z: number): number => {
    const { d, y } = land(x, z); if (d <= 0.3) return y;
    const o = d - 0.3, rough = fbm2(x * 0.16, z * 0.16, 4), lump = (fbm2(x * 0.5 + 9, z * 0.5, 3) - 0.5) * smoothstep(0, 1.5, o);
    if (th.rim === 'cliff') return Math.max(bottom - 46, y + lump * 0.9 - Math.max(0, o - 1) ** 1.5 * (0.7 + rough * 3));
    // Vách dựng hai bên lối đi, nhưng dưới cầu là khe sâu
    if (th.rim === 'wall') { const k = gorge(x, z) * smoothstep(0.4, 2.6, o); return lerp(y + lump + Math.min(15, Math.max(0, o - 0.6) ** 1.35 * (0.5 + rough * 1.6)), y - 7 + lump * 2, k); }
    if (th.rim === 'open') { const dip = th.streams ? brook(x, z) : 0; return lerp(y + lump + smoothstep(1, 17, o) * (2.2 + rough * 5), -2.4, dip); }
    return Math.max(-3.4, y + lump * 0.5 - o ** 1.15 * (0.5 + rough * 0.7));
  };
  /** Viền ngoài cùng hạ dần xuống nền rộng quanh khu. */
  const skirt = bottom - 4, outer = (x: number, z: number): number => (th.rim === 'open' || th.rim === 'wall' ? lerp(skirt - 1, ground(x, z), smoothstep(0, 16, Math.min(x - x0, x1 - x, z - za, zb - z))) : ground(x, z));
  const spans = segs.filter((s) => s.span), across = (s: Seg, x: number, z: number): { u: number; v: number } => { const dx = (s.b.x - s.a.x) / s.l, dz = (s.b.z - s.a.z) / s.l, mx = x - (s.a.x + s.b.x) / 2, mz = z - (s.a.z + s.b.z) / 2; return { u: mx * dx + mz * dz, v: mz * dx - mx * dz }; };
  /** Khe cắt ngang dưới cầu ở khu có vách. */
  const gorge = (x: number, z: number): number => { let k = 0; for (const s of spans) { const { u, v } = across(s, x, z); k = Math.max(k, smoothstep(s.l * 0.5 + 1, s.l * 0.5 - 2, Math.abs(u)) * smoothstep(12, 5, Math.abs(v))); } return k; };
  // Suối chảy ngang dưới cầu
  const brook = (x: number, z: number): number => { let k = 0; for (const s of spans) { const { u, v } = across(s, x, z), bend = Math.sin(v * 0.09) * 3.2; k = Math.max(k, smoothstep(s.l * 0.5 - 1.4, s.l * 0.5 - 4.6, Math.abs(u - bend * smoothstep(3, 14, Math.abs(v)))) * smoothstep(52, 30, Math.abs(v))); } return k; };
  /** Cao độ đi được, đọc từ chính lưới đất, sàn, bậc thang và mặt cầu đã vẽ. Dựng xong cảnh mới có. */
  let foot: Footing | null = null;
  const col = new CollisionWorld((x, z) => (foot ? foot.at(x, z) : ground(x, z)), bounds), sc = new Scenery(group, th.paint), every = chains.flat(), X0 = Math.min(...every.map((n) => n.x - n.r)), X1 = Math.max(...every.map((n) => n.x + n.r)), za = start.z - 30, zb = end.z + end.r + 50, x0 = X0 - 30, x1 = X1 + 30;
  const lights: Area['lights'] = [], each: Kit['each'] = [], later: ((soil: (x: number, z: number) => number) => void)[] = [], decor: { x: number; z: number; r: number }[] = [];
  /** Chỗ dành cho công trình: cây và đá tránh ra. */
  const keep = (x: number, z: number, r: number): void => { decor.push({ x, z, r }); }, free = (x: number, z: number, m = 0): boolean => decor.every((d) => Math.hypot(d.x - x, d.z - z) > d.r + m);
  /** Dời một điểm ra xa đường cho tới khi cách mép đủ `need`; kẹt giữa hai lối thì bỏ. */
  const clear = (x: number, z: number, need: number): { x: number; z: number } | null => { for (let i = 0; i < 4; i++) { const d = flat.boundaryDistance(x, z); if (d >= need - 0.02) return { x, z }; const gx = flat.boundaryDistance(x + 0.05, z) - flat.boundaryDistance(x - 0.05, z), gz = flat.boundaryDistance(x, z + 0.05) - flat.boundaryDistance(x, z - 0.05), g = Math.hypot(gx, gz) || 1; x += (gx / g) * (need - d); z += (gz / g) * (need - d); } return null; };
  /** Dời một vật rải sao cho phần cứng ngang tầm thân người đi trên đường không lấn vào đường. `wide(y0, y1)`: bán kính phần cứng giữa hai độ cao tính từ gốc. */
  let soiled: Footing | null = null; // có rồi thì hỏi độ cao đất trên lưới thật; trước đó lấy theo công thức, chừa sai số trên vách dốc
  const slant = segs.filter((s) => s.span || Math.abs(s.b.y - s.a.y) > 0.6);
  /** Lối dốc hay cầu vồng ở gần: tán cây cao quá đầu người ở chân dốc lại vướng ngang mặt người ở lưng dốc. */
  const snags = (p: { x: number; z: number }, soil: number, wide: (y0: number, y1: number) => number): boolean => slant.some((s) => { const { t, d } = along(s, p.x, p.z); if (d > 5) return false; for (let o = -5; o <= 5; o++) { const u = t + o / s.l; if (u < 0 || u > 1) continue; const h = (s.span ? s.a.y + camber(s.l - DECK * 2, u, stone, 0.5) : rise(s, u)) - soil; if (wide(h + 0.1, h + 1.9) > Math.hypot(p.x - lerp(s.a.x, s.b.x, u), p.z - lerp(s.a.z, s.b.z, u)) - lerp(s.a.r, s.b.r, u)) return true; } return false; });
  const settle = (x: number, z: number, wide: (y0: number, y1: number) => number): { x: number; z: number } | null => { let p: { x: number; z: number } | null = { x, z }; for (let i = 0; i < 5 && p; i++) { const soil = soiled ? soiled.soil(p.x, p.z) : ground(p.x, p.z), h = land(p.x, p.z).y - soil, d = flat.boundaryDistance(p.x, p.z), slack = soiled ? 0.12 : 0.7, need: number = wide(h + 0.2 - slack, h + 1.8 + slack); if (d < need - 0.02) p = clear(p.x, p.z, need); else if (snags(p, soil, wide)) p = clear(p.x, p.z, d + 0.8); else return p; } return null; };
  /** Các mảng chắn người của công trình, trong hệ của khu. */
  const parts = (p: PieceId, x: number, z: number, rot: number, scale: number): { x: number; z: number; hx: number; hz: number }[] => (BODY[p] ?? []).map(([a, b, hx, hz = 0]) => ({ x: x + (a * Math.cos(rot) + b * Math.sin(rot)) * scale, z: z + (b * Math.cos(rot) - a * Math.sin(rot)) * scale, hx: hx * scale, hz: hz * scale }));
  /** Đại điện dài và vuông, nền tròn không đỡ hết: đắp thêm hai dải đất dọc hai hông, không thì bốn góc điện thò ra giữa trời. */
  const flanks = (p: PieceId, x: number, z: number, rot: number, scale: number, y: number): void => { if (p !== 'hall') return; for (const s of [-1, 1]) { const at = (b: number): Node => { const a = 14.2 * s; return { x: x + (a * Math.cos(rot) + b * Math.sin(rot)) * scale, z: z + (b * Math.cos(rot) - a * Math.sin(rot)) * scale, r: 3.2 * scale, y }; }, f = at(9.5), b = at(-9.5); pad(f.x, f.z, f.r, y, b); keep(f.x, f.z, f.r + 1); keep(b.x, b.z, b.r + 1); } };
  const wall = (p: PieceId, x: number, z: number, rot: number, scale: number): void => { for (const q of parts(p, x, z, rot, scale)) if (q.hz) col.addBox(q.x, q.z, q.hx, q.hz, rot, true); else col.addCircle(q.x, q.z, q.hx, true); };
  /** Khoảng hở nhỏ nhất từ thân công trình tới lối đi. */
  const gapOf = (p: PieceId, x: number, z: number, rot: number, scale: number): number => Math.min(...parts(p, x, z, rot, scale).flatMap((q) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, c = Math.cos(a), s = Math.sin(a), k = q.hz ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1, u = c * k * q.hx, v = s * k * (q.hz || q.hx); return flat.boundaryDistance(q.x + u * Math.cos(rot) + v * Math.sin(rot), q.z + v * Math.cos(rot) - u * Math.sin(rot)); })));
  const dir = (i: number): { x: number; z: number; yaw: number } => { const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(nodes.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; };
  const tipOf = (i: number): { ux: number; uz: number } => { const s = sides[i], n = s.nodes[s.nodes.length - 1], b = s.nodes.length > 1 ? s.nodes[s.nodes.length - 2] : nodes[s.from], l = Math.hypot(n.x - b.x, n.z - b.z); return { ux: (n.x - b.x) / l, uz: (n.z - b.z) / l }; };
  /** Công trình cuối nhánh i chiếm ra tới đâu, tính từ tâm bãi. */ const reach: number[] = [];
  /** Dựng công trình ngoài mép bãi n theo hướng cho trước, lùi dần tới khi cả thân lẫn bậc cửa không chạm lối nào; xoay lệch thêm một chút nếu vướng nhánh. */
  const lodge = (p: PieceId, n: Node, ux: number, uz: number, radius: number, scale: number, power: number): void => {
    for (const turn of [0, 0.12, -0.12, 0.24, -0.24]) for (let out = 0; out < 4; out += 0.5) {
      const vx = ux * Math.cos(turn) + uz * Math.sin(turn), vz = uz * Math.cos(turn) - ux * Math.sin(turn), o = n.r + (FRONT[p] ?? radius) * scale + out, x = n.x + vx * o, z = n.z + vz * o, rot = Math.atan2(-vx, -vz); if (gapOf(p, x, z, rot, scale) < -0.05) continue;
      flanks(p, x, z, rot, scale, n.y); pad(x, z, radius + 0.5, n.y, { x: n.x + vx * n.r, z: n.z + vz * n.r, r: Math.min(3, radius), y: n.y }); keep(x, z, radius + 0.8); later.push(() => { sc.put(p, [{ x, y: n.y - 0.1, z, rot, scale }]); }); kit.light(n.x + vx * n.r, n.y + 2.7, n.z + vz * n.r, th.lamp, power); return;
    }
  };
  const kit: Kit = {
    group, col, rng, nodes, start, end, height: ground, clear, settle, each, edge: (x, z) => flat.boundaryDistance(x, z),
    ringAt: (i, count, d, turn = 0) => { const n = nodes[i], out: Spot[] = []; for (let q = 0; q < count; q++) { const a = turn + ((q + 0.5) / count) * TAU, x = n.x + Math.sin(a) * (n.r + d), z = n.z + Math.cos(a) * (n.r + d); if (lane.boundaryDistance(x, z) > 1 && Math.abs(flat.boundaryDistance(x, z) - d) < 0.4 && free(x, z, 0.3)) out.push({ x, z, a }); } return out; },
    outside: (count, near, far) => { const out: { x: number; z: number; d: number }[] = []; for (let q = 0; q < count * 70 && out.length < count; q++) { const x = lerp(X0 - far, X1 + far, rng()), z = lerp(start.z - start.r - far, end.z + end.r + far, rng()), d = flat.boundaryDistance(x, z); if (d >= near && d <= far && free(x, z)) out.push({ x, z, d }); } return out; },
    fence: (d, step) => {
      const out: Spot[] = [], cells = new Map<string, Spot[]>(), put = (x: number, z: number, a: number): void => { if (Math.abs(flat.boundaryDistance(x, z) - d) > 0.12) return; const i = Math.floor(x / step), j = Math.floor(z / step); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) if (cells.get(`${i + u},${j + v}`)?.some((p) => Math.hypot(p.x - x, p.z - z) < step * 0.8)) return; const s = { x, z, a }, k = `${i},${j}`; cells.set(k, [...(cells.get(k) ?? []), s]); out.push(s); };
      for (const n of every) { const c = Math.ceil(((n.r + d) * TAU) / step); for (let q = 0; q < c; q++) { const a = (q / c) * TAU; put(n.x + Math.sin(a) * (n.r + d), n.z + Math.cos(a) * (n.r + d), a); } }
      for (const { a, b, l, span } of segs) { if (span) continue; const k = Math.asin(Math.max(-1, Math.min(1, (a.r - b.r) / l))), yaw = Math.atan2(b.x - a.x, b.z - a.z); for (let q = 0; q <= l / step; q++) { const t = (q * step) / l, r = lerp(a.r, b.r, t) + d; for (const s of [-1, 1]) { const w = yaw + s * (Math.PI / 2 - k); put(lerp(a.x, b.x, t) + Math.sin(w) * r, lerp(a.z, b.z, t) + Math.cos(w) * r, w); } } }
      return out;
    },
    light: (x, y, z, color, power = 14) => { lights.push({ pos: new THREE.Vector3(x, y, z), color, intensity: power }); }, block: (x, z, r, tall = false) => { col.addCircle(x, z, r, tall); },
    put: (p, list, o) => sc.put(p, list, o), after: (f) => later.push(f),
    scatter: (p, count, near, far, size, o = {}) => { const list = kit.outside(count, near, far).filter((q) => (o.y === undefined ? true : ground(q.x, q.z) < o.y - 0.3)).flatMap((q) => { const s = lerp(size[0], size[1], rng()), n = nodes.reduce((b, m) => (Math.hypot(m.x - q.x, m.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? m : b)); const at = settle(q.x, q.z, (a, b) => girth(p, a / s, b / s) * s), tail = { rot: o.out ? 0 : rng() * TAU, scale: s, tiltX: lean(rng, o.tilt ?? 0.04), tiltZ: lean(rng, o.tilt ?? 0.04) }; if (!at) return []; keep(at.x, at.z, 2.4 * s); return [{ ...tail, x: at.x, y: o.y ?? (o.sink ?? 0.15) * -s, z: at.z, ...(o.out ? { rot: Math.atan2(n.x - at.x, n.z - at.z) } : {}) }]; }); later.push((soil) => sc.put(p, o.y === undefined ? list.map((q) => ({ ...q, y: q.y + soil(q.x, q.z) })) : list)); },
    vista: (i, p, scale, radius, lift) => {
      const s = sides[i]; if (!s) return; const n = s.nodes[s.nodes.length - 1], { ux, uz } = tipOf(i), fore = (FRONT[p] ?? radius) * scale, o = n.r + fore - Math.min(3.4, n.r * 0.45), x = n.x + ux * o, z = n.z + uz * o, rot = Math.atan2(-ux, -uz);
      // Bậc cửa chỉ lấn vào bãi một quãng, phần thân đứng trên nền đắp thêm phía sau
      pad(x, z, radius + 0.6, n.y, { x: x - ux * fore, z: z - uz * fore, r: 3, y: n.y }); flanks(p, x, z, rot, scale, n.y); keep(x, z, radius + 1); wall(p, x, z, rot, scale); reach[i] = o + radius + 0.6;
      later.push(() => { sc.put(p, [{ x, y: n.y + (p === 'pavilion' ? 0 : lift - 0.2), z, rot, scale }]); }); kit.light(x - ux * (fore + 0.4), n.y + 2.6, z - uz * (fore + 0.4), th.lamp, 16);
    },
    gatehouse: (i, p, scale) => { const n = nodes[i], rot = dir(i).yaw + Math.PI; sc.put(p, [{ x: n.x, y: n.y - 0.05, z: n.z, rot, scale }]); wall(p, n.x, n.z, rot, scale); keep(n.x, n.z, 8 * scale);
      // Trụ ngoài đứng quá mép lối đi: khu có vực hai bên thì đắp mỏm đất dưới chân, không thì trụ treo giữa trời
      if (th.rim !== 'wall' && th.rim !== 'open') for (const q of parts(p, n.x, n.z, rot, scale)) { const r = Math.max(q.hx, q.hz) + 0.3; pad(q.x, q.z, r, n.y, { x: n.x, z: n.z, r, y: n.y }); } },
    beside: (i, p, radius, which, scale = 1) => { const n = nodes[i], u = dir(i); for (const s of which) lodge(p, n, -u.z * s, u.x * s, radius * scale, scale, 13); },
    annex: (p, x, z, radius, scale) => { const l = Math.hypot(x - end.x, z - end.z); lodge(p, end, (x - end.x) / l, (z - end.z) / l, radius, scale, 14); },
    behind: (p, gap, scale, lift) => { const z = end.z + end.r + gap, w = 17 * scale; flanks(p, end.x, z, Math.PI, scale, lift); pad(end.x, z, (th.rim === 'wall' ? 12.6 : 15) * scale, lift);
      // Khu có vách: chừa sân phẳng trước thềm, không thì vách mọc lên che điện và vùi ngai
      if (th.rim === 'wall') { const y = end.y, f = end.z + end.r + 1; pad(end.x + 10, f, 5, y, { x: end.x - 10, z: f, r: 5, y }); }
      keep(end.x, z, w + 1); later.push(() => { sc.put(p, [{ x: end.x, y: lift - 0.1, z, rot: Math.PI, scale }]); }); kit.light(end.x, lift + 5, z - 12 * scale, th.lamp, 40); },
    wallRow: (i, n, sink = 0) => { const c = nodes[i], u = dir(i), list: Placement[] = []; for (const s of [-1, 1]) for (let q = 0; q < n; q++) { const o = s * (8.6 + q * 5.9), x = c.x + u.z * o, z = c.z - u.x * o; if (flat.boundaryDistance(x, z) < 1.6) break; list.push({ x, y: c.y - sink - (q > 2 ? (q - 2) * 0.35 : 0), z, rot: u.yaw + Math.PI }); keep(x, z, 3.4); } sc.put('rampart', list); },
    isles: (count, near, far, size, tops) => {
      const g = new THREE.Group(), own = new Scenery(g, th.paint), rock: Placement[] = [], put = new Map<PieceId, Placement[]>(), falls: THREE.Mesh[] = [], leaf = cascade(false), low = (x: number, z: number): number => nodes.reduce((b, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(b.x - x, b.z - z) ? n : b)).y;
      kit.outside(count, near, far).forEach((q, i) => {
        const r = lerp(size[0], size[1], rng()) * (0.7 + (q.d / far) * 0.6), y = low(q.x, q.z) - 4 + rng() * 26, top = tops[i % tops.length], face = Math.atan2(-q.x, -q.z); rock.push({ x: q.x, y, z: q.z, rot: rng() * TAU, scale: r });
        const add = (p: PieceId, s: Placement): void => { const l = put.get(p); if (l) l.push(s); else put.set(p, [s]); };
        if (top && r > 4.4) add(top, { x: q.x, y: y + 0.04 * r - (top === 'pagoda' ? 0.4 : 0), z: q.z, rot: face, scale: top === 'pagoda' ? r * 0.085 : top === 'pavilion' ? r * 0.13 : r * 0.12, ...(top.startsWith('tree') ? { color: new THREE.Color(th.plants[0]?.colors[i % 3] ?? 0xffffff) } : {}) });
        for (let b = 0; b < 7; b++) { const a = rng() * TAU, e = r * (0.6 + rng() * 0.4); add('bush', { x: q.x + Math.sin(a) * e, y, z: q.z + Math.cos(a) * e, rot: a, scale: r * (0.16 + rng() * 0.14), color: new THREE.Color(th.shrubs[b % th.shrubs.length]) }); }
        if (i % 2 === 0 && th.rim === 'cliff' && !TOUCH) { const m = new THREE.Mesh(fallSheet(r * 0.4, r * 3.4, r * 0.3), leaf); m.position.set(q.x + Math.sin(face) * r * 0.9, y, q.z + Math.cos(face) * r * 0.9); m.rotation.y = face; falls.push(m); }
      });
      own.put('isle', rock, { cast: false }); for (const [p, l] of put) own.put(p, l, { cast: false, far: true, bloom: th.plants[0]?.bloom }); if (falls.length) g.add(...falls); group.add(g);
      let t = 0; each.push((dt) => { t += dt; g.position.y = Math.sin(t * 0.35) * 0.7; });
    },
    islet: (p, count, near, far, scale) => { const list: Placement[] = []; for (const q of kit.outside(count, near, far)) { pad(q.x, q.z, 5.5 * scale, 0.1); keep(q.x, q.z, 6 * scale); list.push({ x: q.x, y: 0.1, z: q.z, rot: Math.atan2(-q.x, -q.z), scale }); } later.push(() => sc.put(p, list, { far: true, cast: false })); },
    waterfall: (i, tall, wide) => { const s = sides[i]; if (!s) return; const n = s.nodes[s.nodes.length - 1], a = Math.sign(n.x) * Math.PI / 2, sheer = th.rim === 'cliff', x = n.x + Math.sign(n.x) * (sheer ? Math.max(n.r, reach[i] ?? 0) + 0.5 : Math.max(n.r + 8.5, (reach[i] ?? 0) + 3)), oz = sheer ? tipOf(i).uz * (reach[i] ?? 0) : 5; later.push(() => { const y = sheer ? n.y : ground(x, n.z) + tall, m = new THREE.Mesh(fallSheet(wide, tall + 1, sheer ? 4 : 2.6), cascade(false)); m.position.set(x, y, n.z + oz); m.rotation.y = sheer ? a : -a; m.renderOrder = 4; group.add(m); if (!sheer) for (const [o, h] of [[0, 1], [6, 0.8], [-6, 0.86]]) sc.put('rock_b', [{ x: x + Math.sign(n.x) * 4, y: y - tall * 0.6, z: n.z + 5 + o, rot: o, scale: 6.4, sy: (tall / 13) * h }]); }); },
    oasis: (i) => { const s = sides[i]; if (!s) return; const n = s.nodes[s.nodes.length - 1]; later.push(() => { const m = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40).rotateX(-Math.PI / 2), waterMaterial(0x0f5a5c, 0xffd8a0)); m.position.set(n.x + 1.5, n.y + 0.08, n.z); group.add(m); col.addCircle(n.x + 1.5, n.z, 4.7); sc.put('tree_b', [0, 1, 2, 3, 4].map((q) => { const x = n.x + 1.5 + Math.sin(q * 1.3) * 6.95, z = n.z + Math.cos(q * 1.3) * 6.95; col.addCircle(x, z, 1.15); return { x, y: n.y - 0.1, z, rot: q, scale: 0.75, color: new THREE.Color(0x7ca044) }; })); }); },
  };
  // Nhà đặc thì camera không được lọt vào trong. Cổng, cột và cây tự mờ nên không tính
  const place = sc.put.bind(sc); sc.put = (p, list, o) => { const w = BULK[p]; if (w) for (const q of list) { const s = q.scale ?? 1; col.walls.push({ x: q.x, z: q.z, r: w[0] * s, top: q.y + w[1] * s }); } place(p, list, o); };
  th.deco(kit);
  // Cột, tượng, cây khô không kéo camera lại gần nên phải tự mờ khi che người chơi. Chạy sau cùng, khi cả những thứ chờ có đất mới dựng đã vào khu
  later.push(() => fadeTall(group));

  // Đất dựng sau khi biết mọi nền công trình
  const mask = th.rim === 'open' && !['sa', 'tuyet'].includes(id) ? (x: number, z: number): number => smoothstep(0.6, -2.4, flat.boundaryDistance(x, z)) : (x: number, z: number): number => 0.8 + fbm2(x * 0.3, z * 0.3, 3) * 0.24;
  const soil = terrain(x0, x1, za, zb, TOUCH ? 1.25 : 0.95, outer, mask, th.ground()), foothold = new Footing(soil, X0 - 1, X1 + 1, Math.min(...every.map((n) => n.z - n.r)) - 1, Math.max(...every.map((n) => n.z + n.r)) + 1); group.add(soil);
  if (th.rim === 'open' || th.rim === 'wall') { const g = new THREE.Mesh(new THREE.CircleGeometry(460, 48).rotateX(-Math.PI / 2), pbr({ color: th.rock, roughness: 1 }, { surface: 'rock', moss: th.moss, cap: th.paint.cap })); g.position.set((X0 + X1) / 2, skirt, (start.z + end.z) / 2); group.add(g); }
  const turf = (x: number, z: number): number => foothold.soil(x, z); soiled = foothold; for (const f of later) f(turf);

  // Sàn lát từng bãi, võ đài khắc vòng
  const pave = MAT.paving(th.moss * 0.35, 1.9, th.floor), soft = id === 'truc' || id === 'trai' || id === 'sa' || id === 'cot';
  for (const n of every) if (!n.span && (n === end || (n.fight && !soft))) { const r = n.r - 0.35, m = new THREE.Mesh(combine([new THREE.CircleGeometry(r, 72).rotateX(-Math.PI / 2), new THREE.CylinderGeometry(r, r, 0.5, 72, 1, true).translate(0, -0.25, 0)]), pave); m.position.set(n.x, n.y + 0.035, n.z); m.receiveShadow = true; m.userData.walk = 'sàn'; group.add(m); foothold.disc(n.x, n.z, r, n.y + 0.035); }
  const lines = new THREE.Mesh(combine([[3.2, 3.36], [8.6, 8.78], [end.r - 1.8, end.r - 1.5]].map(([a, b]): THREE.BufferGeometry => new THREE.RingGeometry(a, b, 80).rotateX(-Math.PI / 2)).concat(Array.from({ length: 24 }, (_, q) => { const i = q >> 1; return new THREE.PlaneGeometry(1.5, 0.22).rotateX(-Math.PI / 2).translate(0, 0, 5 + (q % 2) * 0.7).rotateY((i / 12) * TAU); }))), pbr({ color: 0x14100c, emissive: th.lamp, emissiveIntensity: 0.5, roughness: 0.6 })); lines.position.set(end.x, 0.05, end.z); lines.receiveShadow = true; lines.userData.walk = 'sàn'; group.add(lines);

  /** Chỗ này có thang của đoạn khác đi thấp hơn y: sàn và phiến lát không được chìa ra trên đó. */
  const juts = (s: Seg, x: number, z: number, y: number): boolean => segs.some((q) => { if (q === s || !steep(q)) return false; const { t, d } = along(q, x, z); return d < 0.1 && rise(q, t) < y - 0.07; });
  // Lối lát đá nối các bãi
  if (!soft) {
    const pos: number[] = [], idx: number[] = [], v0 = (c: number): number => Math.max(-1, Math.min(1, (c - 3) / 2));
    for (const s of segs) {
      if (s.span) continue; const ux = (s.b.x - s.a.x) / s.l, uz = (s.b.z - s.a.z) / s.l, head = s.a.fight ? s.a.r - 1 : 0, tail = s.l - (s.b.fight ? s.b.r - 1 : 0);
      // Quãng có bậc thang thì thôi lát; hai mép gập xuống để không hở khi đất bị dìm
      for (const [from, to] of steep(s) ? [[head, s.f0 + 0.2], [s.l - s.f1 - 0.2, tail]] : [[head, tail]]) {
        if (to - from < 0.3) continue; const n = Math.max(1, Math.ceil((to - from) / 0.9)), base = pos.length / 3;
        for (let i = 0; i <= n; i++) { const o = lerp(from, to, i / n), w = Math.min(2.5, lerp(s.a.r, s.b.r, o / s.l) * 0.6); for (let c = 0; c < 7; c++) { const v = v0(c) * w, x = s.a.x + ux * o + uz * v, z = s.a.z + uz * o - ux * v; pos.push(x, ground(x, z) + (c % 6 ? 0.05 : -0.35), z); if (i < n && c < 6 && ![[0, 0], [1, 0], [0, 1], [1, 1]].some(([p, e]) => { const O = lerp(from, to, (i + p) / n), V = (v0(c + e) * Math.min(2.5, lerp(s.a.r, s.b.r, O / s.l) * 0.6)); return juts(s, s.a.x + ux * O + uz * V, s.a.z + uz * O - ux * V, s.f0 > O ? s.a.y : O > s.l - s.f1 ? s.b.y : -1e9); })) { const q = base + i * 7 + c; idx.push(q, q + 7, q + 1, q + 1, q + 7, q + 8); } } }
      }
    }
    const v = (i: number): [number, number, number] => [pos[idx[i] * 3], pos[idx[i] * 3 + 1], pos[idx[i] * 3 + 2]]; for (let i = 0; i < idx.length; i += 3) foothold.tri(v(i), v(i + 1), v(i + 2));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(2) < 0) { g.setIndex(idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)])); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, pave); m.receiveShadow = true; m.userData.walk = 'lối'; group.add(m);
  }

  // Bậc thang ở quãng dốc, cầu ở quãng hụt
  const steps: THREE.BufferGeometry[] = [], planks: THREE.BufferGeometry[] = [], deck: Placement[] = [];
  for (const s of segs) {
    const yaw = Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z), ux = Math.sin(yaw), uz = Math.cos(yaw);
    if (s.span) {
      // Cầu ván võng xuống, nhưng phải còn cách mặt nước hay dung nham nửa mét
      const l = s.l - DECK * 2, y0 = s.a.y + 0.05, sag = Math.min(0.9, y0 - level - 0.5), spot = (o: number, v: number): [number, number, number] => [s.a.x + ux * (DECK + o) + uz * v, y0 + camber(l, o / l, stone, sag), s.a.z + uz * (DECK + o) - ux * v];
      const wide = Math.max(s.a.r, s.b.r), e = stone ? 0 : 0.25;
      // Ô nội suy rộng 25 cm nên mặt cầu khai rộng hơn chỗ đứng được một ô. Mẫu cầu đá chia 28 khúc
      foothold.ribbon((o, v) => { const c = spot(Math.min(l, Math.max(0, o)), v); return [c[0] + ux * (o < 0 ? o : o > l ? o - l : 0), c[1], c[2] + uz * (o < 0 ? o : o > l ? o - l : 0)]; }, -e, l + e, wide + 0.35, 28, 0.08);
      // Mẫu cầu dài 16 m, lan can cách tim 1,98 m: nới riêng bề ngang cho vừa lối đi
      if (stone && hasKit()) { deck.push({ x: (s.a.x + s.b.x) / 2, y: y0, z: (s.a.z + s.b.z) / 2, rot: yaw, scale: l / 16, sx: ((wide + 0.12) / 1.98) / (l / 16), sy: 0.8 }); continue; }
      const at = (u: number, o: number, y: number): THREE.Vector3 => { const [x, h, z] = spot(u * l, o); return new THREE.Vector3(x, h + y, z); }, n = Math.round(l / 0.36);
      for (let i = 0; i <= n; i++) { const p = at(i / n, 0, -0.03); planks.push(new THREE.BoxGeometry(wide * 2 + 0.2 + ((i * 7) % 3) * 0.12, 0.06, 0.31).rotateY(yaw + ((i * 5) % 4 - 1.5) * 0.006).translate(p.x, p.y, p.z)); }
      for (const o of [-wide - 0.06, wide + 0.06]) { for (const [y, r] of [[-0.08, 0.05], [0.55, 0.03], [1.05, 0.045]]) planks.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, i) => at(i / 10, o, y))), 20, r, 5).toNonIndexed()); for (let i = 0; i <= 8; i++) { const p = at(i / 8, o, 0.5), e = i === 0 || i === 8; planks.push(new THREE.CylinderGeometry(e ? 0.13 : 0.03, e ? 0.15 : 0.03, e ? 2 : 1.1, 6).translate(p.x, p.y + (e ? 0.2 : 0), p.z)); } }
      continue;
    }
    if (!steep(s)) continue;
    // Bậc thấp nên người đi lướt theo mặt dốc mà chân vẫn chạm bậc, lệch không quá nửa bậc
    const dy = s.b.y - s.a.y, long = run(s), n = Math.max(3, Math.ceil(Math.abs(dy) / 0.11)), w = Math.min(s.a.fight ? 99 : s.a.r, s.b.fight ? 99 : s.b.r) * 2 + 0.1;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, o = s.f0 + long * t; steps.push(new THREE.BoxGeometry(w, 1, long / n + 0.03).rotateY(yaw).translate(s.a.x + ux * o, s.a.y + dy * t - 0.5, s.a.z + uz * o)); }
    // Hai đầu thang có phiến chiếu nghỉ, che chỗ đất bị dìm theo bậc đầu và bậc cuối
    const at = (o: number, v: number, y: number): [number, number, number] => [s.a.x + ux * o + uz * v, y, s.a.z + uz * o - ux * v];
    foothold.ribbon((o, v) => at(o, v, lerp(s.a.y, s.b.y, (o - s.f0) / long) + 0.015), s.f0, s.f0 + long, w / 2, Math.ceil(long), 0.1);
    for (const [o0, k, y] of [[s.f0, -1, s.a.y], [s.f0 + long, 1, s.b.y]]) {
      // Thang bên cạnh đổ dốc ngay sát thì vát phiến lại, không cho góc phiến chìa ra trên mấy bậc của nó
      const [el, er] = [-1, 1].map((v) => { for (let e = 0; e < 1.1; e += 0.1) { const [x, , z] = at(o0 + k * e, (v * w) / 2, 0); if (juts(s, x, z, y)) return e; } return 1.1; });
      if (el + er < 0.1) continue;
      foothold.ribbon((o, v) => at(o0 + k * o * lerp(el, er, v / w + 0.5), v, y + 0.015), 0, 1, w / 2, 2, 0.1);
      const g = new THREE.BoxGeometry(w, 1, 1), P = g.attributes.position; for (let q = 0; q < P.count; q++) P.setZ(q, P.getZ(q) * k > 0 ? k * (P.getX(q) < 0 ? el : er) : 0); g.computeVertexNormals();
      steps.push(g.rotateY(yaw).translate(...at(o0, 0, y - 0.485)));
    }
  }
  if (steps.length) { const m = solid(combine(steps), pbr({ color: th.floor, roughness: 0.8 }, { surface: 'rock', moss: th.moss * 0.2 })); m.userData.walk = 'bậc'; group.add(m); }
  sc.put('bridge', deck);
  if (planks.length) { const m = solid(combine(planks.map((g) => (g.index ? g.toNonIndexed() : g))), pbr({ color: 0x6a4c34, roughness: 0.85 }, { surface: 'plain' })); m.userData.walk = 'cầu'; group.add(m); }
  foot = foothold.settle();
  if (th.rail) {
    // Lan can đứng ngoài tầm vai người đi; đoạn nào thò đầu vào lối bên cạnh thì cắt ngắn. Hai bên đầu cầu nối thêm một đoạn cho kín
    const heads = spans.flatMap((s) => [s.a, s.b].flatMap((n, e) => [-1, 1].map((v): Spot => { const w = Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z) + (e ? Math.PI : 0), a = w + (v * Math.PI) / 2; return { x: n.x + Math.sin(w) * 0.82 + Math.sin(a) * 2.32, z: n.z + Math.cos(w) * 0.82 + Math.cos(a) * 2.32, a }; })));
    const cut = (p: Spot): number => { const c = Math.cos(p.a), s = Math.sin(p.a); for (const h of [0.88, 0.6, 0.4]) if (Math.min(...[h, h / 2, -h / 2, -h].map((o) => flat.boundaryDistance(p.x + c * o, p.z - s * o))) > -0.02) return h; return 0; };
    sc.put('railseg', [...heads, ...kit.fence(0.12, 1.5).filter((p) => !spans.some((s) => along(s, p.x, p.z).d < 0.1))].filter((p) => free(p.x, p.z, -1)).flatMap((p) => { const h = cut(p), c = Math.cos(p.a) * 0.75, s = Math.sin(p.a) * 0.75, a = land(p.x + c, p.z - s).y, b = land(p.x - c, p.z + s).y; return h ? [{ x: p.x, y: (a + b) / 2 - 0.02, z: p.z, rot: p.a, tiltZ: Math.atan2(a - b, 1.5), sx: h / 0.88 }] : []; }), { cast: !TOUCH });
  }

  // Đá, cây, bụi và cỏ men theo mép
  // Camera đứng sau lưng người chơi lúc vào màn: chừa chỗ đó, không thì tán lá che kín màn hình
  { const u = dir(0); for (const d of [5, 10]) keep(nodes[0].x - u.x * d, nodes[0].z - u.z * d, 7.5); }
  const tint = (l: readonly number[], i: number): THREE.Color => new THREE.Color(l[i % l.length]).multiplyScalar(0.86 + rng() * 0.3), thin = TOUCH ? 0.55 : 1;
  for (const kind of ['rock_a', 'rock_b'] as const) { const l: Placement[] = kit.outside(Math.round((wet ? 34 : 60) * thin), 0.7, th.rim === 'cliff' ? 4 : 14).map((p) => { const s = Math.min((p.d + 0.1) / Math.max(1.4, girth(kind, 0, 2)), 0.5 + rng() * (0.6 + Math.min(2.6, p.d * 0.42))); return { x: p.x, y: turf(p.x, p.z) - s * 0.15, z: p.z, rot: rng() * TAU, scale: s }; }); if (hasKit()) sc.put(kind, l); else group.add(instanced(rockGeometry(3), pbr({ color: th.rock, roughness: 1 }, { surface: 'cliff', moss: th.moss }), l)); }
  for (const f of th.plants) { const spots = kit.outside(Math.round(f.count * thin), f.near, f.far); f.kinds.forEach((p, q) => sc.put(p, spots.filter((_, i) => i % f.kinds.length === q).filter((s) => !wet || ground(s.x, s.z) > -0.45).flatMap((s, i) => { const k = lerp(f.size[0], f.size[1], rng()), tail = { rot: rng() * TAU, scale: k, sy: 0.9 + rng() * 0.25, color: tint(f.colors, i * 7 + q) }, tall = k * tail.sy, at = settle(s.x, s.z, (a, b) => girth(p, a / tall, b / tall) * k); return at ? [{ ...tail, x: at.x, y: turf(at.x, at.z) - 0.12, z: at.z }] : []; }), { bloom: f.bloom })); }
  if (th.shrubs.length) { const l = kit.outside(Math.round(620 * thin), 0.25, th.rim === 'cliff' ? 5 : 11).filter((p) => !wet || ground(p.x, p.z) > -0.4); sc.put('bush', l.filter((_, i) => i % 3 > 0).map((p, i) => ({ x: p.x, y: turf(p.x, p.z) - 0.08, z: p.z, rot: rng() * TAU, scale: 0.8 + rng() * 1.5, color: tint(th.shrubs, i) })), { cast: false }); sc.put('fern', l.filter((_, i) => i % 3 === 0).map((p, i) => ({ x: p.x, y: turf(p.x, p.z) - 0.05, z: p.z, rot: rng() * TAU, scale: 0.9 + rng() * 0.9, color: tint(th.shrubs, i + 1) })), { cast: false }); }
  if (th.grass !== null) {
    const g: Placement[] = [], want = TOUCH ? 1800 : 5200, base = new THREE.Color(th.grass); for (let q = 0; q < want * 12 && g.length < want; q++) { const n = every[Math.floor(rng() * every.length)], a = rng() * TAU, r = n.r + (rng() ** 1.6 - 0.16) * 9, x = n.x + Math.sin(a) * r, z = n.z + Math.cos(a) * r, d = flat.boundaryDistance(x, z); if (d < (soft ? -1.6 : -0.15) || d > 7 || !free(x, z, -0.6)) continue; const y = turf(x, z); if (wet && y < -0.4) continue; g.push({ x, y: y - 0.03, z, rot: rng() * TAU, scale: 0.8 + rng() * 1.1, color: base.clone().multiplyScalar(0.75 + rng() * 0.5) }); }
    const cells = new Map<string, Placement[]>(); for (const p of g) { const k = `${Math.round(p.x / 45)},${Math.round(p.z / 45)}`; cells.set(k, [...(cells.get(k) ?? []), p]); }
    const tuft = grassTuft(4), mat = pbr({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }, { wind: 'grass', translucent: 0.6 }); for (const [, l] of cells) group.add(instanced(tuft, mat, l, { cast: false }));
  }

  // Núi trụ quanh khu, cây bám trên bậc đá, đình trên đỉnh
  const mid = (start.z + end.z) / 2, cx = (X0 + X1) / 2;
  if (th.peaks && hasKit()) {
    const { near, far, tall, sink, tint: hue, crown } = th.peaks, rocky = new Scenery(group, { ...th.paint, cliff: hue }), kinds = ['peak_a', 'peak_b', 'peak_c'] as const, lists = new Map<PieceId, Placement[]>(), y = bottom - sink, spots: { x: number; z: number; s: number }[] = [];
    for (let q = 0; q < 900 && spots.length < near; q++) { const a = rng() * TAU, x = cx + Math.sin(a) * ((X1 - X0) / 2 + 42 + rng() * 46), z = mid + Math.cos(a) * ((end.z - start.z) / 2 + 50 + rng() * 46), s = lerp(tall[0], tall[1], rng()); if (flat.boundaryDistance(x, z) > s * 0.3 + 14 && free(x, z, s * 0.3) && spots.every((p) => Math.hypot(p.x - x, p.z - z) > (p.s + s) * 0.27)) spots.push({ x, z, s }); }
    const green: Placement[] = [], tops: Placement[] = [];
    spots.forEach(({ x, z, s }, i) => { const kind = kinds[i % 3], rot = rng() * TAU, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s)); lists.set(kind, [...(lists.get(kind) ?? []), { x, y, z, rot, scale: s }]); if (crown && i % 2 === 0) { const t = summit(kind).applyMatrix4(m); tops.push({ x: t.x, y: t.y - 1.4, z: t.z, rot: Math.atan2(cx - x, mid - z), scale: 1.2 }); } for (const p of ledges(kind, TOUCH ? 14 : 44, rng)) { p.applyMatrix4(m); green.push({ x: p.x, y: p.y - 0.4, z: p.z, rot: rng() * TAU, scale: 3 + rng() * 3.4, sy: 0.75, color: tint(th.shrubs.length ? th.shrubs : [0x4c5a3c], i) }); } });
    for (const [k, l] of lists) for (const p of l) rocky.put(k, [p], { cast: false, far: TOUCH }); sc.put('bush', green, { cast: false }); sc.put('pavilion', tops, { cast: false, far: true });
    rocky.put('peak_far', Array.from({ length: far }, (_, i): Placement => { const a = (i / far) * TAU + rng() * 0.2, r = 210 + rng() * 190; return { x: cx + Math.sin(a) * r, y, z: mid + Math.cos(a) * r, rot: rng() * TAU, scale: tall[1] * (0.8 + rng() * 0.9) }; }), { cast: false });
  } else if (th.peaks) group.add(distantPeaks(24, 150, 340, bottom - 20, 5));

  if (th.rim === 'water' || th.streams) { const w = new THREE.Mesh(new THREE.CircleGeometry(520, 64).rotateX(-Math.PI / 2), id === 'hoang' ? waterMaterial(0x0c3c34, 0x5ce0b0) : id === 'song' ? waterMaterial(0x0c3038, 0x8cc8d0) : waterMaterial(0x1c5a50, 0xbfe0d0)); w.position.set(cx, level, mid); w.renderOrder = 1; group.add(w); }
  if (th.rim === 'lava') { const w = new THREE.Mesh(new THREE.CircleGeometry(520, 64).rotateX(-Math.PI / 2), lavaMaterial()); w.position.set(cx, level, mid); group.add(w); }
  const SEA: Partial<Record<SiteId, [number, number]>> = { tien: [0xffe6c0, 0xc49c78], loi: [0x9c96cc, 0x34304c], tu: [0xffd8b4, 0xb07c6c], hoa: [0xffffff, 0xa8c0dc] }, sea = th.rim === 'cliff' ? new CloudSea(bottom - 15, ...(SEA[id] ?? [0xffffff, 0xa9c4da])) : null; if (sea) group.add(sea.mesh);
  if (id === 'truc') { const rays: { x: number; y: number; z: number }[] = []; for (const n of every) for (let i = 0; i < 3; i++) { const x = n.x + (rng() - 0.5) * n.r * 2.4, z = n.z + (rng() - 0.5) * n.r * 2.4; rays.push({ x, y: ground(x, z) - 0.5, z }); } group.add(godRays(rays, new THREE.Vector3(0.55, 0.72, 0.42), 0xffe8b0, 0.26)); }
  const fall = new Falling(...th.fall), mist = new MistCards(kit.outside(TOUCH ? 16 : 34, th.rim === 'cliff' ? 6 : 3, th.rim === 'cliff' ? 24 : 14).map((p) => ({ x: p.x, y: th.rim === 'cliff' ? land(p.x, p.z).y - 5 : Math.max(-0.4, ground(p.x, p.z)) + 1.6, z: p.z, w: 24, h: 8 })), ...th.mist);
  group.add(fall.mesh, mist.group);
  const mistCalm = new THREE.Color(th.mist[0]), mistBlood = new THREE.Color(0x4a0d12), petal = new THREE.Color(3.2, 0.28, 0.16), white = new THREE.Color(1, 1, 1);

  col.relief = reliefOf(group);
  return {
    id: 'wild', name: th.name, subtitle: th.subtitle, group, collision: col, spawn: { x: start.x, z: start.z, yaw: Math.atan2(next.x - start.x, next.z - start.z) }, shrine: null, portal: null, portalTo: null, encounters: [],
    lighting: { sunColor: 0xffe8cc, sunIntensity: 2.6, sunDir: [0.5, 0.55, -0.62], sky: 0xa0a8b8, ground: 0x4a4640, hemi: 0.8, env: 0.5, exposure: 1.06, bloom: 0.5, fogColor: 0x90949c, fogDensity: 0.01, fogShape: [-14, 0.3, 0.2, 0.6], sunGlow: 0xe0d0b0, wind: 1.2, ...look?.light },
    sky: { top: 0x24304c, mid: 0x6a7c98, horizon: 0xc0c4c8, sunColor: 0xfff0dc, sunSize: 0.001, stars: 0, clouds: 0.7, cloudLit: 0xd8dce4, cloudDark: 0x4a5264, ...look?.sky },
    lights, thunder: false,
    update: (dt, player, camera, blood) => { fall.update(player); fall.tint.value.copy(white).lerp(petal, blood); mist.update(camera); mist.color.value.copy(mistCalm).lerp(mistBlood, blood); if (sea) sea.blood.value = blood; for (const f of each) f(dt); },
  };
}

/** Ba màn đầu: thêm bồ đoàn ở lối vào, cổng sang màn sau và các trận của cốt truyện. */
function story(id: 'bamboo' | 'temple' | 'huashan', to: 'temple' | 'huashan' | null): Area {
  const look = MAIN[id], a = buildWild(look), { start, end } = { start: SITES[look.site].main[0], end: SITES[look.site].main.at(-1) as Node }, side = id === 'huashan' ? 1 : -1, x = start.x + side * 3.4, z = start.z - 1.6;
  const shrine = new Shrine(x, z, start.y); a.collision.addCircle(x, z, 0.85); a.group.add(shrine.group);
  const portal = to ? new Portal(end.x, end.z + end.r - 3, 0, Math.PI) : null; if (portal) { a.group.add(portal.group); for (const s of [-1, 1]) a.collision.addCircle(portal.x + s * 1.6, portal.z, 0.5); }
  const { update } = a, area: Area = { ...a, id, shrine, portal, portalTo: to, encounters: mainFights(id) };
  // Sấm chỉ nổi lên khi huyết nguyệt
  area.update = (dt, p, c, blood) => { update(dt, p, c, blood); portal?.update(dt); area.thunder = blood > 0.5; };
  if (portal) fadeTall(portal.group);
  return area;
}
export const buildBambooForest = (): Area => story('bamboo', 'temple');
export const buildAncientTemple = (): Area => story('temple', 'huashan');
export const buildHuaShan = (): Area => story('huashan', null);
/** Tiên Thành: quảng trường trên đỉnh mây, cây đào cổ thụ ở giữa. */
export function buildTown(): Area {
  const a = buildWild(MAIN.town), shrine = new Shrine(-4.6, -53, -7);
  a.collision.addCircle(shrine.x, shrine.z, 0.85); a.group.add(shrine.group);
  return { ...a, id: 'town', shrine, spawn: { x: 0, z: 3.5, yaw: 0 } };
}
