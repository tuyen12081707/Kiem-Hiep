/** Bảy kiểu đánh theo binh khí: tầm, nhịp, sát thương, cơ chế riêng, ba chiêu Q E R, biến chiêu của Q, và nhìn thấy tia bay. `node tools/harness/arms.mjs [cung]` chạy một kiểu. */
import { arena } from './arena.mjs';
import { IMMORTAL, open, report } from './browser.mjs';

const only = process.argv[2] ?? '', r = report('kiểu đánh'), logs = [];
// [kiểu, số thứ tự nhân vật, khoảng cách phải đánh tới]
const LIST = [['kiem', 0, 2], ['thuong', 3, 2.8], ['trong', 4, 2.3], ['song', 7, 1.9], ['cung', 12, 11], ['truong', 5, 8], ['phi', 21, 5]].filter(([a]) => !only || a === only);
const out = {};
for (let i = 0; i < LIST.length; i += 3) await Promise.all(LIST.slice(i, i + 3).map(async ([arms, hero, dist]) => {
  const { browser, page, logs: l } = await open({ width: 960, height: 540, save: { ...IMMORTAL, realm: 1, skills: ['combo', 'wave', 'dash', 'swords'], upgrades: { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 }, avatar: { hero, outfit: 0 } } });
  const shot = await arena(page);
  await page.evaluate((d) => { T.reset(d, 1); T.tap('LMB'); T.until(() => T.g.player.attack?.phase === 'active', 60); T.step(9); }, dist); await shot(`arms_${arms}1`);
  await page.evaluate((d) => { const p = T.g.player; T.reset(d, 3); for (let i = 0; i < 3; i++) { T.tap('LMB'); T.until(() => p.attack?.phase === 'recovery', 90); if (i === 2) break; T.step(3); } }, dist); await shot(`arms_${arms}3`);
  await page.evaluate((d) => { T.reset(d, 3); T.tap('KeyQ'); T.step(22); }, dist); await shot(`arms_${arms}q`);
  const far = arms === 'kiem' ? 5 : Math.max(3.4, dist * 0.7);
  await page.evaluate((d) => { T.reset(d, 3); T.tap('KeyE'); T.step(13); }, far); await shot(`arms_${arms}e`);
  await page.evaluate((d) => { T.reset(d, 3); T.tap('KeyR'); T.step(48); }, Math.min(6, dist + 1)); await shot(`arms_${arms}r`);
  await page.evaluate(() => { T.step(70); }); await shot(`arms_${arms}r2`);
  out[arms] = await page.evaluate((d) => {
    const p = T.g.player, dps = (dist, n, sec) => { const f = T.reset(dist, n), hp = f.map((e) => e.hp = e.maxHp = 1e6); f.forEach((e) => { e.addPosture = () => false; }); let mp = p.mp = 0; for (let i = 0; i < sec * 60; i++) { if (i % 4 === 0) T.tap('LMB'); p.pos.x = T.at[0]; T.step(1); mp = Math.max(mp, p.mp); } return Math.round(f.reduce((s, e, i) => s + hp[i] - e.hp, 0) / sec); };
    const one = dps(d, 1, 6), three = dps(d, 3, 6); T.reset(d, 1); const [e] = T.reset(d, 1), hp = e.hp; T.tap('KeyQ'); T.step(110); const wave = Math.round(hp - e.hp), used = [...T.used];
    const f = T.reset(d, 1); T.kd('KeyD'); T.tap('ShiftLeft'); T.step(10); T.tap('LMB'); T.ku('KeyD'); T.step(2); const snap = p.attack?.def.id; T.step(120);
    // Một chiêu trọn vẹn lên một và ba mục tiêu đứng yên, không tính phá thế
    const cast = (keys, dist, n, after = 190) => { T.g.skills.reset(); const f = T.reset(dist, n), h = f.map((e) => e.hp = e.maxHp = 1e6); f.forEach((e) => { e.addPosture = () => false; }); T.used.length = 0; p.mp = p.maxMp; for (const k of keys.slice(0, -1)) T.kd(k); T.tap(keys.at(-1)); T.step(2); for (const k of keys.slice(0, -1)) T.ku(k); T.step(after); return [Math.round(f.reduce((s, e, i) => s + h[i] - e.hp, 0)), T.used[0], Math.round(f[0].pos.distanceTo(p.pos) * 10) / 10, p.state === 'free' && !p.attack]; };
    const near = Math.min(d, 6), art = { e: cast(['KeyE'], Math.min(near, 3.4), 1), r: cast(['KeyR'], near, 1, 260), r3: cast(['KeyR'], near, 3, 260), wq: cast(['KeyW', 'KeyQ'], near, 1), sq: cast(['KeyS', 'KeyQ'], Math.min(near, 3), 1), aq: cast(['KeyA', 'KeyQ'], Math.min(near, 2.2), 1) };
    return { art, one, three, wave, used, snap, live: T.g.projectiles.shots.filter((s) => s.active).length, free: p.state === 'free' && !p.attack };
  }, dist);
  logs.push(...l); await browser.close();
}));
for (const [k, v] of Object.entries(out)) r.check(v.one > 0 && v.wave > 0 && v.live === 0 && v.free && v.used.length === 1 && Object.values(v.art).every((a) => a[0] > 0 && a[1] && a[3]), k, JSON.stringify(v));
if (!only) {
  r.check(['cung', 'truong', 'phi'].every((k) => out[k].one < out.kiem.one && out[k].one > out.kiem.one * 0.35), 'đánh xa nhẹ tay hơn cận chiến nhưng vẫn đáng dùng', Object.entries(out).map(([k, v]) => `${k} ${v.one}/${v.three}`).join(', '));
  r.check(['cung', 'truong', 'phi'].every((k) => /combo3/.test(out[k].snap)), 'né xong bắn ngay nhát mạnh'); r.check(new Set(Object.values(out).map((v) => v.used[0])).size === 7, 'chiêu Q mỗi binh khí một tên');
  r.check(['e', 'r', 'wq', 'sq', 'aq'].every((k) => new Set(Object.values(out).map((v) => v.art[k][1])).size === 7), 'E, R và ba biến chiêu của Q mỗi binh khí một tên');
  const ult = Object.values(out).map((v) => v.art.r[0]).sort((a, b) => a - b);
  r.check(ult.at(-1) < ult[0] * 2.2, 'uy lực R giữa các binh khí không lệch quá xa', ult.join(', '));
}
r.end(logs);
