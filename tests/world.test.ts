import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ENEMIES } from '../src/core/balance';
import { makeRng } from '../src/core/math';
import type { Area } from '../src/world/Area';
import { buildHome, BEDS, HUT_AT, SPRING_AT, VEIN_AT } from '../src/world/areas/Homestead';
import { SITES, type SiteId } from '../src/core/sites';
import { CAVES, CAVE_IDS, caveFights, STORY_IDS } from '../src/core/cave';
import { buildAncientTemple, buildBambooForest, buildHuaShan, buildTown, buildWild } from '../src/world/areas/WildLands';
import { CAVE_LOOKS } from '../src/world/caveLooks';
import { CollisionWorld } from '../src/world/Collision';
import { minimumCostAllSkills } from './logic.test';
import { CHAPTERS } from '../src/core/quests';
import { BOUT } from '../src/core/bout';

const AREAS: Area[] = [buildBambooForest(), buildAncientTemple(), buildHuaShan(), buildTown(), buildHome()];
/** Mười màn sau Hoa Sơn, mỗi màn mang theo trận của mình. */
const WILD = STORY_IDS.map((id): Area => { const a = buildWild(CAVE_LOOKS[id]); a.encounters = caveFights(id); return a; });
const SITED: Partial<Record<SiteId, Area>> = {};
const deepest = (c: CollisionWorld, x: number, z: number, r: number): number => Math.max(c.boundaryDistance(x, z) + r, ...c.colliders.map((k) => CollisionWorld.penetration(k, x, z, r)));

