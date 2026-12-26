/** Cảm giác đánh: phản kích sau khi đỡ, chém rơi ám khí, vùng báo đòn, tiếng thật; thẻ chúc phúc trong tháp; bế quan. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const only = process.argv[2] ?? '', on = (n) => !only || only === n, r = report(`Cảm giác đánh${only ? ` ${only}` : ''}`), logs = [];
const save = (o = {}) => ({ ...IMMORTAL, realm: 4, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Lục Vô Trần', ...o });
const wait = (page, f, arg, timeout = 9000) => page.waitForFunction(f, arg, { timeout, polling: 30 }).then(() => true, () => false);
const start = async (o) => { const x = await open({ save: save(o) }), { page } = x; page.setDefaultTimeout(12000); await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing'); return x; };
const ring = (page, kinds, dist = 2.2) => page.evaluate(([kinds, dist]) => { const g = __game; for (const e of g.enemies) e.dispose(); g.enemies.length = 0; g.player.limitDamage = () => 0; return kinds.map((k, i) => { const e = g.spawnEnemy(k, g.player.pos.x + (i - (kinds.length - 1) / 2) * 3, g.player.pos.z + dist); e.alert(); e.yaw = Math.PI; return e.netId; }).length; }, [kinds, dist]);
const jobs = [];
if (on('phan')) jobs.push((async () => {
  const x = await start(), { page } = x;
  await page.mouse.click(400, 300);
  r.check(await wait(page, () => __game.audio.real >= 20), 'nạp đủ tiếng thật', `${await page.evaluate(() => __game.audio.real)} tiếng`);
  for (const [name, need] of [['đỡ', 'block'], ['gạt', 'parry']]) {
    await page.waitForTimeout(700); await ring(page, ['bandit'], 1.8);
    const got = await page.evaluate((need) => new Promise((ok) => { const g = __game, e = g.enemies[0], p = g.player; p.sincePress = need === 'parry' ? 0.05 : 9; p.guarding = true; p.yaw = 0; const out = g.combat.strike(e, p, e.def.attacks[0], 1, p.center()); ok([out, p.riposteT]); }), need);
    await page.keyboard.press('KeyJ');
    const did = await wait(page, () => __game.skills.moves.last === 'counter' && __game.player.attack?.def.id === 'counter', null, 1500);
    if (need === 'parry') { await page.waitForTimeout(90); await page.screenshot({ path: `${OUT}/feel_counter.png` }); }
    r.check(got[0] === need && got[1] > 0.5 && did, `${name} xong bấm đánh thì ra Phản Kiếm`, `${got[0]} ${got[1].toFixed(2)}s`);
    r.check(await wait(page, () => !__game.enemies[0] || __game.enemies[0].hp < __game.enemies[0].maxHp, null, 2000), `${name}: Phản Kiếm chém trúng`);
    await page.evaluate(() => { __game.skills.moves.last = null; }); await page.waitForTimeout(700);
  }
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(150);
  r.check(await page.evaluate(() => __game.skills.moves.last !== 'counter'), 'không đỡ thì chém thường');
  await ring(page, ['archer'], 9); await page.waitForTimeout(500);
  const cut = await page.evaluate(() => new Promise((ok) => { const g = __game, p = g.player, e = g.enemies[0]; p.yaw = 0; let n = 0; const f = g.projectiles.deflect.bind(g.projectiles); g.projectiles.deflect = (...a) => { const at = f(...a); if (at) n++; return at; }; const def = e.def.attacks.find((a) => a.projectile); let t = 0; const tick = () => { if (t % 14 === 0) { e.yaw = Math.PI; g.projectiles.fire({ type: 'dart', src: e, from: p.center().setZ(p.pos.z + 6), yaw: Math.PI, pitch: 0, speed: 18, life: 2, radius: 0.12, spec: { ...def, ranged: true }, mul: 1, color: e.rig.root.position && g.vfx.light.color }); } if (t % 9 === 0) g.input.press('attack'); if (n || t++ > 240) ok(n); else requestAnimationFrame(tick); }; tick(); }));
  r.check(cut > 0, 'nhát chém làm rơi tên đang bay tới');
  logs.push(...x.logs); await x.browser.close();
})());
if (on('vung')) jobs.push((async () => {
  await Promise.all([['bamboo', 'bandit'], ['temple', 'ironPalm'], ['huashan', 'bloodSwordLord']].map(async ([area, foe]) => {
    const x = await start({ area }), { page } = x;
    await ring(page, [foe], 3.4);
    const n = await page.evaluate(() => __game.enemies[0].def.attacks.length), seen = [];
    for (let i = 0; i < Math.min(n, 4); i++) {
      await page.evaluate((i) => { const g = __game, e = g.enemies[0]; e.cancelAttack(); g.vfx.clear?.(); e.yaw = Math.PI; e.begin(e.def.attacks[i]); }, i);
      await page.waitForTimeout(80);
      seen.push(await page.evaluate(() => { const v = __game.vfx, a = __game.enemies[0].attack; return [a?.def.id, a?.def.kind, !!a?.def.projectile, [...v.fans, ...v.lines, ...v.circles].filter((t) => t.mesh.visible).length]; }));
      await page.waitForTimeout(230);
      if (i < 2) await page.screenshot({ path: `${OUT}/feel_warn_${area}_${i}.png` });
      await page.waitForTimeout(250);
    }
    r.check(seen.every(([, , shot, n]) => shot || n > 0), `${area}: đòn cận chiến nào cũng có vùng báo`, seen.map((s) => `${s[0]}:${s[3]}`).join(' '));
    logs.push(...x.logs); await x.browser.close();
  }));
})());
if (on('thap')) jobs.push((async () => {
  const x = await open({ save: save({ tower: 3, cleared: ['bamboo_palm'] }) }), { page } = x; page.setDefaultTimeout(12000);
  await state(page, 'title'); await page.click('.menu >> text=Vạn Ma Tháp'); await state(page, 'playing');
  const slay = () => page.evaluate(() => { for (const e of [...__game.enemies]) if (e.alive) { e.alert(); __game.combat.hurt(e, 1e7, __game.player); } });
  let ok = false; for (let i = 0; i < 40 && !ok; i++) { await slay(); await page.waitForTimeout(300); ok = (await page.evaluate(() => __game.state)) === 'boon'; }
  await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/feel_boon.png` });
  r.check(ok, 'hết tầng thì hiện ba thẻ chúc phúc'); await page.keyboard.press('Digit2');
  r.check(await wait(page, () => __game.state === 'playing' && __game.player.boons.length === 1), 'chọn thẻ thì được cộng và đi tiếp');
  logs.push(...x.logs); await x.browser.close();
})());
await Promise.all(jobs);
r.end(logs);
process.exit();
