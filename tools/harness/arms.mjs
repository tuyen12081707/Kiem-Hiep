/** Sáu kiểu đánh theo binh khí: tầm, nhịp, sát thương, chiêu Q riêng, và nhìn thấy tia bay. `node tools/harness/arms.mjs [cung]` chạy một kiểu. */
import { arena } from './arena.mjs';
import { IMMORTAL, open, report } from './browser.mjs';

const only = process.argv[2] ?? '', r = report('kiểu đánh'), logs = [];
// [kiểu, số thứ tự nhân vật, khoảng cách phải đánh tới]
const LIST = [['kiem', 0, 2], ['trong', 3, 2.3], ['song', 7, 1.9], ['cung', 12, 11], ['truong', 5, 8], ['phi', 10, 5]].filter(([a]) => !only || a === only);
const out = {};
for (let i = 0; i < LIST.length; i += 3) await Promise.all(LIST.slice(i, i + 3).map(async ([arms, hero, dist]) => {
  const { browser, page, logs: l } = await open({ width: 960, height: 540, save: { ...IMMORTAL, realm: 0, skills: ['combo', 'wave'], upgrades: { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 }, avatar: { hero, outfit: 0 } } });
  const shot = await arena(page);
  await page.evaluate(async (id) => { const { ARMS } = await import('/src/core/arms.ts'); T.g.player.arms = ARMS[id]; }, arms);
  await page.evaluate((d) => { T.reset(d, 1); T.tap('LMB'); T.until(() => T.g.player.attack?.phase === 'active', 60); T.step(9); }, dist); await shot(`arms_${arms}1`);
  await page.evaluate((d) => { const p = T.g.player; T.reset(d, 3); for (let i = 0; i < 3; i++) { T.tap('LMB'); T.until(() => p.attack?.phase === 'recovery', 90); if (i === 2) break; T.step(3); } }, dist); await shot(`arms_${arms}3`);
  await page.evaluate((d) => { T.reset(d, 3); T.tap('KeyQ'); T.step(22); }, dist); await shot(`arms_${arms}q`);
  out[arms] = await page.evaluate((d) => {
    const p = T.g.player, dps = (dist, n, sec) => { const f = T.reset(dist, n), hp = f.map((e) => e.hp = e.maxHp = 1e6); f.forEach((e) => { e.addPosture = () => false; }); let mp = p.mp = 0; for (let i = 0; i < sec * 60; i++) { if (i % 4 === 0) T.tap('LMB'); p.pos.x = T.at[0]; T.step(1); mp = Math.max(mp, p.mp); } return Math.round(f.reduce((s, e, i) => s + hp[i] - e.hp, 0) / sec); };
    const one = dps(d, 1, 6), three = dps(d, 3, 6); T.reset(d, 1); const [e] = T.reset(d, 1), hp = e.hp; T.tap('KeyQ'); T.step(110); const wave = Math.round(hp - e.hp), used = [...T.used];
    const f = T.reset(d, 1); T.kd('KeyD'); T.tap('ShiftLeft'); T.step(10); T.tap('LMB'); T.ku('KeyD'); T.step(2); const snap = p.attack?.def.id; T.step(120);
    return { one, three, wave, used, snap, live: T.g.projectiles.shots.filter((s) => s.active).length, free: p.state === 'free' && !p.attack };
  }, dist);
  logs.push(...l); await browser.close();
}));
for (const [k, v] of Object.entries(out)) r.check(v.one > 0 && v.wave > 0 && v.live === 0 && v.free && v.used.length === 1, k, JSON.stringify(v));
if (!only) {
  r.check(['cung', 'truong', 'phi'].every((k) => out[k].one < out.kiem.one && out[k].one > out.kiem.one * 0.35), 'đánh xa nhẹ tay hơn cận chiến nhưng vẫn đáng dùng', Object.entries(out).map(([k, v]) => `${k} ${v.one}/${v.three}`).join(', '));
  r.check(['cung', 'truong', 'phi'].every((k) => /combo3/.test(out[k].snap)), 'né xong bắn ngay nhát mạnh'); r.check(new Set(Object.values(out).map((v) => v.used[0])).size === 6, 'chiêu Q mỗi binh khí một tên');
}
r.end(logs);
