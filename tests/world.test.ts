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

const AREAS: Area[] = [buildBambooForest(), buildAncientTemple(), buildHuaShan(), buildTown(), buildHome()];
/** Mười màn sau Hoa Sơn, mỗi màn mang theo trận của mình. */
const WILD = STORY_IDS.map((id): Area => { const a = buildWild(CAVE_LOOKS[id]); a.encounters = caveFights(id); return a; });
const SITED: Partial<Record<SiteId, Area>> = {};
const deepest = (c: CollisionWorld, x: number, z: number, r: number): number => Math.max(c.boundaryDistance(x, z) + r, ...c.colliders.map((k) => CollisionWorld.penetration(k, x, z, r)));

describe.each([...AREAS.map((a) => [a.id, a] as const), ...WILD.map((a) => [a.name, a] as const)])('khu vực %s', (_id, a) => {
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
