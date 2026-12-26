import * as THREE from 'three';
import { pbr, type PatchOptions } from '../engine/materials';
import type { CharacterModel } from './CharacterModels';
import { Cloth } from './Cloth';
import type { JointName } from './clips';
import { at, merge, type Part } from './parts';

/** Lưỡi trường kiếm: hai mặt vát, gân giữa nổi, mũi nhọn hình lá liễu. UV: u chạy ngang lưỡi, v chạy dọc. */
function jianBlade(len: number, width: number, thick: number): THREE.BufferGeometry {
  const seg = 22, pos: number[] = [], uv: number[] = [], idx: number[] = [], ring: [number, number, number][] = [[0, 1, 0], [0.62, 0.42, 0.3], [1, 0, 0.5], [0.62, -0.42, 0.7], [0, -1, 1], [-0.62, -0.42, 0.7], [-1, 0, 0.5], [-0.62, 0.42, 0.3]];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, tip = t > 0.84 ? 1 - ((t - 0.84) / 0.16) ** 1.9 : 1, w = width * (1 - 0.26 * t) * tip, th = thick * (1 - 0.5 * t) * Math.max(0.12, tip);
    for (const [x, y, u] of ring) { pos.push(x * th, y * w, t * len); uv.push(u, t); }
    if (i < seg) for (let k = 0; k < 8; k++) { const a = i * 8 + k, b = i * 8 + ((k + 1) % 8); idx.push(a, a + 8, b, b, a + 8, b + 8); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
  return flat;
}
/** Chỉ gân kiếm và vân chữ sáng lên, phần còn lại giữ màu thép. */
function jianGlow(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d') as CanvasRenderingContext2D; c.width = 64; c.height = 1024;
  g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, 64, 1024);
  g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, 3, 1024); g.fillRect(61, 0, 3, 1024);
  g.fillStyle = '#ffffff'; g.fillRect(31, 0, 2, 1024);
  g.strokeStyle = '#e0e0e0'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { const y = 930 - i * 52; g.beginPath(); g.moveTo(32, y); g.bezierCurveTo(19, y - 8, 19, y - 24, 32, y - 30); g.moveTo(32, y - 8); g.bezierCurveTo(45, y - 16, 45, y - 32, 32, y - 38); g.stroke(); }
  return new THREE.CanvasTexture(c);
}
/** Chắn tay hình cánh mây, nằm trong mặt phẳng lưỡi kiếm. */
function jianGuard(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.02); s.lineTo(0.02, -0.018); s.bezierCurveTo(0.045, -0.012, 0.055, 0.004, 0.072, 0.03); s.bezierCurveTo(0.052, 0.03, 0.046, 0.016, 0.036, 0.018); s.bezierCurveTo(0.026, 0.022, 0.024, 0.036, 0, 0.044);
  s.bezierCurveTo(-0.024, 0.036, -0.026, 0.022, -0.036, 0.018); s.bezierCurveTo(-0.046, 0.016, -0.052, 0.03, -0.072, 0.03); s.bezierCurveTo(-0.055, 0.004, -0.045, -0.012, -0.02, -0.018); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.007);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
}

/** Trường kiếm cầm tay: lưỡi dọc trục +Z, tâm chuôi ở (0, y, 0). */
export function jian(gold: number, y: number): { hilt: Part[]; blade: THREE.BufferGeometry; glow: THREE.CanvasTexture } {
  const wrap = Array.from({ length: 11 }, (_, i): Part => [at(new THREE.TorusGeometry(0.0125, 0.0028, 5, 14), 0, y, -0.072 + i * 0.0145), i % 5 === 0 ? gold : 0x1d2430]);
  return {
    glow: jianGlow(), blade: at(jianBlade(0.97, 0.0205, 0.0062), 0, y, 0.13),
    hilt: [[at(new THREE.CylinderGeometry(0.0125, 0.0115, 0.19, 12), 0, y, 0.005, Math.PI / 2), 0x232c3a], ...wrap, [jianGuard().translate(0, y, 0.105), gold],
      [at(new THREE.SphereGeometry(0.019, 14, 10).scale(0.8, 1, 0.8), 0, y, -0.1), gold], [at(new THREE.TorusGeometry(0.009, 0.0025, 6, 14), 0, y, -0.12, 0, Math.PI / 2), gold]],
  };
}
/** Tua lụa bay theo chuyển động. */
export function tassel(color: number, length: number, joint: THREE.Object3D, offset: THREE.Vector3, depth: THREE.Material, o: PatchOptions): Cloth {
  return new Cloth({ cols: 3, rows: 10, topWidth: 0.006, bottomWidth: 0.034, length, stiffness: 1, gravity: 9.5 }, pbr({ color, roughness: 0.55, side: THREE.DoubleSide }, o), depth, joint, offset);
}

