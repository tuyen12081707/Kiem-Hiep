/** Chụp mọi nhân vật trong phòng chụp studio.html và kiểm tra lưới: đủ xương, đủ mảnh, không có số hỏng. */
import { open, OUT, report } from './browser.mjs';

const r = report('nhân vật'), { browser, page, logs } = await open({ path: 'tools/harness/studio.html', width: 1600, height: 900 });
await page.waitForFunction(() => window.studio?.ready);
const info = await page.evaluate(async () => {
  await studio.load();
  const out = {};
  const measure = (id, add) => {
    studio.clear(); add(); studio.pose(0, null);
    let bones = 0, nan = 0, skinned = 0;
    studio.rigs()[0].root.traverse((o) => { if (o.isBone) bones++; if (o.isSkinnedMesh) { skinned++; for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) nan++; } });
    studio.shot(0, 1.2, 5, 0, 1, 0);
    out[id] = { bones, skinned, nan, ...studio.tris() };
  };
  for (const s of ['m', 'f']) measure(`hero_${s}`, () => studio.hero(studio.defaultAvatar(s)));
  for (const k of ['bandit', 'archer', 'assassin', 'ironPalm', 'bloodSwordLord', 'bloodClone']) measure(k, () => studio.enemy(k));
  return out;
});
for (const [id, i] of Object.entries(info)) r.check(i.bones >= 17 && i.skinned >= 1 && i.nan === 0 && i.tris > 5000 && i.tris < 400000, id, `${i.bones} xương, ${i.skinned} lưới, ${Math.round(i.tris / 1000)}k tam giác`);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
await page.evaluate(() => { studio.clear(); ['m', 'f'].forEach((s, i) => { studio.hero({ ...studio.defaultAvatar(s), hat: false }, i * 0.75 - 0.375, 0.15); studio.pose(i, null); }); studio.shot(0, 1.6, 2.1, 0, 1.55, 0); });
await shot('chars_mat');
await page.evaluate(() => { studio.clear(); ['bandit', 'archer', 'assassin', 'ironPalm', 'bloodSwordLord'].forEach((k, i) => { studio.enemy(k, (i - 2) * 1.5, 0.2); studio.pose(i, null); }); studio.shot(0, 1.4, 7.4, 0, 1.05, 0); });
await shot('chars_dich');
await page.evaluate(() => { studio.clear(); ['slash1', 'slash3', 'thrust', 'spin', 'backflip', 'plunge'].forEach((c, i) => { studio.hero({ ...studio.defaultAvatar(i % 2 ? 'f' : 'm'), hat: false, outfit: i }, (i - 2.5) * 1.75, 0.5); studio.pose(i, c, 1.5); }); studio.shot(0, 1.5, 10, 0, 1, 0); });
await shot('chars_tuthe');
r.end(logs);
await browser.close();
