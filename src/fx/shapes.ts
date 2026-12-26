import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU } from '../core/math';

/** Hình khối của bí kỹ. uv.y chạy từ gốc tới ngọn, uv.x phân biệt phần thân và phần viền. Dựng một lần lúc nạp game. */
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g);

/** Đóa sen ba lớp cánh, bán kính 1, tâm ở mặt đất. */
export function lotusGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [n, len, tilt, wide, turn] of [[9, 1, 0.32, 0.36, 0], [8, 0.82, 0.8, 0.32, 0.35], [6, 0.6, 1.2, 0.26, 0.1]] as const) for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(1, 1, 4, 7), p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const x = uv.getX(k) - 0.5, y = uv.getY(k), w = wide * Math.sin(Math.PI * Math.min(1, y * 0.86 + 0.12)) ** 0.8;
      // Cánh khum lòng máng, đầu cánh cong lên
      p.setXYZ(k, x * w, (x * x) * w * 0.9 + y * y * 0.26, y * len);
    }
    parts.push(flat(g.rotateX(-tilt).rotateY((i / n) * TAU + turn)));
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}
/** Cụm băng thứ: một mũi chính và sáu mũi phụ nghiêng ra ngoài, cao 1. */
export function shardGeometry(): THREE.BufferGeometry {
  const spike = (r: number, h: number, lean: number, yaw: number, off: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(0, r, h, 5, 1, true).translate(0, h / 2, 0).rotateY(yaw * 3).rotateX(lean);
    return flat(g.translate(0, 0, off).rotateY(yaw));
  };
  const g = mergeGeometries([spike(0.2, 1, 0.05, 0.4, 0), ...[0, 1, 2, 3, 4, 5].map((i) => spike(0.11 + (i % 3) * 0.025, 0.42 + ((i * 7) % 5) * 0.08, 0.42 + (i % 2) * 0.2, (i / 6) * TAU + 0.3, 0.13))]);
  g.computeVertexNormals();
  return g;
}
/** Rồng dài 7, đầu ở z = 0, đuôi về -Z. Thân uốn trong vertex shader. */
export function dragonGeometry(): THREE.BufferGeometry {
  const rows = 46, seg = 9, body = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true), p = body.attributes.position, uv = body.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = uv.getY(i), a = uv.getX(i) * TAU, r = 0.3 * (1 - t) ** 0.55 * (0.72 + 0.28 * Math.sin(Math.min(1, t * 5) * Math.PI * 0.5)) + 0.015;
    p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r * 1.08, -0.45 - t * 6.6);
    uv.setXY(i, uv.getX(i) * 0.9, t);
  }
  const cone = (r: number, h: number, x: number, y: number, z: number, rx: number, rz = 0): THREE.BufferGeometry => { const g = flat(new THREE.ConeGeometry(r, h, 5).rotateZ(rz).rotateX(rx).translate(x, y, z)), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 2, 0); return g; };
  const skull = flat(new THREE.SphereGeometry(0.34, 14, 10).scale(0.82, 0.8, 1.25).translate(0, 0.05, -0.2)), snout = flat(new THREE.CylinderGeometry(0.13, 0.25, 0.62, 10).rotateX(Math.PI / 2).scale(1.1, 0.72, 1).translate(0, 0.02, 0.34)), jaw = flat(new THREE.CylinderGeometry(0.08, 0.17, 0.52, 8).rotateX(Math.PI / 2 + 0.24).scale(1, 0.5, 1).translate(0, -0.19, 0.24));
  for (const g of [skull, snout, jaw]) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 1, 0); }
  const horns = [-1, 1].flatMap((s) => [cone(0.055, 0.78, s * 0.2, 0.42, -0.5, -1.05, s * -0.25), cone(0.035, 0.36, s * 0.27, 0.36, -0.34, -0.6, s * -0.7), cone(0.09, 0.6, s * 0.34, 0.02, -0.55, -1.45, s * -0.6)]);
  // Vây lưng
  const fins = Array.from({ length: 15 }, (_, i) => { const t = 0.04 + i * 0.058, r = 0.3 * (1 - t) ** 0.55, g = cone(0.07, 0.36 * (1 - t * 0.6), 0, r + 0.08, -0.45 - t * 6.6, -0.75), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, 2, t); return g; });
  const g = mergeGeometries([flat(body), skull, snout, jaw, ...horns, ...fins]);
  g.computeVertexNormals();
  return g;
}
/** Phượng: hai cánh, thân, ba dải đuôi. Sải cánh 2, đầu hướng +Z. uv.x trên 1 là thân. */
export function birdGeometry(): THREE.BufferGeometry {
  const wing = (s: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1, 1, 10, 5), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = uv.getX(i), y = uv.getY(i), chord = 0.62 * (1 - x * 0.55), sweep = x * x * 0.42; p.setXYZ(i, s * (0.05 + x * 1.0), Math.sin(x * 2.6) * 0.1, 0.18 - sweep - (1 - y) * chord * (0.75 + 0.25 * Math.cos(x * 24))); }
    return flat(g);
  };
  const tail = (o: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1, 1, 2, 9), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = uv.getX(i) - 0.5, y = 1 - uv.getY(i), w = 0.09 + 0.16 * Math.exp(-(((y - 0.86) / 0.12) ** 2)); p.setXYZ(i, x * w + o * y * 0.55, -y * y * 0.12, -0.3 - y * 1.7); uv.setXY(i, 0.35, 1 - y * 0.9); }
    return flat(g);
  };
  const body = flat(new THREE.SphereGeometry(0.13, 10, 8).scale(0.8, 0.8, 2.6)), head = flat(new THREE.SphereGeometry(0.085, 8, 6).translate(0, 0.08, 0.42)), beak = flat(new THREE.ConeGeometry(0.035, 0.16, 5).rotateX(Math.PI / 2).translate(0, 0.07, 0.55)), crest = flat(new THREE.ConeGeometry(0.03, 0.24, 4).rotateX(-0.9).translate(0, 0.2, 0.33));
  for (const g of [body, head, beak, crest]) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 2, 0.5); }
  const g = mergeGeometries([wing(-1), wing(1), tail(-1), tail(0), tail(1), body, head, beak, crest]);
  g.computeVertexNormals();
  return g;
}
/** Linh hồ đang phóng tới, dài chừng 1.6, đầu hướng +Z. uv.y: 0 ở chóp đuôi, 1 ở mõm; uv.x trên 1 là mắt. */
export function foxGeometry(): THREE.BufferGeometry {
  const ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0): THREE.BufferGeometry => flat(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).rotateX(rx).translate(x, y, z));
  const cone = (r: number, h: number, x: number, y: number, z: number, rx: number, flatten = 1): THREE.BufferGeometry => flat(new THREE.ConeGeometry(r, h, 7).scale(1, 1, flatten).rotateX(rx).translate(x, y, z));
  const legs = [-1, 1].flatMap((s) => [cone(0.045, 0.42, s * 0.09, -0.1, 0.42, 2.1), cone(0.055, 0.46, s * 0.1, -0.09, -0.42, -2.15)]);
  const parts = [ball(0.17, 0.8, 0.85, 1.9, 0, 0.02, 0), ball(0.12, 0.8, 0.9, 1.2, 0, 0.1, 0.32, -0.5), ball(0.125, 1, 0.88, 1, 0, 0.2, 0.46), cone(0.07, 0.24, 0, 0.16, 0.63, Math.PI / 2), ...[-1, 1].map((s) => cone(0.05, 0.18, s * 0.075, 0.35, 0.42, -0.25, 0.45)), ...legs, ball(0.13, 0.8, 0.8, 2.6, 0, 0.12, -0.62, 0.35), cone(0.1, 0.34, 0, 0.28, -1.02, -1.25)];
  for (const g of parts) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0, (p.getZ(i) + 1.2) / 2); }
  const eyes = [-1, 1].map((s) => { const g = ball(0.02, 1, 0.7, 1, s * 0.055, 0.225, 0.565), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 2, 1); return g; });
  const g = mergeGeometries([...parts, ...eyes]);
  g.computeVertexNormals();
  return g;
}
