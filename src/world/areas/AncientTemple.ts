import * as THREE from 'three';
import { clamp01, fbm2, makeRng, noise2, TAU } from '../../core/math';
import { pbr } from '../../engine/materials';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import {
  buddhaStatue, combine, curvedRoof, distantPeaks, Falling, grassTuft, guardianLion, instanced, Lanterns, MAT, MistCards, Portal, rockGeometry, Shrine, solid, stoneLantern, terrain, tree, type Placement,
} from '../props';

const H1 = 3, H2 = 5;

/** Khu 2 — Cổ Tự Hoang Phế: ba tầng sân nối bằng bậc thang đá rêu phong. */
export function buildAncientTemple(): Area {
  const group = new THREE.Group(), rng = makeRng(4242);
  const height = (x: number, z: number): number => {
    const ax = Math.abs(x);
    if (z < -8) return 0;
    if (z < 0) return ax < 4.6 ? H1 * clamp01((z + 8) / 8) : 0;
    if (z < 26) return H1;
    if (z < 32) return ax < 5.6 ? H1 + (H2 - H1) * clamp01((z - 26) / 6) : H1;
    return H2;
  };
  const col = new CollisionWorld(height, [
    { type: 'rect', x0: -13, x1: 13, z0: -40, z1: -8.2 }, { type: 'rect', x0: -4.2, x1: 4.2, z0: -12, z1: 3 }, { type: 'rect', x0: -15, x1: 15, z0: 0.6, z1: 25.6 },
    { type: 'rect', x0: -5.2, x1: 5.2, z0: 22, z1: 36 }, { type: 'rect', x0: -16, x1: 16, z0: 32.6, z1: 62 },
  ]);
  const pave = MAT.paving(0.95, 1.35), stone = MAT.stone(0.95), carved = pbr({ color: 0x86837a, roughness: 0.9 }, { surface: 'rock', moss: 0.55 }), wood = MAT.wood(0x561d14), roof = MAT.roof(0.75), gold = MAT.gold();
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, depth: number): void => { group.add(solid(new THREE.BoxGeometry(x1 - x0, depth, z1 - z0), pave, (x0 + x1) / 2, y - depth / 2, (z0 + z1) / 2)); };
  slab(-14.5, 14.5, -42, -0.02, 0, 0.6);
  slab(-17, 17, 0, 31.98, H1, 4);
  slab(-19, 19, 32, 78, H2, 6);
  // Bậc thang
  const steps: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 20; i++) steps.push(new THREE.BoxGeometry(9.2, H1 + 0.6, 0.44).translate(0, ((i + 1) / 20) * H1 - (H1 + 0.6) / 2, -8 + i * 0.4 + 0.2));
  for (let i = 0; i < 14; i++) steps.push(new THREE.BoxGeometry(11.2, H2 - H1 + 0.6, 0.46).translate(0, H1 + ((i + 1) / 14) * (H2 - H1) - (H2 - H1 + 0.6) / 2, 26 + (i * 6) / 14 + 0.21));
  group.add(solid(combine(steps), pbr({ color: 0x74716a, roughness: 0.95 }, { surface: 'rock', moss: 0.9 })));
  const rail = (x: number, z0: number, z1: number, y0: number, y1: number): THREE.BufferGeometry => {
    const l = Math.hypot(z1 - z0, y1 - y0);
    return new THREE.BoxGeometry(0.5, 0.75, l).rotateX(-Math.atan2(y1 - y0, z1 - z0)).translate(x, (y0 + y1) / 2 + 0.35, (z0 + z1) / 2);
  };
  group.add(solid(combine([rail(-4.75, -8.4, 0.3, 0, H1), rail(4.75, -8.4, 0.3, 0, H1), rail(-5.75, 25.8, 32.2, H1, H2), rail(5.75, 25.8, 32.2, H1, H2)]), stone));

  // Nền đồi cỏ quanh chùa
  const hill = (x: number, z: number): number => {
    const inside = Math.max(Math.abs(x) - 17, -42.5 - z, z - 77), k = clamp01(inside / 30);
    return (inside < 0.6 ? -1.4 : -0.35) + k * k * 14 * (0.4 + fbm2(x * 0.04, z * 0.04)) + (fbm2(x * 0.2, z * 0.2) - 0.5) * 0.9 + (z > 30 && inside > 0.6 ? 3.6 : z > 0 && inside > 0.6 ? 2 : 0) * clamp01(inside / 3);
  };
  group.add(terrain(-90, 90, -100, 120, 2, hill, () => 0.1, pbr({ vertexColors: true, roughness: 1 }, { surface: 'forest' })));

  // Tường bao, vài đoạn đã sập
  const walls: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], rubble: Placement[] = [];
  const wall = (x: number, z: number, len: number, alongZ: boolean, y: number): void => {
    const n = Math.round(len / 2);
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2, k = noise2((x + o) * 0.37 + 3, (z + o) * 0.37), h = k < 0.3 ? 0.7 + k * 3 : 2.7;
      const bx = alongZ ? x : x + o, bz = alongZ ? z + o : z;
      walls.push(new THREE.BoxGeometry(alongZ ? 0.55 : 2.02, h, alongZ ? 2.02 : 0.55).translate(bx, y + h / 2, bz));
      if (h > 2) caps.push(new THREE.CylinderGeometry(0.02, 0.62, 0.42, 4, 1).rotateY(Math.PI / 4).scale(alongZ ? 1 : 2.35, 1, alongZ ? 2.35 : 1).translate(bx, y + h + 0.2, bz));
      else for (let r = 0; r < 4; r++) rubble.push({ x: bx + (rng() - 0.5) * 1.6, y: y + 0.12, z: bz + (rng() - 0.5) * 1.6, rot: rng() * TAU, scale: 0.18 + rng() * 0.25 });
    }
  };
  wall(-13.8, -24, 36, true, 0); wall(13.8, -24, 36, true, 0); wall(-9.4, -41, 10, false, 0); wall(9.4, -41, 10, false, 0);
  wall(-9.6, -0.2, 9, false, 0); wall(9.6, -0.2, 9, false, 0);
  wall(-16.2, 16, 32, true, H1); wall(16.2, 16, 32, true, H1); wall(-17.6, 48, 32, true, H2); wall(17.6, 48, 32, true, H2);
  group.add(solid(combine(walls), pbr({ color: 0x8f8675, roughness: 0.95 }, { surface: 'rock', moss: 0.65 })), solid(combine(caps), pbr({ color: 0x3c4648, roughness: 0.8 }, { surface: 'rock', moss: 0.5 })));

  // Cổng tam quan
  const lanterns = new Lanterns();
  const gate = (z: number, y: number, w: number, h: number): void => {
    group.add(solid(combine([
      ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.28, 0.34, h, 16).translate(s * w, h / 2, 0)), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.22, 0.26, h * 0.8, 16).translate(s * (w + 2.6), h * 0.4, 0)),
      new THREE.BoxGeometry(w * 2 + 1.2, 0.36, 0.4).translate(0, h - 0.3, 0), new THREE.BoxGeometry(w * 2, 0.24, 0.26).translate(0, h - 1.2, 0), new THREE.BoxGeometry(w * 2 + 6, 0.26, 0.3).translate(0, h * 0.74, 0), new THREE.BoxGeometry(2.4, 0.75, 0.14).translate(0, h - 0.76, -0.06),
    ]), wood, 0, y, z), solid(curvedRoof(w + 0.9, 1.3, 1.3, w - 0.4, 0.55), roof, 0, y + h - 0.05, z));
    for (const s of [-1, 1]) {
      group.add(solid(curvedRoof(1.9, 1, 0.8, 1, 0.35), roof, s * (w + 1.8), y + h * 0.76, z), solid(new THREE.CylinderGeometry(0.48, 0.56, 0.35, 12), stone, s * w, y + 0.15, z));
      col.addCircle(s * w, z, 0.5); col.addCircle(s * (w + 2.6), z, 0.38);
      lanterns.add(s * (w - 1.1), y + h - 1.3, z, 1.15);
    }
  };
  gate(-29, 0, 3.4, 6);
  gate(35, H2, 4.2, 6.4);

  // Đèn lồng giăng dây
  const ropes: THREE.BufferGeometry[] = [], poles: THREE.BufferGeometry[] = [];
  const strand = (ax: number, az: number, bx: number, bz: number, y: number, n: number): void => {
    for (const [x, z] of [[ax, az], [bx, bz]]) { poles.push(new THREE.CylinderGeometry(0.08, 0.11, 4.8, 8).translate(x, y + 2.4, z)); col.addCircle(x, z, 0.16); }
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax, y + 4.7, az), new THREE.Vector3((ax + bx) / 2, y + 3.4, (az + bz) / 2), new THREE.Vector3(bx, y + 4.7, bz));
    ropes.push(new THREE.TubeGeometry(c, 20, 0.018, 5));
    for (let i = 1; i <= n; i++) { const p = c.getPoint(i / (n + 1)); lanterns.add(p.x, p.y + 0.02, p.z, 0.9); }
  };
  strand(-11.5, -22, -11.5, -10.5, 0, 3); strand(11.5, -22, 11.5, -10.5, 0, 3); strand(-13, 6, -13, 20, H1, 4); strand(13, 6, 13, 20, H1, 4); strand(-14, 40, -14, 56, H2, 4); strand(14, 40, 14, 56, H2, 4);
  group.add(solid(combine(ropes), pbr({ color: 0x2a1c12, roughness: 1 })), solid(combine(poles), wood), lanterns.group);

  // Đại điện đổ nát phía sau
  const hall = new THREE.Group();
  const cols: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) for (const z of [0, 7]) { if (i === 4 && z === 0) continue; cols.push(new THREE.CylinderGeometry(0.4, 0.46, 6.6, 16).translate(-10 + i * 4, 4.3, z)); }
  cols.push(new THREE.BoxGeometry(22, 0.5, 0.5).translate(0, 7.5, 0), new THREE.BoxGeometry(22, 0.5, 0.5).translate(0, 7.5, 7), new THREE.CylinderGeometry(0.4, 0.46, 5.5, 16).rotateZ(1.35).rotateY(0.5).translate(7.5, 1.6, -1));
  hall.add(solid(combine(cols), wood), solid(new THREE.BoxGeometry(26, 1.1, 12), stone, 0, 0.45, 3.6), solid(new THREE.BoxGeometry(22, 6.4, 0.4), pbr({ color: 0x5c2a1c, roughness: 0.95 }, { surface: 'rock', moss: 0.2 }), 0, 4.2, 8));
  hall.add(solid(curvedRoof(13.6, 7.6, 4.4, 8, 1.7), roof, 0, 7.4, 3.6), solid(curvedRoof(9.2, 4.8, 3.2, 5.4, 1.2), roof, 0, 10.4, 3.6));
  const ridge = solid(combine([new THREE.BoxGeometry(11, 0.45, 0.34), new THREE.ConeGeometry(0.3, 1.2, 8).rotateZ(0.5).translate(-5.6, 0.5, 0), new THREE.ConeGeometry(0.3, 1.2, 8).rotateZ(-0.5).translate(5.6, 0.5, 0)]), gold, 0, 13.7, 3.6);
  hall.add(ridge);
  const buddha = solid(buddhaStatue(), pbr({ color: 0xa48a4e, roughness: 0.5, metalness: 0.55 }, { surface: 'rock', moss: 0.25 }), 0, 1, 5.2, Math.PI);
  buddha.scale.setScalar(1.35);
  hall.add(buddha);
  hall.position.set(0, H2, 65);
  group.add(hall);
  for (const x of [-9, -5, 5, 9]) lanterns.add(x, H2 + 7.2, 64.8, 1.35);

  // Tượng đá, sư tử, đèn đá, cột gãy
  const lion = guardianLion(), bud = buddhaStatue();
  const statue = (g: THREE.BufferGeometry, x: number, z: number, y: number, rot: number, s: number, r: number): void => {
    const m = solid(g, carved, x, y, z, rot);
    m.scale.setScalar(s);
    group.add(m);
    col.addCircle(x, z, r, true);
  };
  statue(lion, -6.4, -10.4, 0, Math.PI, 1.15, 1.05); statue(lion, 6.4, -10.4, 0, Math.PI, 1.15, 1.05);
  statue(lion, -7.6, 23.6, H1, Math.PI, 1.25, 1.1); statue(lion, 7.6, 23.6, H1, Math.PI, 1.25, 1.1);
  statue(bud, -11.6, 13, H1, Math.PI / 2, 0.95, 1.2); statue(bud, 11.6, 13, H1, -Math.PI / 2, 0.95, 1.2);
  statue(bud, -13, 48, H2, Math.PI / 2, 1.2, 1.5); statue(bud, 13, 48, H2, -Math.PI / 2, 1.2, 1.5);
  const glow = pbr({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 4 });
  const lights: Area['lights'] = [];
  for (const [x, z, y] of [[-5, -34, 0], [5, -34, 0], [-5.8, 3, H1], [5.8, 3, H1], [-7, 38, H2], [7, 38, H2], [-8, 60, H2], [8, 60, H2]]) {
    const l = stoneLantern(stone, glow);
    l.position.set(x, y, z);
    group.add(l);
    col.addCircle(x, z, 0.42);
    lights.push({ pos: new THREE.Vector3(x, y + 1.6, z), color: 0xff9440, intensity: 10 });
  }
  for (const p of lanterns.lights) lights.push({ pos: p, color: 0xff5a28, intensity: 15 });
  const broken: THREE.BufferGeometry[] = [];
  for (const [x, z, h, y] of [[-8.5, -17, 1.4, 0], [8.8, -19, 2.4, 0], [-6.5, 8.5, 1, H1], [7, 17.5, 1.9, H1]]) {
    broken.push(new THREE.CylinderGeometry(0.42, 0.46, h, 16).translate(x, y + h / 2, z), new THREE.CylinderGeometry(0.62, 0.68, 0.3, 16).translate(x, y + 0.15, z));
    col.addCircle(x, z, 0.68, h > 1.6);
  }
  broken.push(new THREE.CylinderGeometry(0.42, 0.42, 2.8, 16).rotateZ(Math.PI / 2).rotateY(0.5).translate(8.6, 0.42, -24));
  col.addBox(8.6, -24, 1.4, 0.45, 0.5, false);
  group.add(solid(combine(broken), stone));
  for (let i = 0; i < 40; i++) rubble.push({ x: (rng() < 0.5 ? -1 : 1) * (10 + rng() * 3), y: 0.08, z: -38 + rng() * 28, rot: rng() * TAU, scale: 0.12 + rng() * 0.22 });
  group.add(instanced(rockGeometry(9, 2), stone, rubble));

  // Phong đỏ
  const maples: [number, number, number, number, number][] = [[-10.6, -31, 0, 7.5, 5], [10.8, -14.5, 0, 7, 9], [-19.5, 8, 1.4, 9, 13], [20, 20, 1.4, 10, 17], [-21, 44, 3, 10, 21], [21.5, 56, 3, 11, 25], [-20, -20, -0.3, 9, 29]];
  for (const [x, z, y, h, s] of maples) {
    const t = tree('maple', s, h);
    t.position.set(x, y, z);
    group.add(t);
    if (Math.abs(x) < 15) col.addCircle(x, z, 0.5);
  }
  // Cỏ mọc kẽ đá
  const grass: Placement[] = [], gA = new THREE.Color(0x46501e), gB = new THREE.Color(0x8c7a34);
  for (let i = 0; i < 2600; i++) {
    const lower = rng() < 0.4, mid = rng() < 0.5;
    const z = lower ? -41 + rng() * 32 : mid ? 0.8 + rng() * 25 : 33 + rng() * 28, w = lower ? 13.4 : mid ? 15.8 : 17, x = (rng() < 0.5 ? -1 : 1) * w * (1 - rng() ** 2 * 0.55);
    if (fbm2(x * 0.5, z * 0.5) < 0.47) continue;
    grass.push({ x, y: height(x, z) - 0.02, z, rot: rng() * TAU, scale: 0.45 + rng() * 0.6, color: gA.clone().lerp(gB, rng()) });
  }
  group.add(instanced(grassTuft(5), pbr({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }, { wind: 'grass', translucent: 0.6 }), grass, { cast: false }));
  group.add(distantPeaks(16, 150, 330, -16, 71));

  const shrine = new Shrine(-4.6, -37.4, 0);
  col.addCircle(shrine.x, shrine.z, 0.85);
  const portal = new Portal(0, 60, H2, Math.PI);
  group.add(shrine.group, portal.group);
  const falling = new Falling(330, 0xa3240e, 0xd8781f, 0.15, 0.65, 1.15);
  const mist = new MistCards(Array.from({ length: 18 }, (_, i) => ({ x: (i & 1 ? 1 : -1) * (13 + rng() * 9), y: 1.5 + (i > 9 ? H2 : i > 4 ? H1 : 0), z: -40 + i * 6, w: 17, h: 5 })), 0x7a5f68, 0.42);
  group.add(falling.mesh, mist.group);

  return {
    id: 'temple', name: 'Cổ Tự Hoang Phế', subtitle: 'Đèn lồng còn đỏ, người tụng kinh đã hóa tro', group, collision: col,
    spawn: { x: 0, z: -36.5, yaw: 0 }, shrine, portal, portalTo: 'huashan',
    encounters: [
      { id: 'temple:0', x: 0, z: -20, r: 8.5, spawns: [{ kind: 'bandit', x: -4, z: -15 }, { kind: 'bandit', x: 4, z: -15 }, { kind: 'archer', x: -8.5, z: -11.5 }, { kind: 'archer', x: 8.5, z: -11.5 }] },
      { id: 'temple:1', x: 0, z: 10, r: 8.5, spawns: [{ kind: 'assassin', x: -8, z: 15 }, { kind: 'assassin', x: 8, z: 9 }, { kind: 'bandit', x: 0, z: 17 }, { kind: 'archer', x: 0, z: 22 }] },
      { id: 'temple:2', x: 0, z: 46, r: 9, boss: true, gate: { x: 0, z: 34, hx: 5.6, hz: 0.35 }, spawns: [{ kind: 'ironPalm', x: 0, z: 52 }] },
    ],
    lighting: { sunColor: 0xff9a5c, sunIntensity: 3, sunDir: [-0.72, 0.36, 0.5], sky: 0x8a86b8, ground: 0x4a2f22, hemi: 0.72, env: 0.45, exposure: 1.05, bloom: 0.5, fogColor: 0x7c5a62, fogDensity: 0.0095, fogShape: [0, 0.3, 0.42, 0.9], sunGlow: 0xff8a4a, wind: 0.8 },
    sky: { top: 0x1f2a52, mid: 0x7a4f70, horizon: 0xe08a58, sunColor: 0xffa060, sunSize: 0.0012, stars: 0.35, clouds: 0.75, cloudLit: 0xf2a076, cloudDark: 0x4a3558 },
    lights, thunder: false,
    update: (dt, player, camera) => { falling.update(player); mist.update(camera); lanterns.update(); portal.update(dt); },
  };
}
