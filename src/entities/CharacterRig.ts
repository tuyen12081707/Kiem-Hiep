import * as THREE from 'three';
import { clamp, clamp01, damp, dampAngle, smoothstep, TAU, wrapAngle } from '../core/math';
import type { ClipName } from '../core/types';
import { depthFor, pbr, type Dye } from '../engine/materials';
import type { FaceKey } from './Avatar';
import { characterModel, hasModel, isHero, JOINT_PARENT, SLEEVES, type CharacterModel, type ModelId, type Piece, type Region } from './CharacterModels';
import { Cloth } from './Cloth';
import { faceTexture, paintFace, type FaceLook } from './facePaint';
import { brocade, REGALIA, regaliaPieces } from './regalia';
import { attire, jian, tassel } from './attire';
import { trinket, type Mover, type Trinket } from './trinkets';
import { at, merge, type Part } from './parts';
import { CLIPS, GUARD, JOINTS, POSE_SIZE, STAND, type ClipKey, type JointName, type PoseKey } from './clips';

/** held: vũ khí đã liền trong mẫu. */
export type WeaponKind = 'held' | 'staff' | 'fan' | 'knives' | 'jian' | 'sword' | 'saber' | 'bow' | 'yumi' | 'daggers' | 'gauntlets' | 'demonSword' | 'spear' | 'lance' | 'scythe' | 'greatsword';
export interface RigStyle {
  model: ModelId;
  /** Các phần tùy chọn trong GLB cần bật, ví dụ 'hair:topknot', 'gear:hat'. */
  parts: string[];
  scale: number;
  palette: Partial<Record<Region, number>>;
  look: Partial<FaceLook>;
  morph: Partial<Record<FaceKey, number>>;
  cape: number | null;
  capeLength: number;
  capeWidth: number;
  ribbon: number | null;
  skirtLength: number;
  weapon: WeaponKind;
  glow: number;
  glowPower: number;
  rim: number;
  eyeGlow: number | null;
  /** Bộ pháp y dựng bằng code, 0 là không mặc. */
  regalia?: number;
  /** Màu nhuộm mẫu làm sẵn: vải nền và viền. Thiếu thì giữ màu gốc. */
  dye?: Dye;
  /** Phủ một màu lên cả thân mẫu, cho loại dùng chung mẫu với loại khác. */ tint?: number;
  /** Phụ kiện theo đường tu cho mẫu làm sẵn, 0 là không đeo. */
  attire?: number;
  /** Món riêng của nhân vật, xem trinkets.ts. */ trinkets?: readonly Trinket[];
  /** Màu lông cánh và lòng cờ, thiếu thì theo màu tóc. */ plume?: number;
  /** Lưới riêng, hủy cùng nhân vật: kiểu dáng dựng mới mỗi lần nên không dùng chung được. */ own?: boolean;
  /** Tầm đánh cố định, để kiếm to nhỏ khác nhau mà không ai lợi hơn. */ reach?: number;
}
export interface Locomotion {
  speed: number;
  /** Hướng di chuyển trong hệ của nhân vật (x: trái dương, z: trước dương). */
  dirX: number; dirZ: number;
  grounded: boolean; vy: number; guard: boolean; combat: boolean;
}

const IDX = Object.fromEntries(JOINTS.map((j, i) => [j, i * 3])) as Record<JointName, number>;
const FOOT = new THREE.Vector3(), HIP = new THREE.Vector3(), AIM = new THREE.Vector3(), LEG = new THREE.Vector3(), AXIS = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), SIDES = ['R', 'L'] as const;
/** Những tư thế chân không đặt trên đất: không dò mặt đất dưới từng bàn chân. */
const OFF_FEET = new Set<ClipName | null>(['death', 'meditate', 'levitate', 'ride', 'backflip', 'plunge']);
const HY = JOINTS.length * 3, BY = HY + 1;
/** Các trục có thể quay trọn vòng (xoay người, lộn ngược). */
const WRAPPED = [IDX.body + 1, IDX.hips];
const EASE = {
  in: (t: number): number => t * t,
  out: (t: number): number => 1 - (1 - t) * (1 - t),
  io: (t: number): number => t * t * (3 - 2 * t),
};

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
const IDENTITY = new THREE.Matrix4();
const SLEEVE_Q = new THREE.Quaternion(), SLEEVE_D = new THREE.Vector3();
const GUARD_POSE = new Float32Array(POSE_SIZE);
writePose(GUARD, GUARD_POSE);
const STAND_POSE = new Float32Array(POSE_SIZE);
writePose(STAND, STAND_POSE);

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

const DEFAULT_PALETTE: Record<Region, number> = {
  whole: 0xffffff, skin: 0xffffff, eye: 0x3a2416, hair: 0x100d0e, robe: 0x2f5f58, robe2: 0x16312e, inner: 0xe9e2d0, trim: 0xc9a558, leather: 0x35251a, sole: 0x1a1410, straw: 0xc2a262, straw2: 0x7d6437, metal: 0xb9a27a, gem: 0x2fd49a, horn: 0x1d0a0c,
};
/** Góc của từng cột tà áo: hai mép xẻ có thêm cột sát nhau để giữ viền thẳng. */
const skirtAngle = (k: number, cols: number): number => 0.32 + (k === 0 ? 0 : k === cols ? 1 : k === 1 ? 0.012 : k === cols - 1 ? 0.988 : 0.016 + ((k - 2) / (cols - 4)) * 0.968) * (TAU - 0.04);
const HIPS = new THREE.Vector3(), NECK = new THREE.Vector3();
type MatKind = 'whole' | 'cloth' | 'skin' | 'hair' | 'metal' | 'eye' | 'gem';
const KIND: Record<Region, MatKind> = { whole: 'whole', skin: 'skin', eye: 'eye', hair: 'hair', robe: 'cloth', robe2: 'cloth', inner: 'cloth', trim: 'cloth', leather: 'cloth', sole: 'cloth', straw: 'cloth', straw2: 'cloth', metal: 'metal', gem: 'gem', horn: 'cloth' };

