/** Đi bộ thật trên mọi mặt bằng: điểm hiện, chỗ đứng của người giao việc và đồng đội, chạy tới mọi bãi đánh, mọi nhánh rẽ, tượng nghỉ và cổng, đẩy ngang trên từng cây cầu. node tools/harness/dibo.mjs [khu,khu] */
import { IMMORTAL, open, report, state } from './browser.mjs';
const STORY = 'mtrai msong mtuyet mcot msa mlo mloi mcung mhoang mtien'.split(' '), ALL = ['bamboo', 'temple', 'huashan', ...STORY], want = process.argv[2]?.split(',') ?? ALL;
const r = report('đi bộ'), logs = [], save = { ...IMMORTAL, realm: 6, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Đi Bộ', loops: 1, trips: Object.fromEntries(STORY.map((c) => [c, 1])) };
const enter = (page, c) => page.evaluate((c) => (['bamboo', 'temple', 'huashan'].includes(c) ? __game.begin({ ...__game.input.loadProgress(), area: c, cleared: [] }) : __game.openCave({ how: 'solo', c, g: 1 }, 'Đi Bộ')), c);
async function one(page, c) {
  await enter(page, c); await page.waitForFunction((c) => __game.state === 'playing' && (__game.cave?.meta.c === c || __game.world.area.id === c), c); await page.waitForTimeout(300);
  const at = await page.evaluate(async () => {
    const g = __game, a = g.world.area, w = g.collision, { SITES } = await import('/src/core/sites.ts'), id = g.auto.site, s = SITES[id];
    window.__di = { id, bad: [], far: 0, air: 0, n: 0, jolt: [], hop: [] };
    const deep = (x, z, r) => Math.max(w.boundaryDistance(x, z) + r, ...w.near(x, z).map((k) => { const p = { x, y: 0, z }; w.resolve(p, r); return Math.hypot(p.x - x, p.z - z); }), 0), b = a.spawn, off = [];
    // Đồng đội hiện lệch nhau tối đa một bước quanh điểm vào
    for (const d of [-1, 0, 1]) { const k = deep(b.x + d, b.z, 0.38); if (k > 0.05) off.push(`điểm vào ${d}: ${k.toFixed(2)}`); }
    const f = g.folk?.here; if (f) { const { npcAt } = await import('/src/core/npcs.ts'), n = f.npc, x = n.at?.[0] ?? b.x + Math.sin(b.yaw) * 2.2 - Math.cos(b.yaw) * 2.9, z = n.at?.[1] ?? b.z + Math.cos(b.yaw) * 2.2 + Math.sin(b.yaw) * 2.9; const k = Math.hypot(f.foe.pos.x - x, f.foe.pos.z - z), y = f.foe.pos.y - w.heightAt(f.foe.pos.x, f.foe.pos.z); if (k > 0.05 || Math.abs(y) > 0.02) off.push(`${n.name} lệch ${k.toFixed(2)} m, cao ${y.toFixed(2)}`); void npcAt; }
    const goals = [...s.sides.map((q, i) => [`nhánh ${i + 1}`, q.nodes[q.nodes.length - 1]]), ...s.main.map((n, i) => [`nút ${i}`, n]).filter(([, n], i) => n.fight || i === s.main.length - 1), a.shrine && ['tượng nghỉ', a.shrine], a.portal && ['cổng', a.portal]].filter(Boolean).map(([k, n]) => ({ k, x: n.x, z: n.z, near: 2.7 + Math.max(0, deep(n.x, n.z, 0.38)) })); // giữa ốc đảo là hồ nước: đứng sát bờ là tới
    goals.sort((p, q) => p.z - q.z);
    return { id, off, goals };
  });
  r.check(!at.off.length, `${at.id}: chỗ hiện và người giao việc đứng thoáng`, at.off.join('; '));
  const lost = [];
  for (const g of at.goals) {
    const d = await page.evaluate(async (t) => {
      const g = __game, p = g.player, w = g.collision, o = window.__di; let best = 99, still = 0;
      for (let round = 0; round < 90; round++) {
        // Hạ Huyết Ma Kiếm Tôn là hết truyện, game dừng: cất hắn đi, chỉ thử đường
        if (o.id === 'hoa') for (const e of [...g.enemies]) if (e.kind === 'bloodSwordLord') { g.enemies.splice(g.enemies.indexOf(e), 1); e.dispose(); }
        for (const e of [...g.enemies]) if (e.alive && e.distTo(p.pos) < 26) { e.invuln = 0; g.combat.hurt(e, 1e7, p); }
        p.hp = p.maxHp; g.boardT = 1e9; if (!g.auto.goal) g.auto.walk(t.x, t.z);
        // Máy quay bám cao độ của người theo cùng công thức với CameraRig, nên đo độ khựng của máy quay chứ không phải của bàn chân
        o.cam ??= p.pos.y; if (Math.abs(o.cam - p.pos.y) > 2) o.cam = p.pos.y;
        for (let i = 0, v = null; i < 60; i++) {
          const x = p.pos.x, z = p.pos.z; g.behind(1 / 60); const m = Math.hypot(p.pos.x - x, p.pos.z - z), dy = (p.pos.y - o.cam) * (1 - Math.exp(-9 / 60)); o.cam += dy; o.leap = !p.grounded && (o.leap || p.vy > 2);
          if (p.state !== 'free' || m > 0.5 || o.leap || v === null) { v = dy; continue; }
          o.n++; if (!p.grounded) { o.air++; o.hop.push(`${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); } o.jolt.push([Math.abs(dy - v), `${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`]); v = dy;
          const h = w.heightAt(p.pos.x, p.pos.z), out = w.boundaryDistance(p.pos.x, p.pos.z) + 0.38; if (p.pos.y < h - 0.02 || out > 0.05) o.bad.push(`${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`);
        }
        const d = Math.hypot(t.x - p.pos.x, t.z - p.pos.z); if (d < t.near) return d; if (d < best - 0.3) { best = d; still = 0; } else if (++still > 25) return d;
        if (round % 10 === 9) await new Promise((f) => setTimeout(f));
      }
      return best;
    }, g);
    if (d >= g.near) lost.push(`${g.k} còn ${d.toFixed(1)} m`);
  }
  const o = await page.evaluate(async () => {
    const g = __game, p = g.player, w = g.collision, o = window.__di; g.auto.restart(); const { SITES } = await import('/src/core/sites.ts'), s = SITES[o.id], pairs = [s.main, ...s.sides.map((q) => [s.main[q.from], ...q.nodes])].flatMap((c) => c.slice(1).map((b, i) => [c[i], b])).filter(([, b]) => b.span), side = [];
    for (const [a, b] of pairs) {
      const l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      // Đẩy ngang hết sức trên cả chiều dài cầu: phải dừng trong lan can, chân vẫn trên mặt cầu
      for (let k = 0.1; k <= 0.9; k += 0.1) for (const d of [-1, 1]) { p.place(a.x + ux * l * k, a.z + uz * l * k, 0); const y0 = p.pos.y; for (let i = 0; i < 80; i++) { p.moveBy(-uz * d * 0.12, ux * d * 0.12); g.behind(1 / 60); } const c = Math.abs((p.pos.x - a.x) * -uz + (p.pos.z - a.z) * ux); side.push(c); if (c > 2.2 || c < 1.4 || Math.abs(p.pos.y - y0) > 0.35) o.bad.push(`cầu ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} lệch ${c.toFixed(2)} hạ ${(y0 - p.pos.y).toFixed(2)}`); }
    }
    const j = o.jolt.sort((a, b) => a[0] - b[0]); return { bad: o.bad, n: o.n, air: o.n ? (o.air / o.n) * 100 : 100, j99: (j[Math.floor(j.length * 0.99)]?.[0] ?? 0) * 100, jm: (j.at(-1)?.[0] ?? 0) * 100, worst: j.slice(-60).reverse().map((q) => `${(q[0] * 100).toFixed(1)}@${q[1]}`), hop: o.hop, spans: pairs.length, lo: Math.min(...side), hi: Math.max(...side) };
  });
  r.check(!lost.length, `${at.id}: chạy tới đủ ${at.goals.length} nơi`, lost.join('; ')); r.check(!o.bad.length, `${at.id}: không lọt sàn, không ra khỏi lối`, o.bad.length ? `${o.bad.length} lần: ${o.bad.slice(0, 5).join(' | ')}` : `${o.n} nhịp${o.spans ? `, ${o.spans} cầu, đẩy ngang dừng cách tim ${o.lo.toFixed(2)}..${o.hi.toFixed(2)} m` : ''}`);
  r.check(o.air < 0.3 && o.jm < 2, `${at.id}: chạy êm, chân luôn chạm đất`, `hụt chân ${o.air.toFixed(2)}%, máy quay khựng dọc 99% dưới ${o.j99.toFixed(2)} cm, nhất ${o.jm.toFixed(2)} cm mỗi nhịp${o.air >= 0.3 || o.jm >= 2 ? `; hụt ở ${o.hop.slice(0, 6).join(' | ')}; khựng ở ${o.worst.slice(0, 8).join(' | ')}` : ''}`); if (process.env.CHI_TIET) console.log(at.id, o.worst.join(' '), '\n', o.hop.join(' '));
}
const lanes = [0, 1, 2].map((k) => want.filter((_, i) => i % 3 === k)).filter((l) => l.length);
await Promise.all(lanes.map(async (l) => { const x = await open({ width: 640, height: 360, save }), { page } = x; page.setDefaultTimeout(60000); for (const c of l) { await page.reload(); await state(page, 'title'); await one(page, c).catch((e) => r.check(false, c, String(e).slice(0, 300))); } logs.push(...x.logs); await x.browser.close(); }));
r.end(logs);
process.exit();
