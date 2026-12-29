import * as THREE from 'three';
import { clamp01, fbm2, makeRng, TAU } from '../../core/math';
import { CROPS, FARM, PETS, ripeAt, type CropId, type PetId, type Plot, type RoomId } from '../../core/items';
import { fadeTall, pbr } from '../../engine/materials';
import { makeBird, makeFox, type Beast } from '../../fx/Beasts';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import { Footing } from '../footing';
import { girth, hasKit, ledges, Scenery } from '../kit';
import { combine, curvedRoof, distantPeaks, Falling, grassTuft, instanced, Lanterns, leafSpray, MAT, MistCards, rockGeometry, Shrine, solid, stoneLantern, terrain, waterMaterial, type Placement } from '../props';
import { reliefOf } from '../relief';

/** Chỗ đặt từng thứ trong động phủ, dùng chung cho cảnh và cho lời nhắc khi lại gần. */
export const BEDS: { x: number; z: number }[] = [-6.2, -3, 0.2, 3.4].flatMap((z) => [{ x: -6.2, z }, { x: -9.4, z }]);
export const VEIN_AT = { x: 8.6, z: -7.4 }, SPRING_AT = { x: 9.4, z: 2.6, r: 3.6 }, HUT_AT = { x: 0, z: 9.4 };
export interface HomeLook { rooms: Record<RoomId, number>; plots: (Plot | null)[]; pet: PetId | null }
export interface HomeArea extends Area { show(look: HomeLook, now: number): void; /** Linh thú trông vườn, chỉ hiện khi đi thăm nhà người khác. */ guard(id: PetId | null): void; chase(at: THREE.Vector3): void }

