import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, clamp01, damp, dampAngle, smoothstep, TAU, wrapAngle } from '../core/math';
import type { ClipName } from '../core/types';
import { depthFor, pbr } from '../engine/materials';
import { Cloth } from './Cloth';
import { CLIPS, GUARD, JOINTS, POSE_SIZE, STAND, type ClipKey, type JointName, type PoseKey } from './clips';

export type WeaponKind = 'sword' | 'saber' | 'bow' | 'daggers' | 'gauntlets' | 'demonSword';
export type HeadGear = 'conical' | 'bun' | 'bandana' | 'hood' | 'monk' | 'crown';
export interface RigStyle {
  scale: number;
  /** Bề ngang thân: 1 là thanh mảnh, 1.4 là lực lưỡng. */
  bulk: number;
  robe: number; robeDark: number; trim: number; skin: number; hair: number;
  cape: number | null;
  capeLength: number;
  ribbon: number | null;
  skirtLength: number;
  headGear: HeadGear;
  weapon: WeaponKind;
  glow: number;
  glowPower: number;
  rim: number;
  eyeGlow: number | null;
  longHair: boolean;
  shoulderArmor: boolean;
}
export interface Locomotion {
  speed: number;
  /** Hướng di chuyển trong hệ của nhân vật (x: trái dương, z: trước dương). */
  dirX: number; dirZ: number;
  grounded: boolean; vy: number; guard: boolean; combat: boolean;
}

const IDX = Object.fromEntries(JOINTS.map((j, i) => [j, i * 3])) as Record<JointName, number>;
const HY = JOINTS.length * 3, BY = HY + 1;
const EASE = {
  in: (t: number): number => t * t,
  out: (t: number): number => 1 - (1 - t) * (1 - t),
  io: (t: number): number => t * t * (3 - 2 * t),
};
const HIP_Y = 0.95;

function writePose(p: PoseKey, out: Float32Array): void {
  for (const j of JOINTS) {
    const v = p[j] ?? [0, 0, 0], i = IDX[j];
    out[i] = v[0]; out[i + 1] = v[1]; out[i + 2] = v[2];
  }
  out[HY] = p.hy ?? 0;
  out[BY] = p.by ?? 0;
}
const COMPILED = new Map<ClipName, { u: number; ease: (t: number) => number; pose: Float32Array }[]>();
function compiled(name: ClipName): { u: number; ease: (t: number) => number; pose: Float32Array }[] {
  let c = COMPILED.get(name);
  if (!c) {
    c = CLIPS[name].map((k: ClipKey) => {
      const pose = new Float32Array(POSE_SIZE);
      writePose(k.pose, pose);
      return { u: k.u, ease: EASE[k.ease ?? 'io'], pose };
    });
    COMPILED.set(name, c);
  }
  return c;
}
const GUARD_POSE = new Float32Array(POSE_SIZE);
writePose(GUARD, GUARD_POSE);
const STAND_POSE = new Float32Array(POSE_SIZE);
writePose(STAND, STAND_POSE);

