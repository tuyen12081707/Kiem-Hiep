import * as THREE from 'three';
import { fbm2, makeRng, smoothstep, TAU } from '../../core/math';
import { depthFor, pbr, type PatchOptions } from '../../engine/materials';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import {
  bambooCulm, combine, curvedRoof, Falling, godRays, grassTuft, instanced, Lanterns, leafSpray, MAT, MistCards, Portal, rockGeometry, Shrine, solid, stoneLantern, terrain, waterMaterial, type Placement,
} from '../props';

const POND = { x: 14.5, z: 4, r: 8.5 };
const PATH = [
  { x: 0, z: -52, r: 7 }, { x: -3, z: -34, r: 5 }, { x: 5, z: -18, r: 9 }, { x: -1, z: 0, r: 5 }, { x: -9, z: 17, r: 10 }, { x: -2, z: 35, r: 5 }, { x: 6, z: 51, r: 11 }, { x: 6, z: 66, r: 6 },
];

/** Khu 1 — Rừng Trúc Thanh Phong. */
export function buildBambooForest(): Area {
  const group = new THREE.Group(), rng = makeRng(20261);
  const edge = new CollisionWorld(() => 0, [{ type: 'path', points: PATH }]);
  const height = (x: number, z: number): number => {
    const d = edge.boundaryDistance(x, z);
    let h = (fbm2(x * 0.11 + 5, z * 0.11, 3) - 0.5) * 0.7 + smoothstep(0, 16, d) * 3.4 + (d > 0 ? (fbm2(x * 0.2, z * 0.2, 3) - 0.3) * smoothstep(0, 5, d) * 1.6 : 0);
    const pd = Math.hypot(x - POND.x, z - POND.z);
    h *= 0.12 + 0.88 * smoothstep(POND.r + 1, POND.r + 11, pd);
    h = h + (-1.15 - h) * smoothstep(POND.r + 1.6, POND.r - 2.4, pd);
    return h;
  };
  const col = new CollisionWorld(height, [{ type: 'path', points: PATH }]);
  const mask = (x: number, z: number): number => smoothstep(0.6, -3, edge.boundaryDistance(x, z));
  group.add(terrain(-52, 52, -78, 90, 0.8, height, mask, pbr({ vertexColors: true, roughness: 1 }, { surface: 'forest' })));

  // Trúc: chia mẻ theo trục Z để frustum culling có tác dụng
  const culm = bambooCulm(), culmOpt: PatchOptions = { surface: 'bamboo', wind: 'culm', nearFade: true };
  const culmMat = pbr({ color: 0xffffff, roughness: 0.5 }, culmOpt), culmDepth = depthFor(culmOpt);
  const leafOpt: PatchOptions = { wind: 'leaf', nearFade: true, translucent: 1.5 };
  const leafMat = pbr({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide }, leafOpt), leafDepth = depthFor(leafOpt);
  const chunks = 7, z0 = -78, zs = 24;
  const culms: Placement[][] = Array.from({ length: chunks }, () => []);
  const leaves: { p: Placement; base: [number, number, number, number] }[][] = Array.from({ length: chunks }, () => []);
  const cA = new THREE.Color(0x4f7a2c), cB = new THREE.Color(0x8a9a44), lA = new THREE.Color(0x2f5c1c), lB = new THREE.Color(0x86a63a);
  const plant = (x: number, z: number, s: number): void => {
    const c = Math.min(chunks - 1, Math.max(0, Math.floor((z - z0) / zs))), y = height(x, z) - 0.1;
    culms[c].push({ x, y, z, rot: rng() * TAU, scale: s, sy: 0.85 + rng() * 0.3, tiltX: (rng() - 0.5) * 0.09, tiltZ: (rng() - 0.5) * 0.09, color: cA.clone().lerp(cB, rng() * 0.8) });
    const n = 7, ph = ((x * 3.17 + z * 1.71) % 1 + 1) % 1 * 6.28;
    for (let i = 0; i < n; i++) {
      const h = (4.6 + (i / n) * 7 + rng() * 0.6) * s;
      leaves[c].push({ p: { x: x + (rng() - 0.5) * 0.5, y: y + h, z: z + (rng() - 0.5) * 0.5, rot: rng() * TAU, scale: (0.85 + rng() * 0.6) * s * 1.35, color: lA.clone().lerp(lB, rng()) }, base: [x, y, z, ph] });
    }
  };
  let planted = 0;
  for (let i = 0; i < 9000 && planted < 1050; i++) {
    const x = -46 + rng() * 92, z = -74 + rng() * 158, d = edge.boundaryDistance(x, z);
    if (d < 0.7 || d > 26 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.8) continue;
    if (rng() > Math.exp(-d * 0.085) * (0.35 + fbm2(x * 0.16, z * 0.16, 2))) continue;
    plant(x, z, 0.8 + rng() * 0.5);
    planted++;
  }
  // Một số thân mọc sát mép lối đi, có va chạm thật
  for (let i = 0; i < 700; i++) {
    const x = -20 + rng() * 40, z = -56 + rng() * 122, d = edge.boundaryDistance(x, z);
    if (d > -0.5 || d < -2 || rng() > 0.2 || Math.hypot(x, z + 48) < 5 || Math.hypot(x - 6, z - 65) < 5) continue;
    const s = 0.85 + rng() * 0.4;
    plant(x, z, s);
    col.addCircle(x, z, 0.12 * s);
  }
  const spray = leafSpray(13, 0.62, 3, 0.75);
  culms.forEach((list, c) => {
    if (!list.length) return;
    group.add(instanced(culm, culmMat, list, { depth: culmDepth }));
    const g = spray.clone(), base = new Float32Array(leaves[c].length * 4);
    leaves[c].forEach((l, i) => base.set(l.base, i * 4));
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
    group.add(instanced(g, leafMat, leaves[c].map((l) => l.p), { depth: leafDepth }));
  });
  spray.dispose();

  // Cỏ
  const grassMat = pbr({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }, { wind: 'grass', translucent: 0.8 });
  const gA = new THREE.Color(0x2f4d17), gB = new THREE.Color(0x7d8f38);
  for (let c = 0; c < 5; c++) {
    const list: Placement[] = [];
    for (let i = 0; i < 9000 && list.length < 1900; i++) {
      const x = -26 + rng() * 52, z = -62 + c * 27 + rng() * 27, d = edge.boundaryDistance(x, z);
      if (d > 8 || d < -3.4 || rng() > smoothstep(-3.6, 0.2, d) || Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.3) continue;
      list.push({ x, y: height(x, z) - 0.03, z, rot: rng() * TAU, scale: 0.7 + rng() * 0.8, color: gA.clone().lerp(gB, rng()) });
    }
    group.add(instanced(grassTuft(c + 11), grassMat, list, { cast: false }));
  }

  // Đá phủ rêu
  const stone = MAT.stone(0.9);
  for (let v = 0; v < 3; v++) {
    const list: Placement[] = [];
    for (let i = 0; i < 400 && list.length < 22; i++) {
      const x = -26 + rng() * 52, z = -62 + rng() * 134, d = edge.boundaryDistance(x, z), s = 0.35 + rng() ** 2 * 1.5;
      if (d > 9 || d < -1.6 || Math.hypot(x, z + 46) < 6) continue;
      list.push({ x, y: height(x, z) + s * 0.12, z, rot: rng() * TAU, scale: s });
      if (d < 1.6) col.addCircle(x, z, s * 0.8, s > 1.1);
    }
    group.add(instanced(rockGeometry(v + 1), stone, list));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + rng() * 0.3, r = POND.r + 0.1 + rng() * 0.6, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r, s = 0.4 + rng() * 0.6;
    group.add(solid(rockGeometry(i + 5, 3).scale(s, s, s), stone, x, height(x, z) + 0.08, z, rng() * TAU));
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.6, 56).rotateX(-Math.PI / 2), waterMaterial(0x0c2a22, 0x9fc6b0));
  water.position.set(POND.x, -0.48, POND.z);
  water.renderOrder = 1;
  group.add(water);

  // Lương đình bên hồ
  const wood = MAT.wood(0x5a2418), pav = new THREE.Group(), px = POND.x + 7.5, pz = POND.z + 8.5, py = height(px, pz);
  pav.add(solid(new THREE.CylinderGeometry(3.3, 3.5, 0.8, 6), MAT.paving(0.8, 0.9), 0, 0, 0));
  const posts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) posts.push(new THREE.CylinderGeometry(0.13, 0.15, 3.2, 12).translate((i & 1 ? 1 : -1) * 1.9, 2, (i & 2 ? 1 : -1) * 1.9));
  posts.push(new THREE.BoxGeometry(4.3, 0.22, 0.18).translate(0, 3.45, 1.9), new THREE.BoxGeometry(4.3, 0.22, 0.18).translate(0, 3.45, -1.9), new THREE.BoxGeometry(0.18, 0.22, 4.3).translate(1.9, 3.45, 0), new THREE.BoxGeometry(0.18, 0.22, 4.3).translate(-1.9, 3.45, 0));
  pav.add(solid(combine(posts), wood), solid(curvedRoof(3, 3, 1.9, 0.1, 0.75).translate(0, 3.5, 0), MAT.roof(0.8)), solid(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.4, 1), MAT.gold(), 0, 5.55, 0));
  pav.position.set(px, py, pz);
  pav.rotation.y = 0.5;
  group.add(pav);

  // Đèn đá dọc đường
  const glow = pbr({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 4 });
  const lights: Area['lights'] = [];
  for (const [x, z] of [[3.2, -45], [-6.5, -30], [11, -11], [-5.2, 3], [-16.5, 11], [3.2, 34], [-3.2, 57], [11, 63], [2.2, 63]]) {
    const l = stoneLantern(stone, glow), y = height(x, z);
    l.position.set(x, y, z);
    group.add(l);
    col.addCircle(x, z, 0.4);
    lights.push({ pos: new THREE.Vector3(x, y + 1.5, z), color: 0xff9a45, intensity: 9 });
  }
  const lanterns = new Lanterns();
  const torii = combine([
    new THREE.CylinderGeometry(0.19, 0.24, 5, 14).translate(-2.7, 2.5, 0), new THREE.CylinderGeometry(0.19, 0.24, 5, 14).translate(2.7, 2.5, 0),
    new THREE.BoxGeometry(7, 0.26, 0.3).translate(0, 4.5, 0), new THREE.BoxGeometry(6.1, 0.2, 0.22).translate(0, 3.75, 0), new THREE.BoxGeometry(1.5, 0.6, 0.12).translate(0, 4.13, 0.05),
  ]);
  const gz = 58, gx = 6;
  group.add(solid(torii, wood, gx, height(gx, gz), gz), solid(curvedRoof(4, 0.9, 0.85, 3, 0.35), MAT.roof(0.8), gx, height(gx, gz) + 4.6, gz));
  col.addCircle(gx - 2.7, gz, 0.3); col.addCircle(gx + 2.7, gz, 0.3);
  lanterns.add(gx - 1.6, height(gx, gz) + 3.7, gz); lanterns.add(gx + 1.6, height(gx, gz) + 3.7, gz);
  for (const p of lanterns.lights) lights.push({ pos: p, color: 0xff6a30, intensity: 12 });
  group.add(lanterns.group);

  const shrine = new Shrine(-3.4, -50, height(-3.4, -50));
  col.addCircle(shrine.x, shrine.z, 0.85);
  const portal = new Portal(6, 68, height(6, 68), Math.PI);
  group.add(shrine.group, portal.group);

  const falling = new Falling(520, 0x6f8f2c, 0xc9b24a, 0.13, 0.75, 1.5);
  group.add(falling.mesh);
  const sunDir = new THREE.Vector3(0.55, 0.72, 0.42);
  const rays: { x: number; y: number; z: number }[] = [];
  for (const p of PATH) for (let i = 0; i < 4; i++) { const x = p.x + (rng() - 0.5) * p.r * 2.4, z = p.z + (rng() - 0.5) * p.r * 2.4; rays.push({ x, y: height(x, z) - 0.5, z }); }
  group.add(godRays(rays, sunDir, 0xffe2a4, 0.34));
  const mist = new MistCards(Array.from({ length: 20 }, () => { const a = PATH[Math.floor(rng() * PATH.length)], s = rng() < 0.5 ? -1 : 1; return { x: a.x + s * (a.r + 3 + rng() * 9), y: 1.8 + rng() * 1.2, z: a.z + (rng() - 0.5) * 16, w: 15 + rng() * 9, h: 4.5 + rng() * 2.5 }; }), 0x9db49a, 0.42);
  group.add(mist.group);

  return {
    id: 'bamboo', name: 'Rừng Trúc Thanh Phong', subtitle: 'Gió qua ngọn trúc, sát khí ẩn trong tiếng lá', group, collision: col,
    spawn: { x: 0, z: -48, yaw: -0.1 }, shrine, portal, portalTo: 'temple',
    encounters: [
      { id: 'bamboo:0', x: 5, z: -18, r: 8.5, spawns: [{ kind: 'bandit', x: 3, z: -12 }, { kind: 'bandit', x: 8.5, z: -14 }] },
      { id: 'bamboo:1', x: -9, z: 17, r: 9.5, spawns: [{ kind: 'bandit', x: -12, z: 20 }, { kind: 'bandit', x: -6, z: 21 }, { kind: 'archer', x: -10, z: 25 }] },
      { id: 'bamboo:2', x: 6, z: 49, r: 10, spawns: [{ kind: 'bandit', x: 2, z: 53 }, { kind: 'bandit', x: 10, z: 53 }, { kind: 'archer', x: 7, z: 58 }, { kind: 'assassin', x: 13, z: 48 }] },
    ],
    lighting: { sunColor: 0xffe3b0, sunIntensity: 3.6, sunDir: [sunDir.x, sunDir.y, sunDir.z], sky: 0xb8d6b4, ground: 0x4a4a26, hemi: 0.95, env: 0.5, exposure: 1.02, bloom: 0.42, fogColor: 0x9db596, fogDensity: 0.0155, fogShape: [-0.4, 0.42, 0.55, 0.85], sunGlow: 0xffdf9c, wind: 1 },
    sky: { top: 0x4f86a8, mid: 0x9cc3bd, horizon: 0xd6dcb8, sunColor: 0xffe2a8, sunSize: 0.0006, stars: 0, clouds: 0.55, cloudLit: 0xf4f1e2, cloudDark: 0xa3b3ae },
    lights, thunder: false,
    update: (dt, player, camera) => { falling.update(player); mist.update(camera); lanterns.update(); portal.update(dt); },
  };
}