const PER_BED = 9, SOIL = new THREE.Color(0x5a3d26), WET = new THREE.Color(0x35231a), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Động phủ riêng: một thung lũng nhỏ có nhà tranh, linh điền, linh tuyền và linh mạch. */
export function buildHome(): HomeArea {
  const group = new THREE.Group(), rng = makeRng(777);
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z * 0.95), pond = clamp01(1 - (Math.hypot(x - SPRING_AT.x, z - SPRING_AT.z) - 2.6) / 1.3), flat = clamp01((d - 11) / 6), out = Math.max(0, d - 21 - fbm2(x * 0.08 + 3, z * 0.08) * 7);
    return Math.max(-5, flat * (fbm2(x * 0.22, z * 0.22) - 0.5) * 0.7 + clamp01((d - 14) / 8) * 1.1 - out ** 1.2 * 0.42) - pond * 0.75;
  };
  const land = terrain(-52, 52, -52, 52, 1.2, height, (x, z) => (Math.abs(x) < 1.6 && z < 8 && z > -16 ? 0.75 : Math.hypot(x, z) > 24 ? 0.7 : 0.1), pbr({ vertexColors: true, roughness: 1 }, { surface: 'forest' })), foot = new Footing(land, -16, 16.5, -17, 10); group.add(land);
  /** Số luống đã mở. Lối giữa luống dốc dần lên mặt đất trồng nên bước vào không bị nấc. */
  let beds = 0; const bed = (x: number, z: number): number => { let y = -1; for (let i = 0; i < beds; i++) { const d = Math.max(Math.abs(x - BEDS[i].x), Math.abs(z - BEDS[i].z)) - 1.3; if (d < 0.16) y = Math.max(y, 0.2 * (1 - Math.max(0, d) / 0.16)); } return y; };
  const col = new CollisionWorld((x, z) => (x < -4 ? Math.max(foot.at(x, z), bed(x, z)) : foot.at(x, z)), [{ type: 'rect', x0: -14, x1: 14.5, z0: -15.5, z1: 8.4 }]);
  const stone = MAT.stone(0.45), wood = pbr({ color: 0x6a3a1e, roughness: 0.75 }, { surface: 'wood', nearFade: 'cut' }), roof = pbr({ color: 0x3d4a4c, roughness: 0.7, side: THREE.DoubleSide }, { surface: 'roof', moss: 0.35, nearFade: 'cut' }), rock = rockGeometry(31, 3);

  // Đường đá từ cổng vào nhà
  const slabs: Placement[] = [];
  for (let i = 0; i < 15; i++) slabs.push({ x: (rng() - 0.5) * 0.5, y: 0.02, z: -14.4 + i * 1.42, rot: (rng() - 0.5) * 0.35, scale: 0.9 + rng() * 0.25 });
  const slab = instanced(new THREE.CylinderGeometry(0.85, 0.92, 0.12, 7), MAT.paving(0.5, 1.1), slabs); slab.userData.walk = 'lối'; group.add(slab); for (const s of slabs) foot.disc(s.x, s.z, 0.8 * (s.scale as number), s.y + 0.06 * (s.scale as number)); foot.settle();

  const kit = new Scenery(group, { roof: 0x4a8a94, moss: 0.5, stone: 0xf4eee0, cliff: 0xb4aa94, turf: 0x7fa048 }), pick = (l: number[]): THREE.Color => new THREE.Color(l[Math.floor(rng() * l.length)]);
  // Nhà mái ngói nhìn ra vườn
  col.relief = reliefOf(group); col.walls.push({ x: HUT_AT.x, z: HUT_AT.z + 4.4, r: 4.6, top: 6 });
  if (hasKit()) kit.put('house', [{ x: HUT_AT.x, y: -0.12, z: HUT_AT.z + 3.9, rot: Math.PI, scale: 1.16 }]); else {
  const hut = new THREE.Group(), posts: THREE.BufferGeometry[] = [];
  for (const x of [-4.2, -1.5, 1.5, 4.2]) for (const z of [0, 4.6]) posts.push(new THREE.CylinderGeometry(0.17, 0.2, 3.4, 12).translate(x, 2.1, z));
  posts.push(new THREE.BoxGeometry(9.2, 0.24, 0.26).translate(0, 3.7, 0), new THREE.BoxGeometry(9.2, 0.24, 0.26).translate(0, 3.7, 4.6), ...[-1, 1].flatMap((s) => [new THREE.BoxGeometry(2.5, 0.1, 0.1).translate(s * 2.85, 1.25, 0), new THREE.BoxGeometry(2.5, 0.08, 0.08).translate(s * 2.85, 0.85, 0)]));
  hut.add(solid(combine(posts), wood), solid(new THREE.BoxGeometry(10.4, 0.7, 7), stone, 0, 0.1, 2.2), solid(new THREE.BoxGeometry(8.4, 3.2, 0.2), pbr({ color: 0xd9ccb0, roughness: 0.95 }, { surface: 'rock', moss: 0.05 }), 0, 2.05, 4.55));
  hut.add(solid(curvedRoof(5.9, 4.2, 2.3, 3.2, 0.9), roof, 0, 3.7, 2.3), solid(combine([new THREE.BoxGeometry(2, 0.1, 1.1).translate(0, 0.98, 2.6), ...[-0.8, 0.8].map((x) => new THREE.BoxGeometry(0.12, 0.5, 0.8).translate(x, 0.7, 2.6))]), wood));
  hut.position.set(HUT_AT.x, 0, HUT_AT.z);
  group.add(hut);
  }

  // Cổng gỗ, nằm ngay trước máy quay lúc vừa vào nên phải mờ đi được
  group.add(solid(combine([...[-1, 1].map((s) => new THREE.CylinderGeometry(0.2, 0.24, 3.8, 12).translate(s * 1.9, 1.9, 0)), new THREE.BoxGeometry(5.4, 0.26, 0.3).translate(0, 3.7, 0), new THREE.BoxGeometry(4.4, 0.18, 0.22).translate(0, 3.05, 0)]), wood, 0, 0, -16.2), solid(curvedRoof(2.9, 0.9, 0.8, 1.8, 0.4), roof, 0, 3.8, -16.2));
  const lanterns = new Lanterns();
  for (const s of [-1, 1]) { lanterns.add(s * 1.2, 2.95, -16.2, 0.85); lanterns.add(s * 3.4, 3.4, HUT_AT.z - 0.1, 1); }
  group.add(lanterns.group);

  // Linh điền: khung gỗ, đất, hàng rào thấp
  const frame = combine([-1, 1].flatMap((s) => [new THREE.BoxGeometry(2.6, 0.3, 0.12).translate(0, 0.08, s * 1.24), new THREE.BoxGeometry(0.12, 0.3, 2.6).translate(s * 1.24, 0.08, 0)]));
  const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.22, 2.4, 1, 1, 1), pbr({ color: 0xffffff, roughness: 1 }, { surface: 'rock', moss: 0 }), BEDS.length), frames = new THREE.InstancedMesh(frame, wood, BEDS.length);
  BEDS.forEach((b, i) => { M.makeTranslation(b.x, 0.08, b.z); soil.setMatrixAt(i, M); soil.setColorAt(i, SOIL); M.makeTranslation(b.x, 0, b.z); frames.setMatrixAt(i, M); });
  soil.receiveShadow = frames.castShadow = true; soil.userData.walk = frames.userData.walk = 'luống';
  group.add(soil, frames);
  const green = (c: number, wind = true): THREE.Material => pbr({ color: c, roughness: 0.8, side: THREE.DoubleSide }, wind ? { wind: 'grass', translucent: 0.5 } : {}), petal = (n: number, l: number, open: number): THREE.BufferGeometry => combine(Array.from({ length: n }, (_, i) => new THREE.SphereGeometry(0.09, 8, 6).scale(0.55, l, 0.2).translate(0, l * 0.08, 0).rotateX(open).rotateY((i / n) * TAU)));
  const crop: Record<CropId, [THREE.InstancedMesh, THREE.InstancedMesh]> = {
    thao: [new THREE.InstancedMesh(grassTuft(12).scale(1.5, 1.3, 1.5), green(0x5fae4a), BEDS.length * PER_BED), new THREE.InstancedMesh(petal(5, 0.9, 1.1).translate(0, 0.5, 0), green(0xffe07a, false), BEDS.length * PER_BED)],
    sam: [new THREE.InstancedMesh(leafSpray(14, 0.34, 5, 0.35).translate(0, 0.3, 0), green(0x3f8a3c), BEDS.length * PER_BED), new THREE.InstancedMesh(combine(Array.from({ length: 9 }, (_, i) => new THREE.SphereGeometry(0.045, 8, 6).translate(Math.sin(i * 2.4) * 0.06, 0.6 + (i % 3) * 0.05, Math.cos(i * 2.4) * 0.06))), green(0xd8281c, false), BEDS.length * PER_BED)],
    lien: [new THREE.InstancedMesh(combine([new THREE.CircleGeometry(0.24, 14).rotateX(-Math.PI / 2 + 0.14).translate(0.1, 0.24, 0), new THREE.CircleGeometry(0.18, 12).rotateX(-Math.PI / 2 - 0.2).translate(-0.18, 0.17, 0.1), new THREE.CylinderGeometry(0.012, 0.014, 0.5, 5).translate(0, 0.25, 0)]), green(0x4f9c78, false), BEDS.length * PER_BED), new THREE.InstancedMesh(combine([petal(8, 1.5, 0.75), petal(6, 1.5, 0.35)]).translate(0, 0.5, 0), pbr({ color: 0xffb4d2, roughness: 0.6, emissive: 0xff6aa8, emissiveIntensity: 0.25 }), BEDS.length * PER_BED)],
  };
  for (const pair of Object.values(crop)) for (const m of pair) { m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }

  // Linh tuyền
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SPRING_AT.r * 2, SPRING_AT.r * 2, 1, 1).rotateX(-Math.PI / 2), waterMaterial(0x0c3f44, 0x9fd6e6));
  water.position.set(SPRING_AT.x, -0.16, SPRING_AT.z);
  const rim: Placement[] = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU + rng() * 0.15, r = SPRING_AT.r + rng() * 0.3; return { x: SPRING_AT.x + Math.sin(a) * r, y: 0.02, z: SPRING_AT.z + Math.cos(a) * r, rot: rng() * TAU, scale: 0.22 + rng() * 0.3 }; });
  group.add(water, instanced(rock, stone, rim));
  col.addCircle(SPRING_AT.x, SPRING_AT.z, SPRING_AT.r + 0.3, false);
  // Mỗi tầng linh tuyền nở thêm một đóa sen phát sáng
  const lotus = combine([petal(9, 2.4, 1), petal(8, 2.4, 0.6), petal(5, 2.2, 0.25)]), lotusMat = pbr({ color: 0xffd9ea, roughness: 0.5, emissive: 0x8affd8, emissiveIntensity: 0.9 }), blooms = Array.from({ length: 5 }, (_, i) => { const a = i * 2.4, m = solid(lotus, lotusMat, SPRING_AT.x + Math.sin(a) * (0.6 + i * 0.42), -0.1, SPRING_AT.z + Math.cos(a) * (0.6 + i * 0.42)); m.scale.setScalar(1.5); group.add(m); return m; });

  // Linh mạch: tảng đá mọc tinh thể
  const base = solid(rock, stone, VEIN_AT.x, 0.1, VEIN_AT.z, 0.6); base.scale.set(1.5, 0.75, 1.3); group.add(base);
  col.addCircle(VEIN_AT.x, VEIN_AT.z, 1.35, false);
  const gemMat = pbr({ color: 0x9fffe0, roughness: 0.12, metalness: 0.1, emissive: 0x2fe0a8, emissiveIntensity: 1.5 }), gem = new THREE.CylinderGeometry(0, 0.17, 0.5, 6).translate(0, 0.85, 0), shaft = new THREE.CylinderGeometry(0.17, 0.2, 0.7, 6).translate(0, 0.3, 0), crystal = combine([gem, shaft]);
  const gems = [[0, 0, 0, 1.7], [0.5, 0.2, 0.35, 1.2], [-0.45, 0.25, -0.35, 1.25], [0.15, -0.55, 0.4, 1.05], [-0.2, 0.6, -0.42, 0.95]].map(([x, z, tilt, s]) => { const m = solid(crystal, gemMat, VEIN_AT.x + x, 0.55, VEIN_AT.z + z); m.rotation.set(tilt * 0.8, x, -tilt); m.scale.setScalar(s); group.add(m); return m; });

  // Cây, đá, cỏ
  for (const [id, x, z, k, c] of [['tree_a', 12.8, 6.4, 0.95, 0xffa4c4], ['tree_c', -12.6, 7.2, 1, 0xffc0d4], ['pine_a', -15.5, -8, 1.15, 0x5c8a50], ['pine_b', 16, -13, 1.2, 0x4c7a4c], ['tree_c', 6.4, -14.2, 0.85, 0xffb4cc], ['pine_a', 14, 15, 1.3, 0x5c8a50], ['willow', -11, 17, 1.2, 0x8cc470], ['tree_a', 7.5, 18, 1.2, 0xffb0cc]] as const) { kit.put(id, [{ x, y: height(x, z) - 0.1, z, rot: x, scale: k, color: new THREE.Color(c) }], { bloom: id.startsWith('tree') }); if (Math.hypot(x, z) < 16) col.addCircle(x, z, Math.max(0.45, girth(id, 0.2 / k, 1.8 / k) * k * 0.9)); }
  // Đảo giữa hồ: bờ liễu, rừng đào, cầu ra cổng, đình nổi và núi xa
  const ring = (n: number, r0: number, r1: number, off: number): { x: number; z: number }[] => Array.from({ length: n * 3 }, () => { const a = rng() * TAU, r = r0 + rng() * (r1 - r0); return { x: Math.sin(a) * r, z: Math.cos(a) * r }; }).filter((p) => !(Math.abs(p.x) < 4.4 && p.z < 0) && !(Math.abs(p.x) < 7.5 && p.z > 6 && p.z < 20) && height(p.x, p.z) > -0.35 && col.boundaryDistance(p.x, p.z) > off).slice(0, n);
  const lay = (id: Parameters<typeof kit.put>[0], n: number, r0: number, r1: number, size: [number, number], colors: number[], bloom = false): void => { kit.put(id, ring(n, r0, r1, girth(id, 0, 2.5) * size[1] + 0.3).map((p) => ({ x: p.x, y: height(p.x, p.z) - 0.1, z: p.z, rot: rng() * TAU, scale: size[0] + rng() * (size[1] - size[0]), color: pick(colors) })), { bloom, cast: !id.startsWith('b') && !id.startsWith('f') }); };
  lay('tree_a', 10, 19, 27, [0.8, 1.2], [0xffa4c4, 0xffc4d8], true); lay('tree_b', 8, 19, 27, [0.8, 1.2], [0xffb8d0, 0x8cb458], true); lay('willow', 9, 22, 28, [0.8, 1.2], [0x8cc470, 0xa0cc7c]); lay('pine_a', 8, 19, 27, [0.8, 1.2], [0x5c8a50]); lay('bamboo_a', 26, 18, 26, [0.8, 1.2], [0x8cbc4c, 0x78a840]);
  lay('bush', 90, 16.5, 28, [0.8, 2], [0x6c9a44, 0x86ac50, 0xffb0c8]); lay('fern', 40, 16, 27, [0.9, 1.7], [0x6c9a44]); lay('rock_a', 16, 18, 29, [0.7, 2.2], [0xffffff]); lay('rock_b', 12, 18, 29, [0.7, 2], [0xffffff]);
  if (hasKit()) {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(520, 64).rotateX(-Math.PI / 2), waterMaterial(0x145a62, 0xc4e4ee)); lake.position.y = -0.75; group.add(lake);
    kit.put('bridge', [{ x: 0, y: 0, z: -26.5, rot: 0, scale: 1.05, sy: 0.7 }]); kit.put('gate', [{ x: 0, y: -0.1, z: -35.5, rot: 0, scale: 0.7 }]); kit.put('isle', [{ x: 0, y: 0, z: -38, rot: 1, scale: 7, sy: 2 }, { x: 34, y: 0.1, z: 14, rot: 2, scale: 6.5, sy: 2 }, { x: -36, y: 0.1, z: -12, rot: 3, scale: 6, sy: 2 }]);
    kit.put('pavilion', [{ x: 34, y: 0.1, z: 14, rot: -Math.PI / 2, scale: 1 }]); kit.put('pagoda', [{ x: -36, y: 0, z: -12, rot: Math.PI / 2, scale: 0.62 }]); kit.put('boat', [{ x: 9, y: -0.7, z: -30, rot: 1.1, scale: 1.1 }, { x: 28, y: -0.7, z: -9, rot: 2.4, scale: 1 }]);
    const far: Placement[] = [], bush: Placement[] = [], m = new THREE.Matrix4(); for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + 0.2, r = 78 + rng() * 40, p = { x: Math.sin(a) * r, y: -8, z: Math.cos(a) * r, rot: rng() * TAU, scale: 40 + rng() * 45 }, id = (['peak_a', 'peak_b', 'peak_c'] as const)[i % 3]; kit.put(id, [p], { cast: false }); m.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.rot), S.setScalar(p.scale)); for (const q of ledges(id, 34, rng)) { q.applyMatrix4(m); bush.push({ x: q.x, y: q.y - 0.4, z: q.z, rot: rng() * TAU, scale: 2.4 + rng() * 2.6, color: pick([0x6c9a44, 0x5c8a44, 0x86ac50]) }); } }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = 190 + rng() * 160; far.push({ x: Math.sin(a) * r, y: -10, z: Math.cos(a) * r, rot: rng() * TAU, scale: 80 + rng() * 60 }); }
    kit.put('peak_far', far, { cast: false }); kit.put('bush', bush, { cast: false });
  }
  const rocks: Placement[] = [], grass: Placement[] = [], gA = new THREE.Color(0x4e6a26), gB = new THREE.Color(0x9ab04a);
  if (!hasKit()) for (let i = 0; i < 34; i++) { const a = rng() * TAU, r = 17 + rng() * 12, x = Math.sin(a) * r, z = Math.cos(a) * r; rocks.push({ x, y: height(x, z), z, rot: rng() * TAU, scale: 0.5 + rng() * 1.6 }); }
  for (let i = 0; i < 2600; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 23, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 1.7 && z < 9 || BEDS.some((b) => Math.abs(b.x - x) < 1.45 && Math.abs(b.z - z) < 1.45) || Math.hypot(x - SPRING_AT.x, z - SPRING_AT.z) < 4 || Math.abs(x) < 5.6 && z > 8 && z < 16) continue;
    grass.push({ x, y: height(x, z) - 0.02, z, rot: rng() * TAU, scale: 0.55 + rng() * 0.7, color: gA.clone().lerp(gB, rng()) });
  }
  if (rocks.length) group.add(instanced(rock, stone, rocks));
  group.add(instanced(grassTuft(5), pbr({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }, { wind: 'grass', translucent: 0.6 }), grass, { cast: false }));
  if (!hasKit()) group.add(distantPeaks(14, 90, 210, -10, 23));
  const glow = pbr({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 4 }), lights: Area['lights'] = [];
  for (const [x, z] of [[-2.4, -10], [2.4, -10], [-2.6, 5.6], [3, 0.2]]) { const l = stoneLantern(stone, glow); l.position.set(x, 0, z); group.add(l); col.addCircle(x, z, 0.42); lights.push({ pos: new THREE.Vector3(x, 1.6, z), color: 0xffa050, intensity: 7 }); }
  for (const p of lanterns.lights) lights.push({ pos: p, color: 0xff7a38, intensity: 10 });
  const shrine = new Shrine(4.2, 6.6, 0); col.addCircle(4.2, 6.6, 0.85);
  group.add(shrine.group);
  const falling = new Falling(180, 0xe88aa6, 0xffd9e4, 0.13, 0.55, 1), mist = new MistCards([{ x: SPRING_AT.x, y: 0.7, z: SPRING_AT.z, w: 7, h: 1.8 }, ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return { x: Math.sin(a) * 21, y: 3, z: Math.cos(a) * 21, w: 18, h: 6 }; })], 0xd6e6ea, 0.22);
  group.add(falling.mesh, mist.group);

  let t = 0, beast: Beast | null = null, hunt: THREE.Vector3 | null = null, huntT = 0, bird = false;
  const beasts: Partial<Record<PetId, Beast>> = {}, at = new THREE.Vector3(-4, 0, -1), goal = new THREE.Vector3(-4, 0, -1);
  fadeTall(group);
  return {
    id: 'home', name: 'Động Phủ', subtitle: 'Một góc núi, một vườn thuốc, một ấm trà', group, collision: col, spawn: { x: 0, z: -13, yaw: 0 }, shrine, portal: null, portalTo: null, encounters: [],
    lighting: { tone: { shade: 0xe8f0ff, lit: 0xfff8ea, contrast: 1.08 }, sunColor: 0xfff0d2, sunIntensity: 3.2, sunDir: [-0.55, 0.66, -0.5], sky: 0xa8ccec, ground: 0x5a6a42, hemi: 0.95, env: 0.55, exposure: 1.18, bloom: 0.34, fogColor: 0xbdd6e8, fogDensity: 0.0032, fogShape: [-7, 0.3, 0.16, 0.5], sunGlow: 0xffd9a0, wind: 0.8 },
    sky: { top: 0x3a7cc0, mid: 0x92c2e4, horizon: 0xf0e6d6, sunColor: 0xfff0d0, sunSize: 0.0009, stars: 0, clouds: 0.6, cloudLit: 0xffffff, cloudDark: 0x9ab4ca },
    lights, thunder: false,
    show(look, now) {
      const n = Math.min(BEDS.length, FARM.start + look.rooms.field), count: Record<CropId, [number, number]> = { thao: [0, 0], sam: [0, 0], lien: [0, 0] };
      soil.count = frames.count = beds = n;
      for (let i = 0; i < n; i++) {
        const p = look.plots[i];
        soil.setColorAt(i, p && p.wet && now < ripeAt(p) ? WET : SOIL);
        if (!p) continue;
        const k = clamp01((now - p.at) / Math.max(1, ripeAt(p) - p.at)), ripe = k >= 1, [leaf, fruit] = crop[p.crop], left = Math.max(1, Math.round(PER_BED * (1 - p.lost / CROPS[p.crop].yield)));
        for (let j = 0; j < left; j++) {
          const gx = (j % 3) - 1, gz = Math.floor(j / 3) - 1, r = Math.sin(i * 31 + j * 17) * 0.5 + 0.5, s = (0.25 + 0.75 * k) * (0.85 + r * 0.3);
          P.set(BEDS[i].x + gx * 0.72 + (r - 0.5) * 0.18, 0.18, BEDS[i].z + gz * 0.72 + (r - 0.5) * 0.2);
          M.compose(P, Q.setFromAxisAngle(UP, r * TAU), S.setScalar(s));
          leaf.setMatrixAt(count[p.crop][0]++, M);
          if (ripe) fruit.setMatrixAt(count[p.crop][1]++, M);
        }
      }
      if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
      for (const id of Object.keys(crop) as CropId[]) crop[id].forEach((m, q) => { m.count = count[id][q]; m.instanceMatrix.needsUpdate = true; });
      blooms.forEach((m, i) => { m.visible = i < look.rooms.spring; });
      gems.forEach((m, i) => { m.visible = i < look.rooms.vein; });
    },
    guard(id) {
      for (const b of Object.values(beasts)) b.root.visible = false;
      beast = null;
      if (!id) return;
      bird = id === 'loan';
      beast = beasts[id] ??= bird ? makeBird(PETS[id].css, '#fff2c0', 1) : makeFox(PETS[id].css, '#fff4e0');
      if (!bird) beast.root.scale.setScalar(1.5);
      beast.root.visible = true;
      group.add(beast.root);
    },
    chase(p) { hunt = p; huntT = 2.6; },
    update(dt, player, camera) {
      t += dt;
      falling.update(player); mist.update(camera); lanterns.update();
      gemMat.emissiveIntensity = 1.4 + Math.sin(t * 1.6) * 0.4;
      if (!beast) return;
      if (hunt && (huntT -= dt) <= 0) hunt = null;
      if (hunt) goal.copy(hunt); else if (at.distanceTo(goal) < 0.4 && Math.random() < dt * 0.6) goal.set(-4.4 - Math.random() * 7, 0, -7.6 + Math.random() * 12.6);
      const d = Math.hypot(goal.x - at.x, goal.z - at.z), speed = hunt ? 7 : 1.6;
      if (d > 0.3) { const k = Math.min(1, (speed * dt) / d); beast.root.rotation.y = Math.atan2(goal.x - at.x, goal.z - at.z); at.x += (goal.x - at.x) * k; at.z += (goal.z - at.z) * k; }
      beast.root.position.set(at.x, height(at.x, at.z) + (bird ? 1.9 + Math.sin(t * 2) * 0.15 : 0.02), at.z);
      beast.pose(t, hunt ? 1 : d > 0.3 ? 0.45 : 0);
    },
  };
}