function writePositions(pieces: Piece[], pos: Float32Array, morph: RigStyle['morph']): void {
  let o = 0;
  for (const p of pieces) {
    pos.set(p.position, o);
    for (const [key, w] of Object.entries(morph) as [FaceKey, number][]) {
      const d = p.morphs[key];
      if (d && w) for (let i = 0; i < d.length; i++) pos[o + i] += d[i] * w;
    }
    o += p.position.length;
  }
}
/** Gộp các mảnh cùng loại vật liệu thành một lưới có xương; tô màu theo bảng màu và AO nướng từ Blender. */
function assemble(pieces: Piece[], s: RigStyle): THREE.BufferGeometry {
  const n = pieces.reduce((a, p) => a + p.count, 0), ni = pieces.reduce((a, p) => a + p.index.length, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), idx = new Uint32Array(ni);
  const c = new THREE.Color();
  let v = 0, k = 0;
  for (const p of pieces) {
    nor.set(p.normal, v * 3); uv.set(p.uv, v * 2); si.set(p.skinIndex, v * 4); sw.set(p.skinWeight, v * 4);
    // Da và mắt lấy màu từ texture/uniform nên ở đây chỉ giữ AO
    if (p.region === 'skin' || p.region === 'eye') c.setRGB(1, 1, 1); else c.set(s.palette[p.region] ?? DEFAULT_PALETTE[p.region]);
    const soft = p.region === 'skin' ? 0.55 : p.region === 'eye' ? 0 : 1, mask = p.region === 'whole';
    for (let i = 0; i < p.count; i++) { const a = mask ? p.ao[i] : p.region === 'skin' && p.ao[i] < 0.02 ? 0.08 : 1 - (1 - p.ao[i] ** 1.5) * soft, o = (v + i) * 3; col[o] = c.r * a; col[o + 1] = c.g * a; col[o + 2] = c.b * a; }
    for (let i = 0; i < p.index.length; i++) idx[k + i] = p.index[i] + v;
    v += p.count; k += p.index.length;
  }
  writePositions(pieces, pos, s.morph);
  const g = new THREE.BufferGeometry();
  g.userData.pieces = pieces;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
/** Kẻ địch cùng loại dùng chung lưới và texture mặt; người chơi có bản riêng vì avatar tùy chỉnh. */
interface Shared { geo: Map<MatKind, THREE.BufferGeometry>; face: THREE.Texture | null }
const SHARED = new Map<RigStyle, Shared>();
function build(s: RigStyle, model: CharacterModel): Shared {
  const by = new Map<MatKind, Piece[]>();
  for (const p of [...model.pieces, ...(s.regalia ? regaliaPieces(s.regalia, s.model, model, s.parts.includes('gear:hat')) : [])]) if (p.part === 'base' || s.parts.includes(p.part)) { const k = KIND[p.region]; const l = by.get(k); if (l) l.push(p); else by.set(k, [p]); }
  const look: FaceLook = { skin: 0xeec8a8, hair: s.palette.hair ?? DEFAULT_PALETTE.hair, lip: 0xb5665a, brow: 1, mark: 0, beard: 0, lash: s.model === 'hero_f' || s.model === 'assassin' ? 1 : 0.35, ...s.look };
  return { geo: new Map([...by].map(([k, l]) => [k, assemble(l, s)])), face: model.face && faceTexture(paintFace(model.face, look, isHero(s.model) ? 2048 : 1024)) };
}

/** Mẫu đã đeo sẵn vỏ kiếm bên hông. */
const SCABBARD: readonly ModelId[] = ['ready_samurai', 'ready_ronin', 'ready_musha'];
/** Nhân vật dựng từ Blender: lưới có xương theo bộ khớp của clips.ts, tà áo theo chân, áo choàng vải, vũ khí phát sáng. */
export class CharacterRig {
  readonly root = new THREE.Group();
  readonly joints = {} as Record<JointName, THREE.Bone>;
  readonly model: CharacterModel;
  private readonly skeleton: THREE.Skeleton;
  private readonly grips = {} as Record<'R' | 'L', THREE.Group>;
  private readonly owned = new Set<THREE.BufferGeometry | THREE.Texture>();
  readonly dissolve = { value: 0 };
  readonly flash = { value: new THREE.Color(0, 0, 0) };
  readonly bodyMeshes: THREE.Mesh[] = [];
  readonly bladeMaterial: THREE.MeshStandardMaterial;
  readonly cloths: Cloth[] = [];
  readonly weaponLength: number;
  /** Ống tay của mẫu làm sẵn, xoay quanh cẳng tay để luôn rủ xuống. */
  private halo: THREE.Object3D | null = null;
  private haloSpin = false;
  private readonly movers: Mover[] = [];
  private readonly sleeves: { bone: THREE.Bone; hand: 'R' | 'L'; rest: number; at: number }[] = [];
  onFootstep: (side: number, speed: number) => void = () => {};

  private readonly pose = new Float32Array(POSE_SIZE);
  private readonly prev = new Float32Array(POSE_SIZE);
  private readonly from = new Float32Array(POSE_SIZE);
  private readonly target = new Float32Array(POSE_SIZE);
  private readonly shown = new Float32Array(POSE_SIZE);
  private clip: ClipName | null = null;
  get current(): ClipName | null { return this.clip; }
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
  /** 0..1: đang ngồi thiền lơ lửng, tà áo phủ qua gối rồi buông thẳng. */
  private zenW = 0;
  private step = 0;
  private readonly skirt: { mesh: THREE.Mesh; cols: number; rows: number; lag: THREE.Vector2 } | null = null;
  private readonly baseGlow: number;
  private glowBoost = 0;

  constructor(readonly style: RigStyle) {
    const s = style, dis = { dissolve: this.dissolve, flash: this.flash, nearFade: true };
    const rich = s.regalia ? REGALIA[s.regalia] : null, dye = { robe: s.palette.robe ?? 0, robe2: s.palette.robe2 ?? 0, trim: s.palette.trim ?? 0, inner: s.palette.inner ?? 0 };
    const sewn = (cape: boolean): THREE.CanvasTexture => { const t = brocade(cape && s.cape !== null ? { ...dye, robe2: s.cape } : dye, rich?.motif ?? 'cloud', cape); this.owned.add(t); return t; };
    const cloth = pbr({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }, { surface: 'cloth', rim: s.rim, rimPower: 3.2, ...dis });
    const metal = pbr({ vertexColors: true, roughness: 0.32, metalness: 0.85, side: THREE.DoubleSide }, { surface: 'metal', rim: s.rim, ...dis });
    const depth = depthFor(dis);
    this.bladeMaterial = pbr({ color: 0xdfeee9, roughness: 0.18, metalness: 0.9, emissive: s.glow, emissiveIntensity: s.glowPower }, dis);
    this.baseGlow = s.glowPower;

    const model = this.model = characterModel(s.model);
    for (const name of JOINTS) {
      const j = new THREE.Bone(), p = JOINT_PARENT[name];
      j.name = name;
      j.position.copy(model.local[name]);
      j.rotation.order = name.startsWith('sh') || name.startsWith('kn') ? 'YXZ' : 'XYZ';
      (p ? this.joints[p] : this.root).add(j);
      this.joints[name] = j;
    }
    const bones = JOINTS.map((n) => this.joints[n]);
    if (model.ready) for (const n of SLEEVES) { const b = new THREE.Bone(), h = n === 'slR' ? 'R' : 'L'; b.name = n; this.joints[`el${h}`].add(b); bones.push(b); this.sleeves.push({ bone: b, hand: h, rest: Math.atan2(model.ready.hang[h].x, model.ready.hang[h].z), at: 0 }); }
    this.skeleton = new THREE.Skeleton(bones, model.inverses);
    for (const h of ['R', 'L'] as const) {
      const g = this.grips[h] = new THREE.Group();
      g.position.copy(model.grip[h]).y += 0.055;
      this.joints[h === 'R' ? 'haR' : 'haL'].add(g);
    }
    const add = (joint: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.customDepthMaterial = depth;
      joint.add(m);
      this.bodyMeshes.push(m);
      this.owned.add(geo);
      return m;
    };
    let shared = SHARED.get(s);
    if (!shared) {
      shared = build(s, model);
      if (s.own || isHero(s.model) || !hasModel(s.model)) { for (const g of shared.geo.values()) this.owned.add(g); if (shared.face) this.owned.add(shared.face); } else SHARED.set(s, shared);
    }
    const mats: Record<MatKind, THREE.Material> = {
      whole: pbr(model.ready ? { color: s.tint ?? 0xffffff, vertexColors: true, map: model.ready.map, normalMap: model.ready.normalMap, roughnessMap: model.ready.roughnessMap, roughness: 1, metalness: 0, side: THREE.DoubleSide } : {}, { surface: 'garb', dye: s.dye, rim: s.rim, rimPower: 3.4, ...dis }),
      cloth, metal, skin: pbr({ vertexColors: true, map: shared.face, roughness: 0.6 }, { surface: 'skin', rim: s.rim, rimPower: 3.6, ...dis }),
      hair: pbr({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, alphaToCoverage: true }, { surface: 'hair', rim: 0x0b0d10, rimPower: 3, ...dis }),
      eye: s.eyeGlow === null ? pbr({ color: s.palette.eye ?? DEFAULT_PALETTE.eye, roughness: 0.12 }, { surface: 'eye', ...dis }) : pbr({ color: 0x000000, emissive: s.eyeGlow, emissiveIntensity: 3.2 }, dis),
      gem: pbr({ vertexColors: true, roughness: 0.12, metalness: 0.1, emissive: s.palette.gem ?? DEFAULT_PALETTE.gem, emissiveIntensity: 0.35 }, dis),
    };
    for (const [kind, geo] of shared.geo) {
      const m = new THREE.SkinnedMesh(geo, mats[kind]);
      m.castShadow = m.receiveShadow = true;
      m.customDepthMaterial = depth;
      m.frustumCulled = false;
      this.root.add(m);
      m.bind(this.skeleton, IDENTITY);
      this.bodyMeshes.push(m);
    }
    for (const k of Object.keys(mats) as MatKind[]) if (!shared.geo.has(k) && k !== 'cloth' && k !== 'metal') mats[k].dispose();

    // Tà áo ôm theo chuyển động của chân
    if (s.skirtLength > 0) {
      const cols = 34, rows = 10, n = (cols + 1) * rows;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx: number[] = [], c0 = new THREE.Color(s.palette.robe ?? 0), c1 = new THREE.Color(s.cape ?? s.palette.robe2 ?? 0), ct = new THREE.Color(s.palette.trim ?? 0), c = new THREE.Color();
      for (let r = 0; r < rows; r++) for (let k = 0; k <= cols; k++) {
        const i = r * (cols + 1) + k;
        c.copy(c0).lerp(c1, (r / rows) ** 2.2 * 0.75).multiplyScalar(1 - 0.3 * (0.5 - 0.5 * Math.sin((0.32 + (k / cols) * TAU) * 11)) * (0.35 + 0.65 * (r / rows)));
        if (r >= rows - 2 || k <= 1 || k >= cols - 1) c.copy(ct);
        if (rich) { c.setScalar(1 - 0.34 * (0.5 - 0.5 * Math.sin((0.32 + (k / cols) * TAU) * 11)) * (0.35 + 0.65 * (r / rows))); uv[i * 2] = k / cols; uv[i * 2 + 1] = r / (rows - 1); }
        c.toArray(col, i * 3);
        if (r < rows - 1 && k < cols) idx.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mesh = add(this.joints.hips, g, rich ? pbr({ vertexColors: true, map: sewn(false), roughness: 0.62, side: THREE.DoubleSide }, { surface: 'cloth', rim: s.rim, rimPower: 3.2, ...dis }) : cloth);
      mesh.frustumCulled = false;
      this.skirt = { mesh, cols, rows, lag: new THREE.Vector2() };
      this.updateSkirt(0, 0);
    }

    this.weaponLength = s.reach ?? 0;
    { const real = this.buildWeapon(add, metal, cloth, depth); if (!s.reach) this.weaponLength = real; }
    if (model.ready && s.trinkets?.length) {
      const accent = s.palette.trim ?? 0xc9a558, opts = { rim: s.rim, ...dis }, lit = pbr({ color: accent, vertexColors: true, roughness: 0.35, emissive: accent, emissiveIntensity: 0.8, side: THREE.DoubleSide }, opts), plain = pbr({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }, opts), used = new Set<THREE.Material>();
      const put = (j: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { used.add(m); return add(j, g, m); };
      for (const t of s.trinkets) this.movers.push(...trinket(t, { model, joints: this.joints, add: put, metal, plain, glow: lit, accent, gold: s.palette.metal ?? 0xc8b07a, hair: s.dye?.hair ?? s.palette.hair ?? 0x1c1a20, plume: s.plume ?? s.dye?.hair ?? 0x1c1a20 }));
      for (const m of [lit, plain]) if (!used.has(m)) m.dispose();
    }
    if (model.ready && s.attire) {
      const accent = s.palette.trim ?? 0xc9a558, opts = { rim: s.rim, ...dis };
      const lit = pbr({ color: accent, vertexColors: true, roughness: 0.35, emissive: accent, emissiveIntensity: 0.9, side: THREE.DoubleSide }, opts), plain = pbr({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }, opts);
      const worn = attire({ kind: s.attire, model, joints: this.joints, add, metal, plain, glow: lit, accent, gold: s.palette.metal ?? 0xc8b07a, sheath: SCABBARD.includes(s.model) ? 'none' : (s.weapon ?? 'jian') === 'jian' ? 'empty' : 'full' });
      this.halo = worn.float; this.haloSpin = s.attire === 3;
      this.cloths.push(tassel(accent, 0.2, this.joints.hips, worn.hang, depth, opts));
      if (s.attire < 3) lit.dispose();
      if (s.attire === 1 || s.attire === 5) plain.dispose();
    }

    const up = model.bind.shL.y - model.bind.chest.y, w = model.waist, back = -(w[2] + 0.02), hy = model.headY - model.bind.head.y;
    if (s.cape !== null) {
      const m = pbr({ ...(rich ? { map: sewn(true) } : { color: s.cape }), roughness: 0.85, side: THREE.DoubleSide }, { surface: 'plain', rim: s.rim, rimPower: 2.6, ...dis });
      this.cloths.push(new Cloth({ cols: 9, rows: 12, topWidth: 0.36 * s.capeWidth, bottomWidth: 0.86 * s.capeWidth, length: s.capeLength, stiffness: 0.55, gravity: 9 }, m, depth, this.joints.chest, new THREE.Vector3(0, up + (rich ? 0.015 : 0.03), back - (rich ? 0.045 : 0.012))));
    }
    if (rich?.streamers) {
      const m = pbr({ color: new THREE.Color(s.ribbon ?? s.palette.trim ?? 0xffffff).lerp(new THREE.Color(0xffffff), 0.45), roughness: 0.5, side: THREE.DoubleSide }, { rim: s.rim, ...dis });
      for (const sx of [-1, 1]) this.cloths.push(new Cloth({ cols: 3, rows: 13, topWidth: 0.05, bottomWidth: 0.15, length: 1.12, stiffness: 0.9, gravity: 6.5 }, m, depth, this.joints.chest, new THREE.Vector3(sx * 0.2, up + 0.02, back + 0.03)));
    }
    if (s.ribbon !== null) {
      const m = pbr({ color: s.ribbon, roughness: 0.6, side: THREE.DoubleSide }, { rim: s.rim, ...dis });
      this.cloths.push(new Cloth({ cols: 2, rows: 11, topWidth: 0.03, bottomWidth: 0.055, length: 0.62, stiffness: 1, gravity: 9.5 }, m, depth, this.joints.head, new THREE.Vector3(0, hy + 0.10, -0.12)));
    }

    this.root.scale.setScalar(s.scale);
    this.pose.set(STAND_POSE);
    this.applyPose();
  }

  /** Đã cất vũ khí, để thay mẫu tới muộn thì vẫn cất. */ bare = false;
  /** Cất kiếm đi, cho người không cầm vũ khí. */
  unarm(): void { this.bare = true; this.grips.R.visible = this.grips.L.visible = false; for (const c of this.cloths) if (c.hangsFrom(this.grips.R)) c.mesh.visible = false; }
  private buildWeapon(add: (j: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh, metal: THREE.Material, cloth: THREE.Material, depth: THREE.Material): number {
    const s = this.style, y = -0.055, { R, L } = this.grips, trim = s.palette.trim ?? 0xc9a558;
    const hilt = (len: number, guard: number): Part[] => [
      [at(new THREE.CylinderGeometry(0.014, 0.014, len, 8), 0, y, 0, Math.PI / 2), 0x2b1a12],
      [at(new THREE.SphereGeometry(0.022, 10, 8), 0, y, -len / 2), trim],
      [at(new THREE.BoxGeometry(0.022, guard, 0.03), 0, y, len / 2), trim],
    ];
    switch (s.weapon === 'held' && !hasModel(s.model) ? 'jian' : s.weapon) {
      case 'held': return 1.1;
      case 'staff': {
        const wood = s.palette.metal ?? 0x5a3a22;
        add(R, merge([[at(new THREE.CylinderGeometry(0.013, 0.016, 1.5, 8), 0, y, 0, Math.PI / 2), 0x3a2620], ...[-0.72, -0.1, 0.1, 0.66].map((z): Part => [at(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 10), 0, y, z, Math.PI / 2), wood]), [at(new THREE.TorusGeometry(0.085, 0.011, 8, 28, 4.9), 0, y, 0.85, 0, Math.PI / 2), wood]]), metal);
        add(R, at(new THREE.OctahedronGeometry(0.042, 1), 0, y, 0.85), this.bladeMaterial);
        return 1.1;
      }
      case 'fan': {
        // Quạt xếp mở: nan thép, mép quạt là lưỡi mỏng
        const ribs: Part[] = [], n = 11, span = 2.1;
        for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(0.006, 0.012, 0.3).translate(0, 0, 0.15); g.rotateX((i / (n - 1) - 0.5) * span); ribs.push([g.translate(0, y, 0.02), i === 0 || i === n - 1 ? 0x2a1a14 : trim]); }
        const leaf = new THREE.RingGeometry(0.11, 0.3, 22, 1, -span / 2, span).rotateY(-Math.PI / 2).translate(0, y, 0.02);
        add(R, merge(ribs), metal); add(R, merge([[leaf, s.palette.robe ?? 0xf2e8dc]]), cloth);
        add(R, new THREE.RingGeometry(0.3, 0.325, 22, 1, -span / 2, span).rotateY(-Math.PI / 2).translate(0, y, 0.02), this.bladeMaterial);
        return 0.6;
      }
      case 'knives': {
        // Ba phi đao kẹp giữa các ngón, tay kia giữ một thanh
        for (const [h, list] of [[R, [-0.34, 0, 0.34]], [L, [0]]] as const) for (const a of list) {
          const g = bladeGeometry(0.2, 0.017, 0.004, 0).translate(0, 0, 0.075), t = merge([[at(new THREE.CylinderGeometry(0.007, 0.007, 0.09, 6), 0, 0, 0.03, Math.PI / 2), 0x2b1a12], [at(new THREE.TorusGeometry(0.013, 0.004, 6, 12), 0, 0, -0.025, 0, Math.PI / 2), trim]]);
          add(h, g.rotateX(a).translate(0, y, 0), this.bladeMaterial); add(h, t.rotateX(a).translate(0, y, 0), metal);
        }
        return 0.5;
      }
      case 'jian': {
        const sword = jian(s.palette.metal ?? 0xc8b07a, y);
        this.owned.add(sword.glow);
        Object.assign(this.bladeMaterial, { emissiveMap: sword.glow, roughness: 0.24 }).color.set(0xe9f0f2);
        add(R, merge(sword.hilt), metal); add(R, sword.blade, this.bladeMaterial);
        this.cloths.push(tassel(trim, 0.3, R, new THREE.Vector3(0, y, -0.13), depth, { rim: s.rim, dissolve: this.dissolve, flash: this.flash, nearFade: true }));
        return 1.1;
      }
      case 'sword':
        add(R, merge(hilt(0.22, 0.12)), metal);
        add(R, at(bladeGeometry(0.98, 0.021, 0.0055, 0), 0, y, 0.12), this.bladeMaterial);
        add(R, merge([[at(new THREE.ConeGeometry(0.014, 0.13, 6), 0, y - 0.07, -0.115), trim]]), cloth);
        return 1.1;
      case 'demonSword':
        add(R, merge([...hilt(0.28, 0.2), [at(new THREE.ConeGeometry(0.02, 0.12, 5), 0, y + 0.12, 0.17, 0.7), 0x2a0c0c], [at(new THREE.ConeGeometry(0.02, 0.12, 5), 0, y - 0.12, 0.17, Math.PI - 0.7), 0x2a0c0c]]), metal);
        add(R, at(bladeGeometry(1.28, 0.04, 0.009, 0), 0, y, 0.15), this.bladeMaterial);
        return 1.42;
      case 'greatsword':
        add(R, merge([...hilt(0.34, 0.24), [at(new THREE.CylinderGeometry(0.03, 0.022, 0.1, 6), 0, y, -0.2, Math.PI / 2), 0x2a1c14]]), metal);
        add(R, at(bladeGeometry(1.34, 0.075, 0.014, 0.05), 0, y, 0.18), this.bladeMaterial);
        return 1.5;
      case 'spear':
        add(R, merge([[at(new THREE.CylinderGeometry(0.016, 0.018, 2.1, 8), 0, y, -0.24, Math.PI / 2), 0x3a2018], [at(new THREE.CylinderGeometry(0.026, 0.02, 0.09, 8), 0, y, 0.81, Math.PI / 2), trim], [at(new THREE.ConeGeometry(0.022, 0.1, 6), 0, y, -1.34, -Math.PI / 2), trim]]), metal);
        add(R, at(bladeGeometry(0.44, 0.038, 0.009, 0), 0, y, 0.84), this.bladeMaterial);
        add(R, merge([[at(new THREE.ConeGeometry(0.06, 0.2, 9), 0, y - 0.05, 0.72, 0.35), trim]]), cloth);
        return 1.28;
      case 'lance':
        // Thương của người chơi: tay cầm lùi về sau, mũi vươn xa hơn thương của địch
        add(R, merge([[at(new THREE.CylinderGeometry(0.015, 0.018, 1.95, 8), 0, y, 0.32, Math.PI / 2), 0x4a1c14], [at(new THREE.CylinderGeometry(0.028, 0.02, 0.1, 8), 0, y, 1.29, Math.PI / 2), trim], [at(new THREE.CylinderGeometry(0.021, 0.021, 0.05, 8), 0, y, 0.24, Math.PI / 2), trim], [at(new THREE.ConeGeometry(0.024, 0.12, 6), 0, y, -0.7, -Math.PI / 2), trim]]), metal);
        add(R, at(bladeGeometry(0.46, 0.042, 0.01, 0), 0, y, 1.32), this.bladeMaterial);
        this.cloths.push(tassel(0xc0281c, 0.24, R, new THREE.Vector3(0, y, 1.22), depth, { rim: s.rim, dissolve: this.dissolve, flash: this.flash, nearFade: true }));
        return 1.75;
      case 'scythe':
        add(R, merge([[at(new THREE.CylinderGeometry(0.016, 0.02, 1.9, 8), 0, y, -0.12, Math.PI / 2), 0x241a22], [at(new THREE.SphereGeometry(0.04, 10, 8), 0, y, 0.82), trim], [at(new THREE.ConeGeometry(0.026, 0.14, 6), 0, y, -1.12, -Math.PI / 2), trim]]), metal);
        // Lưỡi cong chìa xuống từ đầu cán
        add(R, at(bladeGeometry(0.86, 0.06, 0.009, 0.3), 0, y, 0.78, Math.PI * 0.44), this.bladeMaterial);
        return 1.12;
      case 'saber':
        add(R, merge(hilt(0.24, 0.11)), metal);
        add(R, at(bladeGeometry(0.82, 0.045, 0.007, 0.13), 0, y, 0.13), this.bladeMaterial);
        add(R, merge([[at(new THREE.ConeGeometry(0.02, 0.18, 6), 0, y - 0.1, -0.12), 0xa02318]]), cloth);
        return 0.95;
      case 'daggers':
        for (const h of [R, L]) {
          add(h, merge(hilt(0.13, 0.07)), metal);
          add(h, at(bladeGeometry(0.46, 0.02, 0.005, 0.03), 0, y, 0.075), this.bladeMaterial);
        }
        return 0.54;
      case 'bow': {
        const arc = new THREE.TorusGeometry(0.55, 0.014, 6, 24, 2.1);
        add(L, merge([
          [at(arc, 0, 0, 0, 0, 0, -1.05).rotateY(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.47, 0.02), 0x4b2a16],
          [at(new THREE.CylinderGeometry(0.002, 0.002, 0.95, 4), 0, 0.195, 0.02, Math.PI / 2), 0xd8cdb0],
        ]), cloth);
        add(this.joints.chest, merge([[at(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 10), 0.04, 0.08, -0.17, 0, 0, 0.5), 0x4b2a16],
          ...[-0.02, 0.01, 0.03].map((d): Part => [at(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 5), 0.0 + d, 0.17, -0.17 + d * 0.5, 0, 0, 0.5), 0xc9b98a])]), cloth);
        return 0.4;
      }
      case 'yumi': {
        // Cung liền trong mẫu, chỉ thêm ống tên
        add(this.joints.chest, merge([[at(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 10), 0.04, 0.08, -0.13, 0, 0, 0.5), 0x4b2a16],
          ...[-0.02, 0.01, 0.03].map((d): Part => [at(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 5), 0.0 + d, 0.17, -0.13 + d * 0.5, 0, 0, 0.5), 0xc9b98a])]), cloth);
        return 0.4;
      }
      case 'gauntlets':
        for (const h of [R, L]) add(h, at(new THREE.TorusGeometry(0.052, 0.012, 8, 22), 0, 0.035, 0, Math.PI / 2), this.bladeMaterial);
        return 0.3;
    }
  }

  /** Đoạn hitbox của vũ khí trong tọa độ thế giới. Gọi sau updateMatrices(). */
  getBlade(hand: 'R' | 'L', base: THREE.Vector3, tip: THREE.Vector3): void {
    const j = this.grips[hand];
    if (this.style.weapon === 'gauntlets' || (this.style.weapon === 'held' && this.weaponLength < 0.5)) { base.set(0, 0.2, 0); tip.set(0, -0.16, 0); }
    else if (this.style.weapon === 'bow') { base.set(0, 0.1, 0); tip.set(0, -0.2, 0); }
    else { base.set(0, -0.055, 0.1); tip.set(0, -0.055, this.weaponLength); }
    base.applyMatrix4(j.matrixWorld);
    tip.applyMatrix4(j.matrixWorld);
  }
  updateMatrices(): void { this.root.updateMatrixWorld(true); }

  /** Phát clip khớp với ba pha của đòn đánh. */
  play(clip: ClipName, windup: number, active: number, recovery: number, blend = 0.07): void {
    this.from.set(this.pose);
    for (const i of WRAPPED) this.from[i] = wrapAngle(this.from[i]);
    this.clip = clip;
    this.t = 0;
    this.frozen = false;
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
    for (const i of WRAPPED) this.from[i] = wrapAngle(this.from[i]);
    this.clip = null;
    this.blendT = 0;
    this.blendDur = blend;
  }
  /** Nhảy thẳng tới pha thu chiêu của clip đang phát. */
  seekRecovery(): void { if (this.clip) this.t = Math.max(this.t, this.w + this.a); }
  get playing(): ClipName | null { return this.clip; }
  /** Nắn lại khuôn mặt theo các thanh trượt mà không dựng lại rig. */
  applyFace(face: RigStyle['morph']): void {
    for (const m of this.bodyMeshes) {
      const list = m.geometry.userData.pieces as Piece[] | undefined;
      if (!list || !this.owned.has(m.geometry)) continue;
      const attr = m.geometry.attributes.position as THREE.BufferAttribute;
      writePositions(list, attr.array as Float32Array, face);
      attr.needsUpdate = true;
    }
  }
  /** Độ cao và độ nghiêng khi đạp kiếm bay. */
  lift = 0;
  bank = 0;
  setGlow(boost: number): void { this.glowBoost = boost; }

  /** Dừng clip ở cuối pha chuẩn bị, để kéo dây cung. */ frozen = false;
  update(dt: number, m: Locomotion): void {
    this.prev.set(this.pose);
    this.time += dt;
    this.t = this.frozen && this.clip ? Math.min(this.t + dt, this.w * 0.98) : this.t + dt;
    if (this.clip && !this.hold && this.t >= this.w + this.a + this.r) this.stop();
    if (this.clip) this.sampleClip(this.clip); else this.locomotion(dt, m);
    if (this.clip === 'levitate') this.target[BY] += Math.sin(this.time * 1.7) * 0.06;
    if (this.clip === 'ride') { this.target[BY] += this.lift + Math.sin(this.time * 2.1) * 0.05; this.target[IDX.body + 2] += this.bank; }
    this.blendT += dt;
    const k = clamp01(this.blendT / this.blendDur), e = k * k * (3 - 2 * k);
    for (let i = 0; i < POSE_SIZE; i++) this.pose[i] = this.from[i] + (this.target[i] - this.from[i]) * e;
    this.applyPose();
    this.hangSleeves(dt);
    for (const m of this.movers) { const t = this.time * 1.5 + m.phase; if (m.spin) m.o.rotation.z = this.time * m.spin; else { m.o.rotation.z = Math.sin(t) * m.sway; m.o.rotation.x = Math.sin(t * 0.73 + 0.6) * m.sway * 0.7; } }
    if (this.halo) { this.halo.position.z = -0.34 + Math.sin(this.time * 1.4) * 0.012; if (this.haloSpin) this.halo.rotation.z = this.time * 0.25; }
    this.zenW = damp(this.zenW, this.clip === 'levitate' ? 1 : 0, this.clip === 'levitate' ? 5 : 14, dt);
    if (this.skirt) {
      const back = this.clip === 'dash' ? -14 : 0;
      this.skirt.lag.x = damp(this.skirt.lag.x, clamp(-m.dirX * m.speed, -9, 9), 8, dt);
      this.skirt.lag.y = damp(this.skirt.lag.y, clamp(-m.dirZ * m.speed + back, -14, 9), 8, dt);
      this.updateSkirt(m.speed, m.vy);
    }
    this.flash.value.multiplyScalar(Math.exp(-14 * dt));
    this.bladeMaterial.emissiveIntensity = damp(this.bladeMaterial.emissiveIntensity, this.baseGlow + this.glowBoost, 12, dt);
  }

  /** Xoay ống tay quanh cẳng tay về phía trọng lực; tay buông thẳng thì ống tay nằm lệch ra sau. */
  private hangSleeves(dt: number): void {
    for (const s of this.sleeves) {
      const j = this.joints, q = SLEEVE_Q.identity();
      for (const n of ['body', 'hips', 'spine', 'chest', `sh${s.hand}`, `el${s.hand}`] as const) q.multiply(j[n].quaternion);
      const d = SLEEVE_D.set(0, -1, -0.4).applyQuaternion(q.invert());
      s.at = dampAngle(s.at, wrapAngle(Math.atan2(d.x, d.z) - s.rest), 16, dt);
      s.bone.rotation.y = s.at;
    }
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

  /** Nội suy tư thế giữa hai tick mô phỏng để tay chân mượt trên màn hình 90 đến 144 Hz. floor: độ cao mặt đất, để từng bàn chân đặt đúng bậc thang và mặt dốc; chỉ là hình, hitbox không đổi. */
  interpolatePose(alpha: number, dt = 0, floor: ((x: number, z: number) => number) | null = null): void {
    const { pose, prev, shown } = this;
    for (let i = 0; i < POSE_SIZE; i++) { const d = pose[i] - prev[i]; shown[i] = Math.abs(d) > 2.6 ? pose[i] : prev[i] + d * alpha; }
    this.applyPose(shown);
    this.footed = damp(this.footed, floor && !OFF_FEET.has(this.clip) ? 1 : 0, 14, dt);
    if (floor && this.footed > 0.02) this.plant(floor, this.footed * clamp01(1 - this.joints.body.position.y / 0.15));
  }
  private footed = 0;
  /** Hông đang hạ bao nhiêu mét so với tư thế của tick mô phỏng, để áo choàng hạ theo vai. */
  private sag = 0;
  private applyPose(p = this.pose): void {
    this.sag = 0;
    for (const j of JOINTS) { const i = IDX[j]; this.joints[j].rotation.set(p[i], p[i + 1], p[i + 2]); }
    this.joints.hips.position.y = this.model.hipY + p[HY];
    this.joints.body.position.y = p[BY];
    this.joints.hips.position.y += this.sunk();
    for (const s of SIDES) this.level(s);
  }
  /** Cổ chân bên s trong hệ của rig; q nhận hướng của cẳng chân. */
  private ankle(s: 'R' | 'L', q: THREE.Quaternion): THREE.Vector3 {
    const { joints, model } = this, v = FOOT.copy(model.local[`ft${s}`]);
    q.identity();
    for (const j of [`kn${s}`, `th${s}`, 'hips', 'body'] as const) { v.applyQuaternion(joints[j].quaternion).add(joints[j].position); q.premultiply(joints[j].quaternion); }
    return v;
  }
  /** Bẻ cổ chân cho mũi và gót giày không cắm xuống đất: cổ chân càng thấp thì bàn chân càng phải nằm ngang. Góc chặn đổi liên tục theo độ cao, kể cả lúc bàn chân chúc thẳng đứng, nên không giật. */
  private level(s: 'R' | 'L'): void {
    const v = this.ankle(s, Q0), ft = this.joints[`ft${s}`], sole = this.model.sole[s];
    for (const t of [-1, 1]) {
      const r = LEG.copy(t < 0 ? sole.toe : sole.heel).applyQuaternion(ft.quaternion).applyQuaternion(Q0), a = AXIS.copy(X).applyQuaternion(Q0), k = (a.z * r.x - a.x * r.z) * t, c = a.y * a.dot(r), y = v.y + c, h = Math.hypot(r.y - c, k); if (h < 0.02) continue;
      // e: độ dốc từ cổ chân tới mũi (hoặc gót), −90 độ là chúc thẳng xuống, quá nữa là gập ngược ra sau
      const e = Math.atan2(r.y - c, k), now = e > 2.4 ? e - TAU : e, least = y < h ? -Math.asin(Math.max(-1, y / h)) : -Math.PI / 2 - (y - h) * 10;
      if (now < least) ft.quaternion.premultiply(Q1.setFromAxisAngle(X, (least - now) * t));
    }
  }
  /** Mặt đất dưới hai chân cao thấp khác nhau: hạ hông theo chân trụ phía thấp, co gối chân phía cao. */
  private plant(floor: (x: number, z: number) => number, k: number): void {
    const { joints, model, root } = this, size = this.style.scale, c = Math.cos(root.rotation.y), n = Math.sin(root.rotation.y), up = { R: 0, L: 0 };
    let drop = 0;
    for (const s of SIDES) {
      const v = this.ankle(s, Q0), high = v.y + model.sole[s].toe.y, m = LEG.copy(model.sole[s].toe).add(model.sole[s].heel).multiplyScalar(0.5).applyQuaternion(joints[`ft${s}`].quaternion).applyQuaternion(Q0).add(v);
      up[s] = clamp((floor(root.position.x + (m.x * c + m.z * n) * size, root.position.z + (m.z * c - m.x * n) * size) - root.position.y) / size, -0.4, 0.45) * k;
      drop = Math.min(drop, up[s] * clamp01(1 - high / 0.12));
    }
    if (drop > -0.004 && up.R < 0.004 && up.L < 0.004) return;
    joints.hips.position.y += drop; this.sag = drop * size;
    for (const s of SIDES) {
      const lift = up[s] - drop; if (lift < 0.004) continue;
      const th = joints[`th${s}`], kn = joints[`kn${s}`], ft = joints[`ft${s}`], a = model.thigh, b = model.shin, v = this.ankle(s, Q0);
      Q0.multiply(ft.quaternion); // hướng bàn chân phải giữ nguyên
      Q1.copy(joints.body.quaternion).multiply(joints.hips.quaternion);
      const o = HIP.copy(th.position).applyQuaternion(joints.hips.quaternion).add(joints.hips.position).applyQuaternion(joints.body.quaternion).add(joints.body.position), t = AIM.copy(v).sub(o); t.y += lift;
      const d = clamp(t.length(), (a + b) * 0.4, a + b - 0.002);
      kn.rotation.x = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      Q2.copy(Q1).invert(); t.applyQuaternion(Q2).normalize();
      const now = LEG.copy(model.local[`ft${s}`]).applyQuaternion(kn.quaternion).add(kn.position).applyQuaternion(th.quaternion).normalize();
      th.quaternion.premultiply(Q2.setFromUnitVectors(now, t));
      ft.quaternion.copy(Q1.multiply(th.quaternion).multiply(kn.quaternion).invert()).multiply(Q0);
    }
  }
  /** Bàn chân thấp nhất đang lún dưới mặt đất bao nhiêu. Thế tấn đặt góc chân bằng tay nên hông phải nhấc lên cho vừa. */
  private sunk(): number {
    let low = 0;
    for (const s of SIDES) low = Math.max(low, -this.model.sole[s].toe.y - this.ankle(s, Q0).y);
    return low;
  }

  private updateSkirt(speed: number, vy: number): void {
    const sk = this.skirt;
    if (!sk) return;
    const { cols, rows, lag } = sk, s = this.style, p = this.pose, { thigh, shin, waist } = this.model, hz = this.model.bind.hips.z;
    const pos = sk.mesh.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array;
    const leg = (th: number, kn: number): [number, number] => {
      const q = p[th], k = p[kn];
      return [-Math.sin(q) * thigh, -Math.sin(q) * thigh - Math.sin(q + k) * (shin - 0.04)];
    };
    const R = leg(IDX.thR, IDX.knR), L = leg(IDX.thL, IDX.knL);
    const flare = 0.095 + clamp01(-vy / 8) * 0.22 + clamp01(speed / 9) * 0.09;
    const drop = Math.max(0, -p[HY]), hipRoom = 0.008 + Math.max(0, waist[0] - 0.15) * 0.3, hero = isHero(s.model);
    for (let r = 0; r < rows; r++) {
      const v = r === rows - 1 ? 1 : r === rows - 2 ? 0.955 : (r / (rows - 3)) * 0.945, v2 = v * v;
      for (let k = 0; k <= cols; k++) {
        // Xẻ tà ở mặt trước-trái
        const ang = skirtAngle(k, cols);
        const sx = Math.sin(ang), cz = Math.cos(ang);
        const fold = Math.sin(ang * 11) * 0.02 * v + Math.sin(ang * 5 + this.time * (2 + speed)) * 0.014 * v * (1 + speed * 0.12);
        // Áo nhân vật chính: phủ vừa hông rồi rủ suôn, chỉ xòe ở gấu
        const rad = hero ? 0.006 + 0.034 * smoothstep(0, 0.2, v) * (0.35 + 0.65 * sx * sx) + (flare - 0.03 + drop * 0.35) * v ** 1.7 + fold * v : 0.006 + (flare + drop * 0.35) * v + fold + hipRoom * Math.sin(Math.min(1, v * 1.5) * Math.PI) * sx * sx;
        const wr = smoothstep(0.35, -0.35, sx), wl = 1 - wr;
        const lz = v < 0.6 ? (R[0] * wr + L[0] * wl) * (v / 0.6) : (R[0] * wr + L[0] * wl) + ((R[1] - R[0]) * wr + (L[1] - L[0]) * wl) * ((v - 0.6) / 0.4) * 0.8;
        // Mặt trước bị đùi đẩy tới, mặt sau chỉ bị kéo nhẹ
        const push = lz > 0 ? 0.74 + 0.5 * cz : 0.55 - 0.45 * cz;
        // Chỗ đầu gối gập nhô ra xa hơn đường thẳng từ hông xuống
        const knee = Math.max(0, lz) * 0.34 * Math.exp(-(((v - 0.6) / 0.2) ** 2)) * Math.max(0, cz + 0.25);
        const i = (r * (cols + 1) + k) * 3;
        a[i] = sx * (waist[0] + rad) + lag.x * 0.022 * v2;
        a[i + 1] = waist[3] - v * s.skirtLength + Math.abs(lz) * 0.18 * v + drop * v * 0.72 + Math.abs(lag.y) * 0.012 * v2;
        a[i + 2] = -hz + cz * ((cz > 0 ? waist[1] : waist[2]) + rad * 0.9) + lz * push + knee + lag.y * 0.03 * v2;
      }
    }
    if (this.zenW > 0.01) this.sitSkirt(a, cols, rows, hz);
    pos.needsUpdate = true;
    sk.mesh.geometry.computeVertexNormals();
  }
  /** Tà áo khi ngồi xếp bằng giữa không trung: trải theo đùi tới đầu gối rồi rủ xuống. */
  private sitSkirt(a: Float32Array, cols: number, rows: number, hz: number): void {
    const { waist } = this.model, w = this.zenW, len = this.style.skirtLength;
    for (let r = 0; r < rows; r++) {
      const v = r === rows - 1 ? 1 : r === rows - 2 ? 0.955 : (r / (rows - 3)) * 0.945, d = v * len;
      for (let k = 0; k <= cols; k++) {
        const i = (r * (cols + 1) + k) * 3, ang = skirtAngle(k, cols), sx = Math.sin(ang), cz = Math.cos(ang);
        const reach = 0.27 + (cz > 0 ? 0.16 : 0.17) * cz, t = Math.min(1, d / reach), hang = Math.max(0, d - reach * 0.7) * 0.62, out = reach * Math.sin((t * Math.PI) / 2) - hang * hang * 0.55;
        const fold = (Math.sin(ang * 9) * 0.03 + Math.sin(ang * 4 + this.time * 1.6) * 0.02) * v;
        a[i] += (sx * (waist[0] + out + fold) - a[i]) * w;
        a[i + 1] += (waist[3] - 0.02 * t - 0.09 * t * t * t - hang * 0.85 - a[i + 1]) * w;
        a[i + 2] += (-hz + cz * ((cz > 0 ? waist[1] : waist[2]) + out + fold) - a[i + 2]) * w;
      }
    }
  }

  /** Mô phỏng vải sau khi đã cập nhật ma trận thế giới. */
  updateCloth(dt: number, y: number): void {
    const m = this.root.matrixWorld.elements, yaw = Math.atan2(m[8], m[10]);
    HIPS.setFromMatrixPosition(this.joints.hips.matrixWorld); NECK.setFromMatrixPosition(this.joints.head.matrixWorld);
    for (const c of this.cloths) c.update(dt, HIPS, NECK, yaw, y, (this.model.waist[2] + 0.05) * this.style.scale);
  }
  /** Dời lưới vải theo phần nội suy giữa hai tick và quãng hông hạ trên bậc thang để không lệch khỏi thân. */
  offsetCloth(dx: number, dy: number, dz: number): void {
    for (const c of this.cloths) c.mesh.position.set(dx, dy + this.sag, dz);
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
    const kill = (m: THREE.Mesh): void => { mats.add(m.material as THREE.Material); if (m.customDepthMaterial) mats.add(m.customDepthMaterial); };
    this.bodyMeshes.forEach(kill);
    for (const c of this.cloths) { kill(c.mesh); c.mesh.geometry.dispose(); c.mesh.removeFromParent(); }
    for (const g of this.owned) g.dispose();
    this.skeleton.dispose();
    for (const m of mats) m.dispose();
    this.root.removeFromParent();
  }
}