const PLOTS: (SiteId | undefined)[] = ['truc', 'tu', 'hoa', 'thanh', undefined, ...STORY_IDS.map((id) => CAVES[id].site)];
describe.each([...AREAS.map((a) => [a.id, a] as const), ...WILD.map((a) => [a.name, a] as const)].map(([n, a], i) => [n, a, PLOTS[i]] as const))('khu vực %s', (_id, a, plot) => {
  const c = a.collision;
  it('hình học không chứa NaN', () => {
    a.group.traverse((o) => {
      const p = (o as THREE.Mesh).geometry?.attributes.position;
      if (p) for (const v of p.array) if (!Number.isFinite(v)) throw new Error(`NaN ở ${(o as THREE.Mesh).geometry.type}`);
    });
  });
  it('điểm xuất hiện và quân địch đều đứng ở chỗ hợp lệ', () => {
    expect(deepest(c, a.spawn.x, a.spawn.z, 0.38)).toBeLessThan(0.03);
    for (const e of a.encounters) for (const s of e.spawns) expect(deepest(c, s.x, s.z, ENEMIES[s.kind].radius), `${e.id} ${s.kind}`).toBeLessThan(0.05);
    if (a.portal) expect(c.boundaryDistance(a.portal.x, a.portal.z), 'cổng trong tầm bước tới').toBeLessThan(2.3);
  });
  it('fuzz: đi, lướt, đẩy lùi ngẫu nhiên không xuyên vật cản, không ra khỏi biên', () => {
    const rng = makeRng(7);
    let worst = -Infinity;
    for (const r of [0.38, 0.46, 0.72]) for (let run = 0; run < 12; run++) {
      const p = { x: a.spawn.x, y: 0, z: a.spawn.z };
      c.resolve(p, r);
      let yaw = rng() * 6.28;
      for (let i = 0; i < 2500; i++) {
        if (rng() < 0.04) yaw = rng() * 6.28;
        const step = rng() < 0.02 ? 7.2 : rng() < 0.05 ? 1.6 : 0.14;
        c.move(p, Math.sin(yaw) * step, Math.cos(yaw) * step, r);
        const k = Math.max(c.boundaryDistance(p.x, p.z) + r, ...c.near(p.x, p.z).map((q) => CollisionWorld.penetration(q, p.x, p.z, r)));
        worst = Math.max(worst, k);
        if (!Number.isFinite(c.heightAt(p.x, p.z))) worst = Infinity;
      }
    }
    expect(worst).toBeLessThan(0.05);
  }, 30000);
  it('cao độ liền mạch dọc mọi lối đi và mặt cầu, đúng mặt bằng', () => {
    if (!plot) return;
    const { main, sides } = SITES[plot];
    for (const [p, q] of [main, ...sides.map((s) => [main[s.from], ...s.nodes])].flatMap((l) => l.slice(1).map((b, i) => [l[i], b] as const))) {
      const l = Math.hypot(q.x - p.x, q.z - p.z), lo = Math.min(p.y, q.y) - (q.span ? 0.95 : 0.12), hi = Math.max(p.y, q.y) + (q.span ? 2.6 : 0.12);
      for (const off of [-1.2, 0, 1.2]) for (let o = 0, last = NaN; o <= l; o += 0.05) {
        const h = c.heightAt(p.x + ((q.x - p.x) * o - (q.z - p.z) * off) / l, p.z + ((q.z - p.z) * o + (q.x - p.x) * off) / l), at = `${p.x},${p.z} → ${q.x},${q.z} quãng ${o.toFixed(2)} lệch ${off}`;
        if (Math.abs(h - last) > 0.08) throw new Error(`nấc ${(h - last).toFixed(3)} ở ${at}`);
        // Sát nút thì mép đường đã sang thang của đoạn bên cạnh, nên chỉ xét cao độ ở khoảng giữa
        if (o > 2 && o < l - 2 && (h < lo || h > hi)) throw new Error(`cao ${h.toFixed(2)} ngoài ${lo}..${hi} ở ${at}`);
        last = h;
      }
    }
  });
  it('đi bộ được từ điểm xuất hiện tới mọi trận và cổng', () => {
    const cell = 0.4, seen = new Map<string, [number, number]>(), q: [number, number][] = [[0, 0]];
    const world = (i: number, j: number): [number, number] => [a.spawn.x + i * cell, a.spawn.z + j * cell];
    seen.set('0,0', world(0, 0));
    while (q.length) {
      const [i, j] = q.pop() as [number, number];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj, k = `${ni},${nj}`, [nx, nz] = world(ni, nj);
        if (seen.has(k) || c.boundaryDistance(nx, nz) + 0.38 > 0 || c.near(nx, nz).some((o) => CollisionWorld.penetration(o, nx, nz, 0.38) > 0)) continue;
        seen.set(k, [nx, nz]);
        q.push([ni, nj]);
      }
    }
    const near = (x: number, z: number, d: number): boolean => [...seen.values()].some(([sx, sz]) => Math.hypot(sx - x, sz - z) < d);
    for (const e of a.encounters) expect(near(e.x, e.z, 1.5), e.id).toBe(true);
    if (a.portal) expect(near(a.portal.x, a.portal.z, 2.7)).toBe(true);
    if (a.shrine) expect(near(a.shrine.x, a.shrine.z, 2.4)).toBe(true);
    // Giữa bãi ốc đảo là hồ nước nên chỉ cần tới được mép
    if (plot) for (const q of SITES[plot].sides) { const n = q.nodes[q.nodes.length - 1]; expect(near(n.x, n.z, 4), `nhánh ${n.x},${n.z}`).toBe(true); }
  });
});
describe('kinh tế', () => {
  it('Linh Thạch trên đường chính trước Boss cuối cộng nhiệm vụ tới Kết Đan và ba bí cảnh đầu đủ học mọi chiêu của một đường tu', () => {
    const quests = CHAPTERS.filter((c) => c.at <= 2).reduce((s, c) => s + (c.prize.stones ?? 0), 0), caves = 3 * 70, total = quests + caves + AREAS.flatMap((a) => a.encounters).filter((e) => e.id !== 'huashan:1').flatMap((e) => e.spawns).reduce((s, x) => s + ENEMIES[x.kind].stones, 0);
    expect(total).toBeGreaterThanOrEqual(minimumCostAllSkills());
  });
});