/** Dựng lưỡi kiếm đứng lên: dài theo +Y, mặt phẳng quay ra trước. */
const UPRIGHT = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
type Add = (joint: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) => THREE.Mesh;
export interface AttireInput { kind: number; model: CharacterModel; joints: Record<JointName, THREE.Bone>; add: Add; metal: THREE.Material; plain: THREE.Material; glow: THREE.Material; accent: number; gold: number; /** Vỏ kiếm bên hông: trống, có sẵn kiếm (người cầm binh khí khác), hoặc bỏ vì mẫu đã đeo vỏ riêng. */ sheath?: 'empty' | 'full' | 'none' }

/** Quan cài tóc: năm cánh cong, giữa nạm ngọc. */
function crown(gold: number, gem: number, tall: number): Part[] {
  const petal = (h: number, w: number): THREE.BufferGeometry => {
    const s = new THREE.Shape(); s.moveTo(-w * 0.5, 0); s.bezierCurveTo(-w, h * 0.4, -w * 0.45, h * 0.7, 0, h); s.bezierCurveTo(w * 0.45, h * 0.7, w, h * 0.4, w * 0.5, 0); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 8 });
  };
  const out: Part[] = [[at(new THREE.TorusGeometry(0.036, 0.004, 8, 28).scale(1, 1, 1.4), 0, 0, -0.03, Math.PI / 2), gold], [at(new THREE.SphereGeometry(0.0075, 12, 10).scale(1, 1.3, 0.8), 0, 0.016 * tall, 0.012), gem]];
  for (const k of [-2, -1, 0, 1, 2]) {
    const a = k * 0.5, h = (0.052 - Math.abs(k) * 0.011) * tall;
    out.push([petal(h, 0.011).rotateX(0.16).translate(0, 0, 0.034).rotateY(a).translate(0, 0, -0.03), gold]);
  }
  return out;
}
/** Ngọc bội đeo ở đai. */
const pendant = (gold: number, jade: number): Part[] => [[at(new THREE.TorusGeometry(0.018, 0.0065, 10, 26).scale(1, 1, 0.7), 0, -0.075, 0), jade], [at(new THREE.SphereGeometry(0.007, 10, 8), 0, -0.045, 0), gold], [at(new THREE.CylinderGeometry(0.0018, 0.0018, 0.05, 6), 0, -0.02, 0), gold], [at(new THREE.SphereGeometry(0.006, 10, 8), 0, -0.102, 0), gold]];
/** Mặt trước của thân áo tại (x, y), để hạt chuỗi nằm sát vải. */
function front(model: CharacterModel, x: number, y: number): number {
  const p = model.pieces[0].position; let best = -1;
  for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - x) < 0.022 && Math.abs(p[i + 1] - y) < 0.022 && p[i + 2] > best) best = p[i + 2];
  return best;
}
/** Vai giáp nhiều lớp, mép cong. */
function pauldron(side: number, gold: number, dark: number): Part[] {
  const out: Part[] = [];
  for (let k = 0; k < 3; k++) {
    const r = 0.098 + k * 0.006, y = 0.012 - k * 0.04;
    out.push([at(new THREE.SphereGeometry(r, 26, 10, 0, Math.PI * 2, 0.35 + k * 0.28, 0.62).scale(0.86, 0.95, 1.02), side * 0.012, y - 0.045, 0, 0, 0, side * 0.16), k % 2 ? gold : dark]);
    out.push([at(new THREE.TorusGeometry(Math.sin(0.97 + k * 0.28) * r, 0.0042, 6, 40).scale(0.86, 1.02, 1), side * 0.012, y - 0.045 + Math.cos(0.97 + k * 0.28) * r * 0.95, 0, Math.PI / 2), gold]);
  }
  out.push([at(new THREE.SphereGeometry(0.018, 14, 10), side * 0.02, 0.06, 0), gold]);
  return out;
}
/** Sừng cong ra sau, thon dần. */
function horn(side: number): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3([[0.05, -0.05, 0.03], [0.095, 0, 0.035], [0.135, 0.07, 0.01], [0.135, 0.15, -0.04], [0.1, 0.225, -0.07]].map(([x, y, z]) => new THREE.Vector3(x * side, y, z)));
  const seg = 22, g = new THREE.TubeGeometry(path, seg, 0.021, 9, false), p = g.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    path.getPointAt(i / seg, c);
    const k = (1 - i / seg) ** 0.75 * (1 + 0.1 * Math.sin(i * 1.9));
    for (let j = 0; j <= 9; j++) { const n = i * 10 + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
/** Gắn phụ kiện theo đường tu: 1 kiếm, 2 thể, 3 pháp, 4 linh; 5 dành cho Huyết Ma Kiếm Tôn. Trả về nhóm bay lượn sau lưng (nếu có) và chỗ treo tua ngọc bội. */
export function attire(o: AttireInput): { float: THREE.Group | null; hang: THREE.Vector3 } {
  const { kind, model, joints, add, metal, plain, glow, accent, gold } = o, b = model.bind, [wx, wf, , wy] = model.waist, jade = kind === 4 ? 0x3fbf86 : 0x9fe0c4;
  const hang = new THREE.Vector3(-wx * 0.62, wy - 0.035, wf * 0.93 - b.hips.z + 0.012);
  add(joints.hips, merge(pendant(gold, jade)).translate(hang.x, hang.y, hang.z), metal);
  const c = model.ready?.crown;
  if (c) add(joints.head, merge(kind === 5 ? [...crown(gold, accent, 1.7), [horn(1), 0x1a0b0d], [horn(-1), 0x1a0b0d]] : crown(gold, accent, kind === 3 ? 1.5 : kind === 2 ? 0.8 : 1.15)).translate(c.x - b.head.x, c.y - b.head.y, c.z - b.head.z), metal);
  let float: THREE.Group | null = null;
  const hover = (y: number, z: number): THREE.Group => { float = new THREE.Group(); float.position.set(0, b.shL.y - b.chest.y + y, z); joints.chest.add(float); return float; };
  if (kind === 1 && o.sheath !== 'none') {
    // Vỏ kiếm đeo hông trái
    const L = 0.98, tube = (len: number, w: number, z: number, color: number): Part => [at(new THREE.CylinderGeometry(w, w, len, 14).scale(0.5, 1, 1), 0, 0, z, Math.PI / 2), color], g = merge([tube(L, 0.024, L / 2, 0x16223c), tube(0.06, 0.0265, 0.03, gold), tube(0.018, 0.0275, 0.26, gold), tube(0.018, 0.0275, 0.46, gold), tube(0.1, 0.0265, L - 0.05, gold), ...(o.sheath === 'full' ? [tube(0.19, 0.0145, -0.1, 0x1a1c26), tube(0.022, 0.034, -0.006, gold), tube(0.028, 0.02, -0.2, gold)] : [])]);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.2, -0.62, -0.72).normalize()));
    add(joints.hips, g.translate(wx + 0.035, wy + 0.05, 0.1 - b.hips.z), metal);
  } else if (kind === 5) {
    for (const s of ['R', 'L'] as const) {
      const k = s === 'R' ? -1 : 1, spike = (x: number, y: number, h: number, tilt: number): Part => [at(new THREE.ConeGeometry(0.017, h, 7), k * x, y, 0, 0, 0, -k * tilt), 0x1a0b0d];
      add(joints[`sh${s}`], merge([...pauldron(k, gold, 0x240a0e), spike(0.05, 0.105, 0.15, 0.35), spike(0.095, 0.065, 0.12, 0.8), spike(0.005, 0.11, 0.1, -0.05)]), metal);
      add(joints[`sh${s}`], at(new THREE.TorusGeometry(0.088, 0.0035, 6, 40).scale(0.86, 1.02, 1), k * 0.012, 0.005, 0, Math.PI / 2), glow);
    }
  } else if (kind === 2) {
    for (const s of ['R', 'L'] as const) add(joints[`sh${s}`], merge(pauldron(s === 'R' ? -1 : 1, gold, 0x3a2622)), metal);
    const beads: Part[] = [], n = 21, cy = b.shL.y + 0.055, most = front(model, 0, cy - 0.225) + 0.035;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2, x = Math.sin(a * 1.5) * 0.098, y = cy - 0.225 * Math.cos(a * 1.45), z = Math.min(front(model, x, y), most);
      if (z > -0.02) beads.push([at(new THREE.SphereGeometry(i === (n - 1) / 2 ? 0.019 : 0.0125, 14, 10), x, y - b.chest.y, z - b.chest.z + 0.008), i % 5 === 0 ? gold : 0x5a1c14]);
    }
    add(joints.chest, merge(beads), plain);
  } else if (kind === 3) {
    // Vòng pháp trận và sáu lá phù xoay chậm sau lưng
    const g = hover(0.02, -0.34), ring: Part[] = [[new THREE.TorusGeometry(0.4, 0.0045, 6, 72), 0xffffff], [new THREE.TorusGeometry(0.34, 0.0025, 6, 72), 0xffffff]];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push([new THREE.BoxGeometry(0.004, i % 3 ? 0.022 : 0.05, 0.003).translate(0, 0.37, 0).rotateZ(a), 0xffffff]); }
    for (const k of [0, 1]) for (let i = 0; i < 3; i++) ring.push([new THREE.BoxGeometry(0.585, 0.0028, 0.0028).translate(0, 0.168, 0).rotateZ((i / 3) * Math.PI * 2 + k * Math.PI), 0xffffff]);
    add(g, merge(ring), glow);
    const slips: Part[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, put = (q: THREE.BufferGeometry, color: number): void => { slips.push([q.translate(0, 0.47, 0).rotateZ(a), color]); };
      put(new THREE.BoxGeometry(0.044, 0.1, 0.002), 0xe6c879); put(new THREE.BoxGeometry(0.005, 0.07, 0.004), 0xa8231c); for (const y of [-0.022, 0, 0.022]) put(new THREE.BoxGeometry(0.024 - Math.abs(y) * 0.3, 0.004, 0.004).translate(0, y, 0), 0xa8231c);
    }
    add(g, merge(slips), plain);
  } else if (kind === 4) {
    // Bảy linh vũ xòe quạt sau lưng và hồ lô bên hông
    const g = hover(-0.04, -0.33), wing: THREE.BufferGeometry[] = [];
    for (let k = -3; k <= 3; k++) wing.push(jianBlade(0.46 - Math.abs(k) * 0.045, 0.026, 0.006).applyMatrix4(UPRIGHT).translate(0, 0.17, 0).rotateZ(-k * 0.33).translate(0, 0, Math.abs(k) * 0.012));
    add(g, merge(wing.map((q): Part => [q, 0xffffff])), glow);
    add(joints.hips, merge([[at(new THREE.SphereGeometry(0.044, 20, 16), 0, -0.1, 0), 0xb9793a], [at(new THREE.SphereGeometry(0.029, 18, 14), 0, -0.043, 0), 0xc98a46], [at(new THREE.CylinderGeometry(0.0085, 0.012, 0.03, 10), 0, -0.01, 0), 0x8a5426], [at(new THREE.TorusGeometry(0.02, 0.0045, 8, 20), 0, -0.067, 0, Math.PI / 2), accent]]).translate(wx + 0.03, wy - 0.02, 0.04 - b.hips.z), plain);
  }
  return { float, hang: hang.clone().setY(hang.y - 0.105) };
}
