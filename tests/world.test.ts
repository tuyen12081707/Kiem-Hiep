import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ENEMIES } from '../src/core/balance';
import { makeRng } from '../src/core/math';
import type { Area } from '../src/world/Area';
import { buildAncientTemple } from '../src/world/areas/AncientTemple';
import { buildBambooForest } from '../src/world/areas/BambooForest';
import { buildHuaShan } from '../src/world/areas/HuaShan';
import { CollisionWorld } from '../src/world/Collision';
import { minimumCostAllSkills } from './logic.test';

const AREAS: Area[] = [buildBambooForest(), buildAncientTemple(), buildHuaShan()];
const deepest = (c: CollisionWorld, x: number, z: number, r: number): number => Math.max(c.boundaryDistance(x, z) + r, ...c.colliders.map((k) => CollisionWorld.penetration(k, x, z, r)));

describe.each(AREAS.map((a) => [a.id, a] as const))('khu vực %s', (_id, a) => {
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
  it('Linh Thạch trên đường chính trước Boss cuối đủ học mọi chiêu phải mua', () => {
    const total = AREAS.flatMap((a) => a.encounters).filter((e) => e.id !== 'huashan:1').flatMap((e) => e.spawns).reduce((s, x) => s + ENEMIES[x.kind].stones, 0);
    expect(total).toBeGreaterThanOrEqual(minimumCostAllSkills());
  });
});