describe('Bí Cảnh và động phủ', () => {
  it('quân bí cảnh đứng ở chỗ hợp lệ, số hiệu trận không trùng, đúng một Boss cuối', () => {
    for (const id of CAVE_IDS) {
      const { site } = CAVES[id], a = site ? (SITED[site] ??= buildWild({ site })) : (AREAS.find((q) => q.id === CAVES[id].area) as Area), fights = caveFights(id);
      expect(new Set(fights.map((f) => f.id)).size).toBe(fights.length);
      expect(fights[fights.length - 1].boss).toBe(true);
      for (const f of fights) for (const s of f.spawns) expect(deepest(a.collision, s.x, s.z, ENEMIES[s.kind].radius), `${id} ${f.id} ${s.kind}`).toBeLessThan(0.05);
    }
  });
  it('động phủ: tới được mọi luống, linh mạch, linh tuyền và nhà', () => {
    const c = buildHome().collision, ok = (x: number, z: number, d: number): boolean => { for (let a = 0; a < 6.28; a += 0.2) for (let r = 0; r <= d; r += 0.3) if (deepest(c, x + Math.sin(a) * r, z + Math.cos(a) * r, 0.38) < 0) return true; return false; };
    for (const b of BEDS) expect(ok(b.x, b.z, 1.8)).toBe(true);
    expect(ok(VEIN_AT.x, VEIN_AT.z, 2.5) && ok(SPRING_AT.x, SPRING_AT.z, SPRING_AT.r + 1.2) && ok(HUT_AT.x, HUT_AT.z, 2.7)).toBe(true);
  });
});

describe('mặt bằng các màn', () => {
  it('hai đầu cầu bằng độ cao, bãi cuối ở độ cao 0, hai đoạn đường không kề nhau thì không chồng lên nhau', () => {
    for (const [id, s] of Object.entries(SITES)) {
      expect(s.main[s.main.length - 1].y, id).toBe(0);
      const segs = [s.main, ...s.sides.map((q) => [s.main[q.from], ...q.nodes])].flatMap((c) => c.slice(1).map((b, i) => [c[i], b] as const));
      for (const [a, b] of segs) if (b.span) expect(Math.abs(a.y - b.y), `${id} cầu`).toBeLessThan(0.01);
      for (const [i, [a, b]] of segs.entries()) for (const [c, d] of segs.slice(i + 1)) {
        if (a === c || a === d || b === c || b === d) continue;
        for (let u = 0; u <= 1; u += 0.1) for (let v = 0; v <= 1; v += 0.1) { const r = a.r + (b.r - a.r) * u + c.r + (d.r - c.r) * v, l = Math.hypot(a.x + (b.x - a.x) * u - c.x - (d.x - c.x) * v, a.z + (b.z - a.z) * u - c.z - (d.z - c.z) * v); if (l < r) expect(Math.abs(a.y + (b.y - a.y) * u - c.y - (d.y - c.y) * v), `${id} (${a.x},${a.z}) chạm (${c.x},${c.z})`).toBeLessThan(1.5); }
      }
    }
  });
});
describe('vòng chắn võ đài', () => {
  const c = AREAS[2].collision, at = SITES.hoa.main[SITES.hoa.main.length - 1], R = 0.42;
  it('mặt sân trong vòng bằng phẳng, không có chỗ sụp', () => { for (let r = 0; r <= BOUT.ring - R; r += 0.2) for (let i = 0; i < 360; i++) { const a = (i / 180) * Math.PI, y = c.heightAt(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r); expect(Math.abs(y), `cách tâm ${r}, góc ${i}`).toBeLessThan(0.25); } });
  it('đi, lướt, đẩy lùi, đáp xuống chỗ nào cũng không ra khỏi vòng', () => {
    const rng = makeRng(11);
    c.ring = { x: at.x, z: at.z, r: BOUT.ring };
    let out = -Infinity;
    const far = (p: { x: number; z: number }): number => Math.hypot(p.x - at.x, p.z - at.z) + R - BOUT.ring;
    for (let run = 0; run < 20; run++) {
      const p = { x: at.x, y: 0, z: at.z };
      for (let i = 0; i < 400; i++) { const a = rng() * 6.28, d = rng() < 0.15 ? 8 : 0.3; c.move(p, Math.sin(a) * d, Math.cos(a) * d - (i % 3 ? 0.2 : 0), R); out = Math.max(out, far(p)); }
      const q = { x: at.x + (rng() - 0.5) * 60, y: 0, z: at.z + (rng() - 0.5) * 60 };
      c.resolve(q, R); out = Math.max(out, far(q));
    }
    expect(out).toBeLessThan(0.05);
    // Co vòng lúc đang đứng yên sát mép: bị đẩy vào theo
    const p = { x: at.x + 17, y: 0, z: at.z };
    c.ring.r = BOUT.ringEnd; c.resolve(p, R); expect(far(p) + BOUT.ring - BOUT.ringEnd).toBeLessThan(0.05);
    c.ring = null; expect(c.boundaryDistance(at.x, at.z - 25)).toBeLessThan(0);
  });
});