type Part = [THREE.BufferGeometry, number];
/** Gộp nhiều khối thành một mesh cho mỗi khớp, màu nằm ở vertex color, để giảm draw call. */
function merge(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const list = parts.map(([g0, color]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (g !== g0) g0.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    c.set(color);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(list);
  for (const g of list) g.dispose();
  return out;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry => {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
};
const lathe = (pts: [number, number][], seg = 14, sz = 1): THREE.BufferGeometry =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg).scale(1, 1, sz);
const limb = (r0: number, r1: number, len: number): THREE.BufferGeometry => at(new THREE.CylinderGeometry(r0, r1, len, 10), 0, -len / 2, 0);

function bladeGeometry(len: number, width: number, thick: number, curve: number): THREE.BufferGeometry {
  const seg = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const w = width * (curve > 0 ? 0.75 + 0.5 * t : 1 - 0.28 * t) * (t > 0.86 ? 1 - ((t - 0.86) / 0.14) ** 1.6 : 1);
    const th = thick * (1 - 0.6 * t), y = curve * t * t, z = t * len;
    pos.push(0, y + w, z, th, y, z, 0, y - w, z, -th, y, z);
    if (i < seg) for (let k = 0; k < 4; k++) {
      const a = i * 4 + k, b = i * 4 + ((k + 1) % 4);
      idx.push(a, a + 4, b, b, a + 4, b + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

/** Nhân vật 3D procedural: khớp xương phân cấp, tà áo theo chân, áo choàng vải, vũ khí phát sáng. */
export class CharacterRig {
  readonly root = new THREE.Group();
  readonly joints = {} as Record<JointName, THREE.Group>;
  readonly dissolve = { value: 0 };
  readonly flash = { value: new THREE.Color(0, 0, 0) };
  readonly bodyMeshes: THREE.Mesh[] = [];
  readonly bladeMaterial: THREE.MeshStandardMaterial;
  readonly cloths: Cloth[] = [];
  readonly weaponLength: number;
  onFootstep: (side: number, speed: number) => void = () => {};

  private readonly pose = new Float32Array(POSE_SIZE);
  private readonly from = new Float32Array(POSE_SIZE);
  private readonly target = new Float32Array(POSE_SIZE);
  private clip: ClipName | null = null;
  private t = 0;
  private w = 1; private a = 1; private r = 1;
  private hold = false;
  private blendT = 1;
  private blendDur = 0.1;
  private phase = 0;
  private time = Math.random() * 10;
  private lean = 0;
  private side = 0;
  private hipYaw = 0;
  private guardW = 0;
  private airW = 0;
  private step = 0;
  private readonly skirt: { mesh: THREE.Mesh; cols: number; rows: number; lag: THREE.Vector2 } | null = null;
  private readonly baseGlow: number;
  private glowBoost = 0;

  constructor(readonly style: RigStyle) {
    const s = style, dis = { dissolve: this.dissolve, flash: this.flash, nearFade: true };
    const cloth = pbr({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }, { surface: 'cloth', rim: s.rim, rimPower: 3.2, ...dis });
    const skin = pbr({ vertexColors: true, roughness: 0.55 }, { rim: s.rim, rimPower: 3.6, ...dis });
    const metal = pbr({ vertexColors: true, roughness: 0.32, metalness: 0.85 }, { surface: 'metal', rim: s.rim, ...dis });
    const depth = depthFor(dis);
    this.bladeMaterial = pbr({ color: 0xdfeee9, roughness: 0.18, metalness: 0.9, emissive: s.glow, emissiveIntensity: s.glowPower }, dis);
    this.baseGlow = s.glowPower;

    const make = (name: JointName, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      g.rotation.order = name.startsWith('sh') ? 'YXZ' : 'XYZ';
      parent.add(g);
      this.joints[name] = g;
      return g;
    };
    const add = (joint: JointName | THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.customDepthMaterial = depth;
      (typeof joint === 'string' ? this.joints[joint] : joint).add(m);
      this.bodyMeshes.push(m);
      return m;
    };

    const b = s.bulk;
    const body = make('body', this.root, 0, 0, 0);
    const hips = make('hips', body, 0, HIP_Y, 0);
    const spine = make('spine', hips, 0, 0.1, 0);
    const chest = make('chest', spine, 0, 0.16, 0);
    const head = make('head', chest, 0, 0.32, 0.01);
    const sw = 0.185 * b;
    make('shR', chest, -sw, 0.21, 0); make('elR', this.joints.shR, 0, -0.27, 0); make('haR', this.joints.elR, 0, -0.26, 0);
    make('shL', chest, sw, 0.21, 0); make('elL', this.joints.shL, 0, -0.27, 0); make('haL', this.joints.elL, 0, -0.26, 0);
    make('thR', hips, -0.09 * b, -0.02, 0); make('knR', this.joints.thR, 0, -0.44, 0); make('ftR', this.joints.knR, 0, -0.44, 0);
    make('thL', hips, 0.09 * b, -0.02, 0); make('knL', this.joints.thL, 0, -0.44, 0); make('ftL', this.joints.knL, 0, -0.44, 0);

    // Thân: áo giao lĩnh, đai lưng, vạt chéo
    add('hips', merge([
      [lathe([[0.001, -0.1], [0.135 * b, -0.08], [0.15 * b, 0.02], [0.13 * b, 0.12]], 16, 0.78), s.robe],
      [lathe([[0.137 * b, 0.07], [0.147 * b, 0.08], [0.147 * b, 0.16], [0.135 * b, 0.17]], 18, 0.8), s.trim],
      [at(new THREE.BoxGeometry(0.06, 0.34, 0.015), 0.05, -0.08, 0.125 * b), s.trim],
    ]), cloth);
    add('spine', merge([[lathe([[0.126 * b, -0.04], [0.135 * b, 0.05], [0.155 * b, 0.2]], 16, 0.76), s.robe]]), cloth);
    add('chest', merge([
      [lathe([[0.15 * b, -0.02], [0.178 * b, 0.1], [0.175 * b, 0.2], [0.1 * b, 0.27], [0.055, 0.29]], 18, 0.72), s.robe],
      [at(new THREE.BoxGeometry(0.05, 0.31, 0.02), -0.045 * b, 0.12, 0.125 * b, -0.1, 0, -0.42), s.trim],
      [at(new THREE.BoxGeometry(0.05, 0.31, 0.02), 0.045 * b, 0.12, 0.121 * b, -0.1, 0, 0.42), s.trim],
      [at(new THREE.TorusGeometry(0.068, 0.02, 8, 16), 0, 0.27, 0.0, Math.PI / 2 - 0.2), s.trim],
    ]), cloth);
    add('chest', merge([[at(new THREE.CylinderGeometry(0.048 * Math.sqrt(b), 0.055 * b, 0.12, 10), 0, 0.31, 0.005), s.skin]]), skin);
    if (s.shoulderArmor) {
      const plates: Part[] = [];
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
        plates.push([at(new THREE.SphereGeometry(0.1 * b - i * 0.006, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1.05, 0.7, 1), sx * (sw + 0.015 + i * 0.022), 0.2 - i * 0.05, 0, 0, 0, -sx * (0.35 + i * 0.2)), i === 0 ? s.trim : s.robeDark]);
      }
      add('chest', merge(plates), metal);
    }

    // Đầu
    const hs = 0.92 + 0.08 * b;
    add('head', merge([
      [at(new THREE.SphereGeometry(0.105 * hs, 20, 16).scale(0.9, 1.12, 0.98), 0, 0.12, 0.005), s.skin],
      [at(new THREE.SphereGeometry(0.062 * hs, 14, 10).scale(1, 0.85, 1), 0, 0.045, 0.034), s.skin],
      [at(new THREE.ConeGeometry(0.014, 0.045, 6), 0, 0.108, 0.108 * hs, -0.35), s.skin],
      [at(new THREE.SphereGeometry(0.018, 8, 6).scale(0.5, 1, 0.8), 0.096 * hs, 0.112, 0), s.skin],
      [at(new THREE.SphereGeometry(0.018, 8, 6).scale(0.5, 1, 0.8), -0.096 * hs, 0.112, 0), s.skin],
      [at(new THREE.BoxGeometry(0.036, 0.007, 0.01), 0, 0.055, 0.093 * hs), 0x7a3b30],
      [at(new THREE.BoxGeometry(0.032, 0.008, 0.012), 0.037, 0.153, 0.095 * hs, 0, 0.25, 0.14), s.hair],
      [at(new THREE.BoxGeometry(0.032, 0.008, 0.012), -0.037, 0.153, 0.095 * hs, 0, -0.25, -0.14), s.hair],
      ...(s.eyeGlow === null ? [
        [at(new THREE.SphereGeometry(0.011, 8, 6).scale(1.3, 0.75, 0.6), 0.036, 0.132, 0.095 * hs), 0x14100e] as Part,
        [at(new THREE.SphereGeometry(0.011, 8, 6).scale(1.3, 0.75, 0.6), -0.036, 0.132, 0.095 * hs), 0x14100e] as Part,
      ] : []),
    ]), skin);
    if (s.eyeGlow !== null) {
      add('head', merge([
        [at(new THREE.SphereGeometry(0.012, 8, 6).scale(1.5, 0.6, 0.6), 0.036, 0.132, 0.097 * hs, 0, 0, 0.2), 0xffffff],
        [at(new THREE.SphereGeometry(0.012, 8, 6).scale(1.5, 0.6, 0.6), -0.036, 0.132, 0.097 * hs, 0, 0, -0.2), 0xffffff],
      ]), pbr({ color: 0x000000, emissive: s.eyeGlow, emissiveIntensity: 5 }, dis));
    }
    add('head', merge(this.headGear(hs)), cloth);

    // Tay áo rộng
    for (const side of ['R', 'L'] as const) {
      add(`sh${side}`, merge([[limb(0.062 * b, 0.056 * b, 0.27), s.robe], [new THREE.SphereGeometry(0.066 * b, 12, 8), s.robe]]), cloth);
      add(`el${side}`, merge([
        [lathe([[0.05 * b, 0.02], [0.062 * b, -0.08], [0.085 * b, -0.2], [0.09 * b, -0.215], [0.07 * b, -0.2]], 14), s.robe],
        [lathe([[0.0855 * b, -0.185], [0.0925 * b, -0.217]], 14), s.trim],
        [limb(0.036 * b, 0.03 * b, 0.25), s.robeDark],
      ]), cloth);
      const big = s.weapon === 'gauntlets' ? 1.5 : 1;
      add(`ha${side}`, merge([
        [at(new THREE.BoxGeometry(0.05 * big, 0.075 * big, 0.07 * big), 0, -0.04 * big, 0.01), s.weapon === 'gauntlets' ? 0x55504a : s.skin],
        [at(new THREE.BoxGeometry(0.046 * big, 0.04 * big, 0.05 * big), 0, -0.075 * big, 0.024), s.weapon === 'gauntlets' ? 0x6a6258 : s.skin],
      ]), s.weapon === 'gauntlets' ? metal : skin);
      add(`th${side}`, merge([[limb(0.078 * b, 0.06 * b, 0.45), s.robeDark]]), cloth);
      add(`kn${side}`, merge([[new THREE.SphereGeometry(0.06 * b, 10, 8), s.robeDark], [limb(0.058 * b, 0.046 * b, 0.4), s.robeDark], [at(new THREE.CylinderGeometry(0.056 * b, 0.05 * b, 0.18, 10), 0, -0.32, 0), 0x1b1714]]), cloth);
      add(`ft${side}`, merge([[at(new THREE.BoxGeometry(0.085 * b, 0.07, 0.21), 0, -0.005, 0.045), 0x1b1714], [at(new THREE.BoxGeometry(0.09 * b, 0.022, 0.23), 0, -0.04, 0.045), 0x3a332b]]), cloth);
    }

    // Tà áo ôm theo chuyển động của chân
    if (s.skirtLength > 0) {
      const cols = 30, rows = 8, n = (cols + 1) * rows;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const col = new Float32Array(n * 3), idx: number[] = [], c0 = new THREE.Color(s.robe), c1 = new THREE.Color(s.robeDark), ct = new THREE.Color(s.trim), c = new THREE.Color();
      for (let r = 0; r < rows; r++) for (let k = 0; k <= cols; k++) {
        const i = r * (cols + 1) + k;
        c.copy(c0).lerp(c1, (r / rows) ** 1.5 * 0.8);
        if (r === rows - 1 || k === 0 || k === cols) c.copy(ct);
        c.toArray(col, i * 3);
        if (r < rows - 1 && k < cols) idx.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      const mesh = add('hips', g, cloth);
      mesh.frustumCulled = false;
      this.skirt = { mesh, cols, rows, lag: new THREE.Vector2() };
      this.updateSkirt(0, 0);
    }

    this.weaponLength = this.buildWeapon(add, metal, cloth);

    if (s.cape !== null) {
      const m = pbr({ color: s.cape, roughness: 0.85, side: THREE.DoubleSide }, { surface: 'plain', rim: s.rim, rimPower: 2.6, ...dis });
      this.cloths.push(new Cloth({ cols: 8, rows: 11, topWidth: 0.4 * b, bottomWidth: 0.86 * b, length: s.capeLength, stiffness: 0.55, gravity: 9 }, m, depth, chest, new THREE.Vector3(0, 0.23, -0.115 * b)));
    }
    if (s.ribbon !== null) {
      const m = pbr({ color: s.ribbon, roughness: 0.6, side: THREE.DoubleSide }, { rim: s.rim, ...dis });
      this.cloths.push(new Cloth({ cols: 2, rows: 11, topWidth: 0.045, bottomWidth: 0.075, length: 0.72, stiffness: 1, gravity: 5.5 }, m, depth, head, new THREE.Vector3(0, 0.17, -0.12)));
    }
    if (s.longHair) {
      const m = pbr({ color: s.hair, roughness: 0.5, side: THREE.DoubleSide }, { rim: s.rim, ...dis });
      this.cloths.push(new Cloth({ cols: 5, rows: 9, topWidth: 0.17, bottomWidth: 0.2, length: 0.62, stiffness: 0.8, gravity: 9 }, m, depth, head, new THREE.Vector3(0, 0.19, -0.085)));
    }

    this.root.scale.setScalar(s.scale);
    this.pose.set(STAND_POSE);
    this.applyPose();
  }

  private headGear(hs: number): Part[] {
    const s = this.style;
    const hair: Part[] = [[at(new THREE.SphereGeometry(0.112 * hs, 18, 12, 0, TAU, 0, Math.PI * 0.56).scale(0.93, 1.12, 1.02), 0, 0.128, -0.014, -0.32), s.hair]];
    switch (s.headGear) {
      case 'conical': {
        const p: Part[] = [...hair, [at(new THREE.SphereGeometry(0.045, 12, 8), 0, 0.27, -0.03), s.hair]];
        p.push([at(lathe([[0.31, 0], [0.3, 0.012], [0.16, 0.095], [0.02, 0.2], [0.001, 0.205]], 28), 0, 0.185, 0, -0.06), 0xb89a5c]);
        for (let i = 1; i < 5; i++) p.push([at(new THREE.TorusGeometry(0.31 - i * 0.055, 0.0035, 5, 28), 0, 0.192 + i * 0.034, 0, Math.PI / 2 - 0.06), 0x7d6437]);
        p.push([at(new THREE.TorusGeometry(0.31, 0.006, 6, 32), 0, 0.186, 0, Math.PI / 2 - 0.06), 0x4d3b20]);
        return p;
      }
      case 'bun':
        return [...hair, [at(new THREE.SphereGeometry(0.05, 12, 10), 0, 0.27, -0.03), s.hair], [at(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 6), 0, 0.27, -0.03, 0, 0, Math.PI / 2), s.trim]];
      case 'bandana':
        return [...hair, [at(new THREE.TorusGeometry(0.104 * hs, 0.018, 8, 20).scale(0.94, 1.02, 1.5), 0, 0.175, 0, Math.PI / 2 - 0.1), s.trim], [at(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 0.75, 0.55), 0, 0.03, 0.062), s.hair]];
      case 'hood':
        return [
          [at(new THREE.SphereGeometry(0.135 * hs, 18, 14, Math.PI * 0.78, Math.PI * 1.44, 0, Math.PI * 0.8).scale(0.98, 1.12, 1.05), 0, 0.12, -0.012), s.robeDark],
          [at(new THREE.SphereGeometry(0.1 * hs, 14, 8, 0, TAU, Math.PI * 0.5, Math.PI * 0.42).scale(1, 1.05, 1.08), 0, 0.105, 0.012), s.robeDark],
        ];
      case 'monk': {
        const p: Part[] = [[at(new THREE.TorusGeometry(0.104 * hs, 0.012, 8, 20).scale(0.94, 1.02, 1.4), 0, 0.185, 0, Math.PI / 2 - 0.1), s.trim], [at(new THREE.SphereGeometry(0.08, 10, 8).scale(1, 1.1, 0.6), 0, 0.015, 0.055), s.hair]];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU;
          p.push([at(new THREE.SphereGeometry(0.03, 8, 6), Math.sin(a) * 0.17 * s.bulk, -0.07 - Math.max(0, Math.cos(a)) * 0.13, Math.cos(a) * 0.16 + 0.02), 0x4a2512]);
        }
        return p;
      }
      case 'crown': {
        const p: Part[] = [...hair, [at(new THREE.TorusGeometry(0.1 * hs, 0.011, 8, 24).scale(0.95, 1.02, 1.6), 0, 0.195, 0, Math.PI / 2 - 0.12), s.trim]];
        for (let i = -2; i <= 2; i++) p.push([at(new THREE.ConeGeometry(0.014, 0.1 + (2 - Math.abs(i)) * 0.045, 5), Math.sin(i * 0.42) * 0.1, 0.25 + (2 - Math.abs(i)) * 0.02, Math.cos(i * 0.42) * 0.1, -0.12, 0, -i * 0.14), s.trim]);
        for (const sx of [-1, 1]) p.push([at(new THREE.ConeGeometry(0.02, 0.22, 6), sx * 0.12, 0.27, -0.02, 0, 0, -sx * 0.6), 0x2a0c0c]);
        return p;
      }
    }
  }

  private buildWeapon(add: (j: JointName, g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh, metal: THREE.Material, cloth: THREE.Material): number {
    const s = this.style, y = -0.055;
    const hilt = (len: number, guard: number): Part[] => [
      [at(new THREE.CylinderGeometry(0.014, 0.014, len, 8), 0, y, 0, Math.PI / 2), 0x2b1a12],
      [at(new THREE.SphereGeometry(0.022, 10, 8), 0, y, -len / 2), s.trim],
      [at(new THREE.BoxGeometry(0.022, guard, 0.03), 0, y, len / 2), s.trim],
    ];
    switch (s.weapon) {
      case 'sword':
        add('haR', merge(hilt(0.22, 0.12)), metal);
        add('haR', at(bladeGeometry(0.98, 0.021, 0.0055, 0), 0, y, 0.12), this.bladeMaterial);
        add('haR', merge([[at(new THREE.ConeGeometry(0.014, 0.13, 6), 0, y - 0.07, -0.115), s.trim]]), cloth);
        return 1.1;
      case 'demonSword':
        add('haR', merge([...hilt(0.28, 0.2), [at(new THREE.ConeGeometry(0.02, 0.12, 5), 0, y + 0.12, 0.17, 0.7), 0x2a0c0c], [at(new THREE.ConeGeometry(0.02, 0.12, 5), 0, y - 0.12, 0.17, Math.PI - 0.7), 0x2a0c0c]]), metal);
        add('haR', at(bladeGeometry(1.28, 0.04, 0.009, 0), 0, y, 0.15), this.bladeMaterial);
        return 1.42;
      case 'saber':
        add('haR', merge(hilt(0.24, 0.11)), metal);
        add('haR', at(bladeGeometry(0.82, 0.045, 0.007, 0.13), 0, y, 0.13), this.bladeMaterial);
        add('haR', merge([[at(new THREE.ConeGeometry(0.02, 0.18, 6), 0, y - 0.1, -0.12), 0xa02318]]), cloth);
        return 0.95;
      case 'daggers':
        for (const h of ['haR', 'haL'] as const) {
          add(h, merge(hilt(0.13, 0.07)), metal);
          add(h, at(bladeGeometry(0.46, 0.02, 0.005, 0.03), 0, y, 0.075), this.bladeMaterial);
        }
        return 0.54;
      case 'bow': {
        const arc = new THREE.TorusGeometry(0.55, 0.014, 6, 24, 2.1);
        add('haL', merge([
          [at(arc, 0, 0, 0, 0, 0, -1.05).rotateY(Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0.47, 0.02), 0x4b2a16],
          [at(new THREE.CylinderGeometry(0.002, 0.002, 0.95, 4), 0, 0.195, 0.02, Math.PI / 2), 0xd8cdb0],
        ]), cloth);
        add('chest', merge([[at(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 10), 0.04, 0.08, -0.16, 0, 0, 0.5), 0x4b2a16],
          ...[-0.02, 0.01, 0.03].map((d): Part => [at(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 5), 0.0 + d, 0.17, -0.16 + d * 0.5, 0, 0, 0.5), 0xc9b98a])]), cloth);
        return 0.4;
      }
      case 'gauntlets':
        for (const h of ['haR', 'haL'] as const) add(h, at(new THREE.TorusGeometry(0.062, 0.01, 8, 18), 0, -0.02, 0, Math.PI / 2), this.bladeMaterial);
        return 0.3;
    }
  }

  /** Đoạn hitbox của vũ khí trong tọa độ thế giới. Gọi sau updateMatrices(). */
  getBlade(hand: 'R' | 'L', base: THREE.Vector3, tip: THREE.Vector3): void {
    const j = this.joints[hand === 'R' ? 'haR' : 'haL'];
    if (this.style.weapon === 'gauntlets') { base.set(0, 0.2, 0); tip.set(0, -0.16, 0); }
    else if (this.style.weapon === 'bow') { base.set(0, 0.1, 0); tip.set(0, -0.2, 0); }
    else { base.set(0, -0.055, 0.1); tip.set(0, -0.055, this.weaponLength); }
    base.applyMatrix4(j.matrixWorld);
    tip.applyMatrix4(j.matrixWorld);
  }
  updateMatrices(): void { this.root.updateMatrixWorld(true); }

  /** Phát clip khớp với ba pha của đòn đánh. */
  play(clip: ClipName, windup: number, active: number, recovery: number, blend = 0.07): void {
    this.from.set(this.pose);
    this.clip = clip;
    this.t = 0;
    this.w = Math.max(0.001, windup); this.a = Math.max(0.001, active); this.r = Math.max(0.001, recovery);
    this.hold = false;
    this.blendT = 0;
    this.blendDur = blend;
  }
  playFor(clip: ClipName, duration: number, hold = false, blend = 0.07): void {
    this.play(clip, duration / 3, duration / 3, duration / 3, blend);
    this.hold = hold;
  }
  stop(blend = 0.16): void {
    if (!this.clip) return;
    this.from.set(this.pose);
    this.from[IDX.body + 1] = wrapAngle(this.from[IDX.body + 1]);
    this.clip = null;
    this.blendT = 0;
    this.blendDur = blend;
  }
  get playing(): ClipName | null { return this.clip; }
  setGlow(boost: number): void { this.glowBoost = boost; }

  update(dt: number, m: Locomotion): void {
    this.time += dt;
    this.t += dt;
    if (this.clip && !this.hold && this.t >= this.w + this.a + this.r) this.stop();
    if (this.clip) this.sampleClip(this.clip); else this.locomotion(dt, m);
    this.blendT += dt;
    const k = clamp01(this.blendT / this.blendDur), e = k * k * (3 - 2 * k);
    for (let i = 0; i < POSE_SIZE; i++) this.pose[i] = this.from[i] + (this.target[i] - this.from[i]) * e;
    this.applyPose();
    if (this.skirt) {
      const back = this.clip === 'dash' ? -14 : 0;
      this.skirt.lag.x = damp(this.skirt.lag.x, clamp(-m.dirX * m.speed, -9, 9), 8, dt);
      this.skirt.lag.y = damp(this.skirt.lag.y, clamp(-m.dirZ * m.speed + back, -14, 9), 8, dt);
      this.updateSkirt(m.speed, m.vy);
    }
    this.flash.value.multiplyScalar(Math.exp(-14 * dt));
    this.bladeMaterial.emissiveIntensity = damp(this.bladeMaterial.emissiveIntensity, this.baseGlow + this.glowBoost, 12, dt);
  }

  private sampleClip(name: ClipName): void {
    const { t, w, a, r } = this;
    const u = t < w ? t / w : t < w + a ? 1 + (t - w) / a : Math.min(3, 2 + (t - w - a) / r);
    const keys = compiled(name);
    let i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].u) i++;
    const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
    const span = k1.u - k0.u;
    const e = span > 0 ? k1.ease(clamp01((u - k0.u) / span)) : 1;
    for (let j = 0; j < POSE_SIZE; j++) this.target[j] = k0.pose[j] + (k1.pose[j] - k0.pose[j]) * e;
  }

  private locomotion(dt: number, m: Locomotion): void {
    const p = this.target;
    p.set(STAND_POSE);
    const speed = m.speed / this.style.scale;
    const run = smoothstep(2.6, 6.5, speed), moving = smoothstep(0.1, 1.4, speed);
    const cadence = speed < 0.1 ? 0 : 1.55 + speed * 0.98;
    const before = this.phase;
    this.phase = (this.phase + dt * cadence * Math.PI) % TAU;
    if (m.grounded && moving > 0.4 && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)) {
      this.step ^= 1;
      this.onFootstep(this.step ? 1 : -1, speed);
    }
    // Đi ngang/lùi: xoay hông theo hướng chạy, giữ mặt nhìn mục tiêu
    let hipYaw = 0, dir = 1;
    if (moving > 0.05) {
      hipYaw = Math.atan2(m.dirX, m.dirZ);
      if (Math.abs(hipYaw) > Math.PI * 0.6) { hipYaw = wrapAngle(hipYaw + Math.PI); dir = -1; }
    }
    this.hipYaw = dampAngle(this.hipYaw, clamp(hipYaw, -1.25, 1.25) * moving, 12, dt);
    const s = Math.sin(this.phase) * dir, c = Math.cos(this.phase) * dir;
    const amp = (0.42 + run * 0.52) * moving, bend = (0.55 + run * 1.05) * moving;
    p[IDX.hips + 1] = this.hipYaw;
    p[IDX.spine + 1] = -this.hipYaw * 0.55 + s * 0.09 * moving;
    p[IDX.chest + 1] = -this.hipYaw * 0.45 + s * 0.1 * moving;
    p[IDX.thR] += -s * amp - run * 0.12; p[IDX.thL] += s * amp - run * 0.12;
    p[IDX.knR] += Math.max(0, c * 0.9 + 0.25) * bend; p[IDX.knL] += Math.max(0, -c * 0.9 + 0.25) * bend;
    p[IDX.ftR] = s * 0.35 * moving; p[IDX.ftL] = -s * 0.35 * moving;
    const swing = (0.45 - run * 0.15) * moving;
    p[IDX.shR] += s * swing * 0.7 + run * 0.62; p[IDX.shL] += -s * swing + run * 0.35;
    p[IDX.elR] -= run * 0.1; p[IDX.elL] -= run * 0.45 + 0.1 * moving;
    p[IDX.haR] += run * 0.55;
    this.lean = damp(this.lean, run * 0.2 * dir, 7, dt);
    p[IDX.spine] += this.lean; p[IDX.chest] += this.lean * 0.7; p[IDX.head] -= this.lean * 1.2;
    p[HY] = -Math.abs(c) * 0.035 * moving - run * 0.03;
    this.side = damp(this.side, moving > 0 ? -m.dirX * run * 0.08 : 0, 6, dt);
    p[IDX.body + 2] = this.side;

    const br = Math.sin(this.time * 1.7) * (1 - moving);
    p[IDX.chest] += br * 0.022; p[IDX.shR + 2] -= br * 0.015; p[IDX.shL + 2] += br * 0.015; p[HY] += br * 0.006;
    if (m.combat && moving < 0.9) {
      const k = 1 - moving;
      p[IDX.thR] -= 0.35 * k; p[IDX.knR] += 0.5 * k; p[IDX.thL] += 0.12 * k; p[IDX.knL] += 0.3 * k; p[HY] -= 0.07 * k;
      p[IDX.chest + 1] -= 0.25 * k; p[IDX.head + 1] += 0.22 * k; p[IDX.shR] -= 0.5 * k; p[IDX.elR] -= 0.6 * k; p[IDX.haR] -= 0.25 * k; p[IDX.shL] -= 0.4 * k; p[IDX.elL] -= 0.7 * k;
    }
    this.airW = damp(this.airW, m.grounded ? 0 : 1, 12, dt);
    if (this.airW > 0.01) {
      const up = clamp01(m.vy / 6 + 0.4), k = this.airW;
      const air: [number, number][] = [[IDX.thR, -1.0 * up - 0.3], [IDX.knR, 1.2 * up + 0.3], [IDX.thL, 0.35], [IDX.knL, 0.75], [IDX.shR, 0.3], [IDX.shR + 2, -0.95], [IDX.shL, 0.1], [IDX.shL + 2, 1.05], [IDX.elR, -0.2], [IDX.elL, -0.25]];
      for (const [i, v] of air) p[i] += (v - p[i]) * k;
    }
    this.guardW = damp(this.guardW, m.guard ? 1 : 0, 18, dt);
    if (this.guardW > 0.01) {
      for (let i = IDX.spine; i < IDX.thR; i++) p[i] += (GUARD_POSE[i] - p[i]) * this.guardW;
      const k = this.guardW * (1 - moving);
      for (let i = IDX.thR; i < HY; i++) p[i] += (GUARD_POSE[i] - p[i]) * k;
      p[HY] += (GUARD_POSE[HY] - p[HY]) * k;
    }
  }

  private applyPose(): void {
    const p = this.pose;
    for (const j of JOINTS) { const i = IDX[j]; this.joints[j].rotation.set(p[i], p[i + 1], p[i + 2]); }
    this.joints.hips.position.y = HIP_Y + p[HY];
    this.joints.body.position.y = p[BY];
  }

  private updateSkirt(speed: number, vy: number): void {
    const sk = this.skirt;
    if (!sk) return;
    const { cols, rows, lag } = sk, s = this.style, p = this.pose;
    const pos = sk.mesh.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array;
    const leg = (th: number, kn: number): [number, number] => {
      const q = p[th], k = p[kn];
      return [-Math.sin(q) * 0.44, -Math.sin(q) * 0.44 - Math.sin(q + k) * 0.4];
    };
    const R = leg(IDX.thR, IDX.knR), L = leg(IDX.thL, IDX.knL);
    const flare = 0.17 + clamp01(-vy / 8) * 0.22 + clamp01(speed / 9) * 0.06;
    const drop = Math.max(0, -p[HY]);
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1), v2 = v * v;
      for (let k = 0; k <= cols; k++) {
        // Xẻ tà ở mặt trước-trái
        const ang = 0.32 + (k / cols) * (TAU - 0.1);
        const sx = Math.sin(ang), cz = Math.cos(ang);
        const fold = Math.sin(ang * 9) * 0.016 * v + Math.sin(ang * 5 + this.time * (2 + speed)) * 0.014 * v * (1 + speed * 0.12);
        const rad = 0.142 * s.bulk + (flare + drop * 0.35) * v + fold;
        const wr = smoothstep(0.35, -0.35, sx), wl = 1 - wr;
        const lz = v < 0.6 ? (R[0] * wr + L[0] * wl) * (v / 0.6) : (R[0] * wr + L[0] * wl) + ((R[1] - R[0]) * wr + (L[1] - L[0]) * wl) * ((v - 0.6) / 0.4) * 0.8;
        // Mặt trước bị đùi đẩy tới, mặt sau chỉ bị kéo nhẹ
        const push = lz > 0 ? 0.55 + 0.45 * cz : 0.55 - 0.45 * cz;
        const i = (r * (cols + 1) + k) * 3;
        a[i] = sx * rad + lag.x * 0.022 * v2;
        a[i + 1] = 0.06 - v * s.skirtLength + Math.abs(lz) * 0.18 * v + drop * v * 0.72 + Math.abs(lag.y) * 0.012 * v2;
        a[i + 2] = cz * rad * 0.86 + lz * push + lag.y * 0.03 * v2;
      }
    }
    pos.needsUpdate = true;
    sk.mesh.geometry.computeVertexNormals();
  }

  /** Mô phỏng vải sau khi đã cập nhật ma trận thế giới. */
  updateCloth(dt: number, x: number, y: number, z: number): void {
    const s = this.style.scale;
    for (const c of this.cloths) c.update(dt, x, z, y, 0.24 * s * this.style.bulk, y + 1.45 * s);
  }
  /** Dời lưới vải theo phần nội suy giữa hai tick để không lệch khỏi thân. */
  offsetCloth(dx: number, dy: number, dz: number): void {
    for (const c of this.cloths) c.mesh.position.set(dx, dy, dz);
  }
  addTo(scene: THREE.Object3D): void {
    scene.add(this.root);
    for (const c of this.cloths) scene.add(c.mesh);
  }
  setVisible(v: boolean): void {
    this.root.visible = v;
    for (const c of this.cloths) c.mesh.visible = v;
  }
  dispose(): void {
    const mats = new Set<THREE.Material>();
    const kill = (m: THREE.Mesh): void => {
      m.geometry.dispose();
      mats.add(m.material as THREE.Material);
      if (m.customDepthMaterial) mats.add(m.customDepthMaterial);
    };
    this.bodyMeshes.forEach(kill);
    for (const c of this.cloths) { kill(c.mesh); c.mesh.removeFromParent(); }
    for (const m of mats) m.dispose();
    this.root.removeFromParent();
  }
}
