import * as THREE from 'three';
import { fbm2, lerp, makeRng, smoothstep, TAU } from '../../core/math';
import { pbr } from '../../engine/materials';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import { CloudSea, combine, distantPeaks, Falling, instanced, MAT, MistCards, plantedSword, rockGeometry, Shrine, solid, stoneLantern, terrain, tree, type Placement } from '../props';

export const ARENA = { x: 0, z: 14, r: 20 };
const PATH = [{ x: 0, z: -48, r: 5.5 }, { x: -5, z: -36, r: 3.4 }, { x: 2, z: -24, r: 3.4 }, { x: 0, z: -11, r: 4 }, { x: 0, z: -3, r: 4.2 }];

/** Khu 3 — Đỉnh Hoa Sơn: đường sống núi dẫn lên võ đài giữa biển mây. */
export function buildHuaShan(): Area {
  const group = new THREE.Group(), rng = makeRng(909);
  const bounds = [{ type: 'path' as const, points: PATH }, { type: 'path' as const, points: [ARENA] }];
  const edge = new CollisionWorld(() => 0, bounds);
  const top = (z: number): number => lerp(-7, 0, smoothstep(-46, -9, z));
  const height = (x: number, z: number): number => {
    const d = edge.boundaryDistance(x, z), y = top(z);
    if (d <= 0.3) return y;
    const o = d - 0.3, rough = fbm2(x * 0.16, z * 0.16, 4);
    return Math.max(-70, y + 0.25 * Math.sin(Math.min(o, 1) * Math.PI) - o ** 1.45 * (1.1 + rough * 2.6));
  };
  const col = new CollisionWorld(height, bounds);
  group.add(terrain(-46, 46, -74, 58, 0.72, height, () => 0, pbr({ color: 0x8b867b, roughness: 1 }, { surface: 'cliff', moss: 0.8 })));

  // Mặt võ đài khắc bát quái
  const disc = new THREE.Mesh(new THREE.CircleGeometry(ARENA.r - 0.2, 96).rotateX(-Math.PI / 2), pbr({ color: 0x8d897e, roughness: 0.8 }, { surface: 'paving', moss: 0.25, tile: 1.5 }));
  disc.position.set(ARENA.x, 0.03, ARENA.z);
  disc.receiveShadow = true;
  group.add(disc);
  const inlay = pbr({ color: 0x6e5426, roughness: 0.62, metalness: 0.35 }, { surface: 'metal' }), lines: THREE.BufferGeometry[] = [];
  for (const r of [4, 4.25, 11, 11.4, 18.4]) lines.push(new THREE.RingGeometry(r, r + 0.09, 96).rotateX(-Math.PI / 2));
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) {
    const split = ((i >> k) & 1) === 1, r = 7 + k * 0.75;
    for (const s of split ? [-1, 1] : [0]) lines.push(new THREE.PlaneGeometry(split ? 0.95 : 2.4, 0.26).rotateX(-Math.PI / 2).translate(s * 0.73, 0, r).rotateY((i / 8) * TAU));
  }
  const yy = new THREE.Shape();
  yy.absarc(0, 0, 3.6, Math.PI / 2, -Math.PI / 2, false);
  yy.absarc(0, -1.8, 1.8, -Math.PI / 2, Math.PI / 2, false);
  yy.absarc(0, 1.8, 1.8, -Math.PI / 2, Math.PI / 2, true);
  lines.push(new THREE.ShapeGeometry(yy, 40).rotateX(-Math.PI / 2));
  const inl = new THREE.Mesh(combine(lines), inlay);
  inl.position.set(ARENA.x, 0.045, ARENA.z);
  inl.receiveShadow = true;
  group.add(inl);

  // Cột đá và xích sắt quanh võ đài
  const stone = MAT.stone(0.35), posts: THREE.BufferGeometry[] = [], chain: THREE.BufferGeometry[] = [], P: THREE.Vector3[] = [];
  const N = 28;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + Math.PI / N, x = ARENA.x + Math.sin(a) * (ARENA.r - 0.15), z = ARENA.z - Math.cos(a) * (ARENA.r - 0.15);
    P.push(new THREE.Vector3(x, 0, z));
    if (Math.abs(x) < 3 && z < 0) continue;
    posts.push(new THREE.CylinderGeometry(0.17, 0.22, 1.25, 8).translate(x, 0.6, z), new THREE.SphereGeometry(0.2, 10, 8).translate(x, 1.32, z));
    col.addCircle(x, z, 0.24);
  }
  for (let i = 0; i < N; i++) {
    const a = P[i], b = P[(i + 1) % N];
    if ((Math.abs(a.x) < 3 && a.z < 0) || (Math.abs(b.x) < 3 && b.z < 0)) continue;
    for (let k = 0; k < 14; k++) {
      const t = (k + 0.5) / 14, y = 1.05 - Math.sin(t * Math.PI) * 0.38;
      chain.push(new THREE.TorusGeometry(0.085, 0.022, 5, 9).scale(1, 0.72, 1).rotateX(k & 1 ? Math.PI / 2 : 0).rotateY(-Math.atan2(b.z - a.z, b.x - a.x)).translate(lerp(a.x, b.x, t), y, lerp(a.z, b.z, t)));
    }
  }
  group.add(solid(combine(posts), stone), solid(combine(chain), pbr({ color: 0x4b4540, roughness: 0.55, metalness: 0.8 }, { surface: 'metal' })));

  // Bốn trụ rồng phát sáng, kiếm cũ cắm quanh võ đài
  const lights: Area['lights'] = [], glow = pbr({ color: 0x000000, emissive: 0x58d8ff, emissiveIntensity: 3.2 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, x = ARENA.x + Math.sin(a) * 16.4, z = ARENA.z + Math.cos(a) * 16.4;
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, k) => new THREE.Vector3(Math.cos(k * 0.62) * 0.56, 0.4 + k * 0.19, Math.sin(k * 0.62) * 0.56)));
    group.add(solid(combine([new THREE.CylinderGeometry(0.45, 0.52, 5.2, 16).translate(0, 2.6, 0), new THREE.CylinderGeometry(0.85, 0.95, 0.5, 8).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.72, 0.5, 0.4, 8).translate(0, 5.3, 0), new THREE.TubeGeometry(coil, 90, 0.13, 7)]), stone, x, 0, z));
    group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 2).translate(x, 5.95, z), glow));
    col.addCircle(x, z, 0.92, true);
    lights.push({ pos: new THREE.Vector3(x, 5.6, z), color: 0x6ad4ff, intensity: 22 });
  }
  for (let i = 0; i < 17; i++) {
    const a = rng() * TAU, r = 14.5 + rng() * 4.2, x = ARENA.x + Math.sin(a) * r, z = ARENA.z + Math.cos(a) * r;
    if ((z < -1 && Math.abs(x) < 5) || lights.some((l) => Math.hypot(l.pos.x - x, l.pos.z - z) < 1.8)) continue;
    const s = plantedSword(0x000000, 0, 1 + rng() * 0.35);
    s.position.set(x, -0.2, z);
    s.rotation.set((rng() - 0.5) * 0.5, rng() * TAU, (rng() - 0.5) * 0.5);
    group.add(s);
    col.addCircle(x, z, 0.14);
  }

  const rocks: Placement[] = [];
  for (let i = 0; i < 900 && rocks.length < 80; i++) {
    const x = -34 + rng() * 68, z = -64 + rng() * 116, d = edge.boundaryDistance(x, z);
    if (d < 0.7 || d > 9) continue;
    const s = 0.5 + rng() * 1.7;
    rocks.push({ x, y: height(x, z) + s * 0.05, z, rot: rng() * TAU, scale: s });
    if (d < s) col.addCircle(x, z, Math.max(0.1, Math.min(s * 0.75, d + 0.35)));
  }
  group.add(instanced(rockGeometry(3), pbr({ color: 0x8b867b, roughness: 1 }, { surface: 'cliff', moss: 0.8 }), rocks));
  for (const [x, z, h, s] of [[-8.4, -44, 6.5, 3], [6.6, -33, 5.5, 8], [-4.6, -17, 5, 12], [-21.6, 4, 7.5, 16], [21.8, 24, 7, 19], [9, 34.6, 7.5, 23]]) {
    const t = tree('pine', s, h);
    t.position.set(x, height(x, z) - 0.2, z);
    group.add(t);
  }
  const lanternGlow = pbr({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 4 });
  for (const [x, z] of [[4.2, -49], [-4.2, -51.5], [-6.8, -38], [4.3, -25], [-3.1, -8.5], [3.1, -8.5]]) {
    const l = stoneLantern(stone, lanternGlow);
    l.position.set(x, top(z), z);
    group.add(l);
    col.addCircle(x, z, 0.42);
    lights.push({ pos: new THREE.Vector3(x, top(z) + 1.5, z), color: 0xff9440, intensity: 10 });
  }

  const sea = new CloudSea(-21, 0xd5dcec, 0x4c5a7c);
  group.add(sea.mesh, distantPeaks(30, 95, 330, -34, 5));
  const shrine = new Shrine(3, -45.6, top(-45.6));
  col.addCircle(shrine.x, shrine.z, 0.85);
  group.add(shrine.group);
  const snow = new Falling(420, 0xe6ecff, 0xb8c8f0, 0.055, 0.5, 1.2);
  const mist = new MistCards(Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, r = 25 + rng() * 10; return { x: Math.sin(a) * r, y: -3.5 + rng() * 2.5, z: ARENA.z + Math.cos(a) * r * 1.3, w: 28, h: 10 }; }), 0xaab6d2, 0.55);
  group.add(snow.mesh, mist.group);
  const mistCalm = new THREE.Color(0xaab6d2), mistBlood = new THREE.Color(0x4a0d12), petal = new THREE.Color(3.2, 0.28, 0.16), white = new THREE.Color(1, 1, 1);

  return {
    id: 'huashan', name: 'Đỉnh Hoa Sơn', subtitle: 'Võ đài quyết chiến giữa biển mây', group, collision: col,
    spawn: { x: 0, z: -47, yaw: -0.3 }, shrine, portal: null, portalTo: null,
    encounters: [
      { id: 'huashan:0', x: 1, z: -25, r: 5, spawns: [{ kind: 'assassin', x: 1.6, z: -17 }, { kind: 'assassin', x: -0.8, z: -15 }] },
      { id: 'huashan:1', x: ARENA.x, z: ARENA.z, r: 16.5, boss: true, gate: { x: 0, z: -6.4, hx: 4.6, hz: 0.35 }, spawns: [{ kind: 'bloodSwordLord', x: 0, z: 22 }] },
    ],
    lighting: { sunColor: 0xcfdcff, sunIntensity: 2.7, sunDir: [0.5, 0.55, -0.62], sky: 0x9db4e6, ground: 0x4a4c5a, hemi: 0.8, env: 0.55, exposure: 1.05, bloom: 0.5, fogColor: 0x8c9bbd, fogDensity: 0.0052, fogShape: [-14, 0.3, 0.2, 0.6], sunGlow: 0xb9c8f0, wind: 1.35 },
    sky: { top: 0x101b3d, mid: 0x41598c, horizon: 0xa9b6d4, sunColor: 0xdfe8ff, sunSize: 0.0009, stars: 0.7, clouds: 0.72, cloudLit: 0xb9c4e0, cloudDark: 0x2f3a5a },
    lights, thunder: true,
    update: (_dt, player, camera, blood) => {
      snow.update(player);
      snow.tint.value.copy(white).lerp(petal, blood);
      mist.update(camera);
      mist.color.value.copy(mistCalm).lerp(mistBlood, blood);
      sea.blood.value = blood;
      glow.emissive.setHex(0x58d8ff).lerp(petal, blood * 0.6);
    },
  };
}
