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
// Đế giày ở mọi đòn, mọi pha: không cắm xuống đất quá 3 cm (lúc đổ người nghiêng còn chạm khoảng 2 cm). Và khi xuống bậc thang thì áo choàng, tua kiếm phải hạ theo thân
const sole = await page.evaluate(async () => {
  const { CLIPS } = await import('/src/entities/clips.ts'), { ENEMY_STYLES, avatarStyle } = await import('/src/entities/rigStyles.ts'), { hasModel } = await import('/src/entities/CharacterModels.ts'), out = {}, slip = {}, L = { speed: 0, dirX: 0, dirZ: 1, grounded: true, vy: 0, guard: false, combat: false };
  const styles = { m: avatarStyle(studio.defaultAvatar('m')), f: avatarStyle(studio.defaultAvatar('f')), ...Object.fromEntries(Object.entries(ENEMY_STYLES).filter(([, s]) => hasModel(s.model))) };
  for (const [id, style] of Object.entries(styles)) {
    studio.clear(); studio.add(style); const g = studio.rigs()[0], v = g.root.position.clone(); let low = 0, at = '', jerk = 0, when = ''; const was = { R: g.joints.ftR.quaternion.clone(), L: g.joints.ftL.quaternion.clone() };
    const look = (c) => { g.interpolatePose(1, 1 / 60); g.updateMatrices(); for (const s of ['R', 'L']) { const q = g.joints[`ft${s}`].quaternion, a = q.angleTo(was[s]) * 57.3; was[s].copy(q); if (c && a > jerk) { jerk = a; when = c; } } if (g.joints.body.position.y > 0.03) return; for (const s of ['R', 'L']) for (const k of ['toe', 'heel']) { const y = v.copy(g.model.sole[s][k]).applyMatrix4(g.joints[`ft${s}`].matrixWorld).y; if (y < low) { low = y; at = c; } } };
    for (const c of Object.keys(CLIPS)) { g.stop(0.001); for (let i = 0; i < 20; i++) g.update(1 / 60, L); look(''); g.play(c, 0.4, 0.2, 0.4); for (let i = 0; i < 60; i++) { g.update(1 / 60, L); look(c); } }
    g.stop(0.001); for (let i = 0; i < 120; i++) { g.update(1 / 60, { ...L, speed: 7 }); look(i < 20 ? '' : 'chạy'); }
    out[id] = [low, at, jerk, when];
    let gap = 0, drop = 0; for (let i = 0; i < 90; i++) { g.update(1 / 60, { ...L, speed: 5 }); g.updateMatrices(); g.updateCloth(1 / 60, -1); const y = g.joints.hips.position.y; g.interpolatePose(1, 1 / 60, (x, z) => -0.42 * z); g.offsetCloth(0, 0, 0); g.updateMatrices(); drop = Math.max(drop, y - g.joints.hips.position.y);
      for (const c of g.cloths) { const P = c.mesh.geometry.attributes.position, p = c.anchorPoint(0, v); gap = Math.max(gap, Math.hypot(P.getX(0) + c.mesh.position.x - p.x, P.getY(0) + c.mesh.position.y - p.y, P.getZ(0) + c.mesh.position.z - p.z)); } }
    if (g.cloths.length) slip[id] = [gap, drop];
  }
  studio.clear(); return { out, slip };
});
const deep = Object.entries(sole.out).sort((a, b) => a[1][0] - b[1][0]), stiff = Object.entries(sole.out).sort((a, b) => b[1][2] - a[1][2])[0], loose = Object.entries(sole.slip).sort((a, b) => b[1][0] - a[1][0]);
r.check(deep.length > 10 && deep[0][1][0] > -0.03, `đế giày không lún ở mọi đòn của ${deep.length} kiểu người`, `sâu nhất ${(deep[0][1][0] * 100).toFixed(1)} cm: ${deep[0][0]} ${deep[0][1][1]}`);
r.check(stiff[1][2] < 75, 'cổ chân không giật giữa hai khung hình', `nhanh nhất ${stiff[1][2].toFixed(0)} độ mỗi khung: ${stiff[0]} ${stiff[1][3]}`);
r.check(loose.length > 2 && loose[0][1][0] < 0.02 && loose.some(([, q]) => q[1] > 0.05), 'xuống bậc thang áo choàng và tua kiếm vẫn dính vào thân', `hở nhất ${(loose[0][1][0] * 100).toFixed(1)} cm (${loose[0][0]}), hông hạ tới ${(Math.max(...loose.map(([, q]) => q[1])) * 100).toFixed(0)} cm`);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
await page.evaluate(() => { studio.clear(); ['m', 'f'].forEach((s, i) => { studio.hero({ ...studio.defaultAvatar(s), hat: false }, i * 0.75 - 0.375, 0.15); studio.pose(i, null); }); studio.shot(0, 1.6, 2.1, 0, 1.55, 0); });
await shot('chars_mat');
await page.evaluate(() => { studio.clear(); ['bandit', 'archer', 'assassin', 'ironPalm', 'bloodSwordLord'].forEach((k, i) => { studio.enemy(k, (i - 2) * 1.5, 0.2); studio.pose(i, null); }); studio.shot(0, 1.4, 7.4, 0, 1.05, 0); });
await shot('chars_dich');
await page.evaluate(() => { studio.clear(); ['slash1', 'slash3', 'thrust', 'spin', 'backflip', 'plunge'].forEach((c, i) => { studio.hero({ ...studio.defaultAvatar(i % 2 ? 'f' : 'm'), hat: false, outfit: i }, (i - 2.5) * 1.75, 0.5); studio.pose(i, c, 1.5); }); studio.shot(0, 1.5, 10, 0, 1, 0); });
await shot('chars_tuthe');
r.end(logs);
await browser.close();
