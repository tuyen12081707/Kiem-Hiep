/** Trang đo mặt đất (chỉ chạy với `npm run dev`): dựng từng khu thật rồi so độ cao người đứng với tam giác được vẽ, và tìm vật đặc lấn vào chỗ người đứng được. */
import * as THREE from 'three';
import { SITES, type SiteId } from '../../src/core/sites';
import type { CaveId } from '../../src/core/cave';
import type { Area } from '../../src/world/Area';
import { buildHome } from '../../src/world/areas/Homestead';
import { buildAncientTemple, buildBambooForest, buildHuaShan, buildTown, buildWild } from '../../src/world/areas/WildLands';
import { CAVE_LOOKS } from '../../src/world/caveLooks';
import { CollisionWorld } from '../../src/world/Collision';
import { hasKit, loadScenery } from '../../src/world/kit';

type Id = SiteId | 'nha';
const MAKE: Partial<Record<Id, () => Area>> = {
  truc: buildBambooForest, tu: buildAncientTemple, hoa: buildHuaShan, thanh: buildTown,
  nha: () => { const a = buildHome(); a.show({ rooms: { field: 9, spring: 5, vein: 5 } as never, plots: Array(8).fill(null), pet: null }, Date.now()); return a; },
};
const build = (id: Id): Area => (MAKE[id] ?? (() => buildWild(CAVE_LOOKS[`m${id}` as CaveId])))();
/** Tâm người được phép đứng cách vật chừng này. */
const R = 0.38, BODY = 0.25;
export interface Row {
  id: string; points: number; ms: number; tris: number; /** Micro giây mỗi nghìn lần hỏi độ cao. */ ask: number;
  sink: number; sinkAt: string; hover: number; hoverAt: string; p99: number; sinkPct: number; hoverPct: number; holes: number; /** Số chỗ lún quá 12 cm. */ deep: number; /** Độ cao nhảy lớn nhất giữa hai chỗ cách nhau 0,1 m. */ jump: number; jumpAt: string; by: Record<string, number>;
  hits: { what: string; x: number; z: number; deep: number; y: number; n: number }[];
  /** Công trình cạnh đường có chân đế treo khỏi mặt đất. */ hung: { what: string; x: number; z: number; gap: number }[];
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4();
const HOUSES = new Set(['gate', 'fort', 'house', 'pagoda', 'pavilion', 'tower', 'hall', 'rampart']);
const place = (x: number, z: number): string => `${x.toFixed(1)},${z.toFixed(1)}`;

function measure(id: Id): Row {
  if (!hasKit()) throw new Error('chưa nạp bộ cảnh');
  const t0 = performance.now(), a = build(id), ms = performance.now() - t0, c = a.collision;
  a.group.updateMatrixWorld(true);
  const main = id === 'nha' ? [] : SITES[id].main, chains = id === 'nha' ? [] : [main, ...SITES[id].sides.map((s) => [main[s.from], ...s.nodes])];
  const spans = chains.flatMap((l) => l.slice(1).flatMap((b, i) => (b.span ? [[l[i], b]] : [])));
  const shapes = c.bounds, X: number[] = [], Z: number[] = [], H: number[] = [];
  const stand = (x: number, z: number, r: number): boolean => c.boundaryDistance(x, z) + r <= 0 && c.near(x, z).every((k) => CollisionWorld.penetration(k, x, z, r) <= 0);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of shapes) if (s.type === 'rect') { x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1); z0 = Math.min(z0, s.z0); z1 = Math.max(z1, s.z1); } else for (const p of s.points) { x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); z0 = Math.min(z0, p.z - p.r); z1 = Math.max(z1, p.z + p.r); }
  const add = (x: number, z: number): void => { if (stand(x, z, R)) { X.push(x); Z.push(z); H.push(c.heightAt(x, z)); } };
  for (let x = x0; x <= x1; x += 0.31) for (let z = z0; z <= z1; z += 0.31) add(x, z);
  // Dày hơn ở cầu và hai đầu cầu
  for (const [p, q] of spans) { const l = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.x - p.x) / l, uz = (q.z - p.z) / l; for (let o = -1; o <= l + 1; o += 0.13) for (let v = -2.1; v <= 2.1; v += 0.13) add(p.x + ux * o + uz * v, p.z + uz * o - ux * v); }
  const n = X.length, top = new Float32Array(n).fill(-Infinity), wide = new Float32Array(n).fill(-Infinity), over: string[] = Array(n).fill(''), cells = new Map<number, number[]>(), key = (i: number, j: number): number => (i + 2048) * 4096 + j + 2048;
  for (let i = 0; i < n; i++) { const k = key(Math.floor(X[i]), Math.floor(Z[i])), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }

  // Từng tam giác của một lưới, tính cả lưới nhân bản
  const each = (m: THREE.Mesh, f: () => void): void => {
    const g = m.geometry, P = g.attributes.position, I = g.index, inst = m as THREE.InstancedMesh, count = inst.isInstancedMesh ? inst.count : 1, tri = (I ? I.count : P.count) / 3; g.computeBoundingSphere();
    const ball = new THREE.Sphere();
    for (let q = 0; q < count; q++) {
      if (inst.isInstancedMesh) { inst.getMatrixAt(q, M); M.premultiply(m.matrixWorld); } else M.copy(m.matrixWorld);
      ball.copy(g.boundingSphere as THREE.Sphere).applyMatrix4(M); if (ball.center.x + ball.radius < x0 - 1 || ball.center.x - ball.radius > x1 + 1 || ball.center.z + ball.radius < z0 - 1 || ball.center.z - ball.radius > z1 + 1) continue;
      for (let t = 0; t < tri; t++) { const [i, j, k] = [0, 1, 2].map((o) => (I ? I.getX(t * 3 + o) : t * 3 + o)); A.fromBufferAttribute(P, i).applyMatrix4(M); B.fromBufferAttribute(P, j).applyMatrix4(M); C.fromBufferAttribute(P, k).applyMatrix4(M); f(); }
    }
  };
  const walk: THREE.Mesh[] = [], solid: THREE.Mesh[] = []; let tris = 0;
  a.group.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial, g = m.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    if (m.userData.walk) { walk.push(m); if (m.userData.walk === 'cầu') solid.push(m); return; }
    // Lá, bụi, cỏ, nước, sương, tia nắng và vầng sáng thì đi xuyên được
    if (mat.type !== 'MeshStandardMaterial' || mat.transparent || mat.alphaTest > 0 || m.name === 'bush' || m.name === 'fern' || String(mat.customProgramCacheKey()).split('|')[1] === 'grass') return;
    if (!m.name && !m.castShadow && !m.receiveShadow) return;
    solid.push(m);
  });
  for (const m of walk) { const kind = m.userData.walk as string, one = (m.material as THREE.Material).side === THREE.FrontSide; each(m, () => {
    N.crossVectors(B.clone().sub(A), C.clone().sub(A)); if (Math.abs(N.y) < N.length() * 0.25) return;
    // Mặt quay lưng thì game không vẽ: khối bị lộn mặt là nhìn xuyên xuống đáy
    if (one && N.y * (M.determinant() < 0 ? -1 : 1) < 0) return;
    const d = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z); if (Math.abs(d) < 1e-9) return;
    for (let i = Math.floor(Math.min(A.x, B.x, C.x)); i <= Math.floor(Math.max(A.x, B.x, C.x)); i++) for (let j = Math.floor(Math.min(A.z, B.z, C.z)); j <= Math.floor(Math.max(A.z, B.z, C.z)); j++) for (const p of cells.get(key(i, j)) ?? []) {
      // Bàn chân rộng hơn khe giữa hai tấm ván và gờ luống: thử thêm bốn điểm cách 6 cm
      if (kind === 'cầu' || kind === 'luống') for (const [ox, oz] of [[0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]]) { const u = ((B.z - C.z) * (X[p] + ox - C.x) + (C.x - B.x) * (Z[p] + oz - C.z)) / d, v = ((C.z - A.z) * (X[p] + ox - C.x) + (A.x - C.x) * (Z[p] + oz - C.z)) / d, y = u * A.y + v * B.y + (1 - u - v) * C.y; if (u >= 0 && v >= 0 && u + v <= 1 && y > wide[p] && y < H[p] + 0.45) wide[p] = y; }
      const u = ((B.z - C.z) * (X[p] - C.x) + (C.x - B.x) * (Z[p] - C.z)) / d, v = ((C.z - A.z) * (X[p] - C.x) + (A.x - C.x) * (Z[p] - C.z)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = u * A.y + v * B.y + (1 - u - v) * C.y;
      // Mặt trên của lan can là vật chắn, không phải mặt đi
      if (kind === 'cầu' && y > H[p] + 0.45) continue;
      if (y > top[p]) { top[p] = y; over[p] = kind; }
    }
  }); }
  const by: Record<string, number> = {}, gap: number[] = []; let sink = 0, hover = 0, sinkAt = '', hoverAt = '', holes = 0, sunk = 0, high = 0, deep = 0;
  for (let i = 0; i < n; i++) {
    if (top[i] < H[i] - 0.08 && wide[i] > top[i]) top[i] = Math.min(H[i], wide[i]);
    if (top[i] === -Infinity) { holes++; continue; }
    const e = top[i] - H[i]; gap.push(Math.abs(e));
    if (e > sink) { sink = e; sinkAt = `${over[i]} ${place(X[i], Z[i])}`; } if (-e > hover) { hover = -e; hoverAt = `${over[i]} ${place(X[i], Z[i])}`; }
    if (e > 0.12) deep++; if (e > 0.06) { sunk++; by[`lún dưới ${over[i]}`] = (by[`lún dưới ${over[i]}`] ?? 0) + 1; } if (-e > 0.08) { high++; by[`hụt trên ${over[i]}`] = (by[`hụt trên ${over[i]}`] ?? 0) + 1; }
  }
  gap.sort((p, q) => p - q);
  let jump = 0, jumpAt = ''; for (let i = 0; i < n; i++) for (const [dx, dz] of [[0.1, 0], [0, 0.1]]) if (stand(X[i] + dx, Z[i] + dz, R)) { const d = Math.abs(c.heightAt(X[i] + dx, Z[i] + dz) - H[i]); if (d > jump) { jump = d; jumpAt = place(X[i], Z[i]); } }

  // Vật đặc: rải điểm trên bề mặt, điểm nào nằm trong thân người ở chỗ đứng được là xuyên vật
  const hits = new Map<string, Row['hits'][number]>(), SPACE = 0.13;
  for (const m of solid) { const what = m.name || (m.userData.walk ? 'thành cầu' : m.geometry.type); each(m, () => {
    if (Math.max(A.x, B.x, C.x) < x0 || Math.min(A.x, B.x, C.x) > x1 || Math.max(A.z, B.z, C.z) < z0 || Math.min(A.z, B.z, C.z) > z1) return;
    const n1 = Math.min(400, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / SPACE));
    for (let i = 0; i <= n1; i++) for (let j = 0; j <= n1 - i; j++) {
      const u = i / n1, v = j / n1, w = 1 - u - v, x = A.x * w + B.x * u + C.x * v, z = A.z * w + B.z * u + C.z * v; if (!cells.has(key(Math.floor(x), Math.floor(z)))) continue;
      const edge = c.boundaryDistance(x, z) + R - BODY; if (edge > -0.02) continue;
      let deep = -edge; for (const k of c.near(x, z)) deep = Math.min(deep, -CollisionWorld.penetration(k, x, z, R - BODY)); if (deep <= 0.02) continue;
      const y = A.y * w + B.y * u + C.y * v - c.heightAt(x, z); if (y < 0.35 || y > 1.6) continue;
      const k = `${what}|${Math.round(x / 2)}|${Math.round(z / 2)}`, h = hits.get(k); if (!h) hits.set(k, { what, x, z, deep, y, n: 1 }); else { h.n++; if (deep > h.deep) Object.assign(h, { x, z, deep, y }); }
    }
  }); }
  // Chân đế thấp nhất của từng tòa nhà, cổng (cách đường dưới 25 m, gồm cả đại điện sau võ đài; bỏ qua nhà dựng trên đảo riêng): hở khỏi đất là treo giữa trời.
  // Đại điện Tiên Thành được chừa: hai góc hở của nó khuất sau hai bảo tháp
  const base = new Map<string, Row['hung'][number] & { low: number; feet: [number, number, number][] }>();
  const isles: [number, number, number][] = []; a.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.name === 'isle') for (let q = 0; q < m.count; q++) { m.getMatrixAt(q, M); isles.push([M.elements[12], M.elements[14], M.getMaxScaleOnAxis()]); } });
  a.group.traverse((o) => {
    const m = o as THREE.InstancedMesh; if (!m.isInstancedMesh || !HOUSES.has(m.name) || m.parent !== a.group) return; const P = m.geometry.attributes.position;
    for (let q = 0; q < m.count; q++) { m.getMatrixAt(q, M); const x = M.elements[12], z = M.elements[14]; if (c.boundaryDistance(x, z) > 25 || isles.some(([p, r, k]) => Math.hypot(p - x, r - z) < k)) continue; const k = `${m.name}|${place(x, z)}`, b = base.get(k) ?? { what: m.name, x, z, gap: 0, low: Infinity, feet: [] }; base.set(k, b);
      for (let i = 0; i < P.count; i++) { A.fromBufferAttribute(P, i).applyMatrix4(M); if (A.y < b.low + 0.12) { b.low = Math.min(b.low, A.y); b.feet.push([A.x, A.y, A.z]); } } }
  });
  const hung = [...base.values()].map(({ low, feet, ...b }) => ({ ...b, gap: feet.reduce((g, [x, y, z]) => (y < low + 0.12 ? Math.max(g, y - c.heightAt(x, z)) : g), 0) })).filter((b) => b.gap > 0.8 && !(id === 'thanh' && b.what === 'hall'));
  let t1 = performance.now(), junk = 0; for (let k = 0; k < 40; k++) for (let i = 0; i < 2500; i++) junk += c.heightAt(X[(i * 7) % n] + k * 0.01, Z[(i * 7) % n]); t1 = performance.now() - t1;
  a.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.userData.keep) m.geometry.dispose(); });
  return { id, points: n, ms: Math.round(ms), tris: Math.round(tris), ask: junk === Infinity ? 0 : +((t1 * 1000) / 100).toFixed(1), sink, sinkAt, hover, hoverAt, p99: gap[Math.floor(gap.length * 0.99)] ?? 0, sinkPct: (sunk / n) * 100, hoverPct: (high / n) * 100, holes, deep, jump, jumpAt, by, hits: [...hits.values()].sort((p, q) => q.deep - p.deep), hung };
}
const api = { ready: false, measure, build, ids: [...Object.keys(SITES), 'nha'] };
(window as unknown as { matdat: typeof api }).matdat = api;
void loadScenery().then(() => { api.ready = true; });
