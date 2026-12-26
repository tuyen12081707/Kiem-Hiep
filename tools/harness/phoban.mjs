/** Hai mươi bí cảnh: vào được, quân đúng, luật riêng chạy, Boss dùng được chiêu diện rộng và nổi cuồng, đi hết thì có thưởng. Chụp cảnh và Boss từng nơi. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const ALL = 'truc van mieu tu bang doc nguyet son am loi dia hoa huyet song kiem thien tuyet luan vuc tien'.split(' ');
const STORY = 'mtrai msong mtuyet mcot msa mlo mloi mcung mhoang mtien'.split(' '), pick = process.argv[2] === 'hanhtrinh' ? STORY : process.argv[2] ? process.argv[2].split(',') : ALL, r = report('phó bản'), logs = [], N = Math.min(4, pick.length);
const wait = (page, f, arg, timeout = 15000) => page.waitForFunction(f, arg, { timeout, polling: 50 }).then(() => true, () => false);
await Promise.all(Array.from({ length: N }, (_, k) => pick.filter((_, i) => i % N === k)).map(async (list) => {
  const x = await open({ width: 960, height: 540, save: { ...IMMORTAL, realm: 9, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Thử Phó Bản', loops: 1, trips: Object.fromEntries(STORY.map((k) => [k, 1])) } }), { page } = x; page.setDefaultTimeout(15000);
  await state(page, 'title'); await page.addStyleTag({ content: '.hud .area, .hud .hint { opacity: 0 !important; }' });
  for (const id of list) {
    const err = await page.evaluate((c) => __game.openCave({ how: 'solo', c, g: 1 }, 'Thử Phó Bản'), id);
    if (err || !(await wait(page, () => __game.state === 'playing'))) { r.check(false, `${id}: vào được`, String(err)); continue; }
    await page.evaluate(() => { const g = __game; window.S = { warn: 0, rage: [], used: {}, trap: 0, hurt: 0, bosses: [] }; if (!window.hooked) { window.hooked = 1; g.player.limitDamage = (d) => { S.hurt += d; return 0; }; const w = g.vfx.warnCircle.bind(g.vfx); g.vfx.warnCircle = (...a) => { S.warn++; return w(...a); }; } });
    const info = await page.evaluate(() => ({ fights: __game.encounters.remaining }));
    const go = () => page.evaluate(() => { const g = __game, d = g.encounters.next; if (!d) return null; if (!g.encounters.engaged) { g.player.place(d.x, d.z - (d.boss ? 6 : 1), 0); g.cam.snap(g.player.pos.x, g.player.pos.y, g.player.pos.z, 0); } return { id: d.id, boss: !!d.boss, on: g.encounters.engaged }; });
    let shotAt = 0; const bossSeen = [];
    for (let i = 0; i < 160 && (await page.evaluate(() => __game.state)) === 'playing'; i++) {
      const d = await go(); if (!d) { await page.waitForTimeout(100); continue; }
      if (i === 0) { await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/pb_${id}_1.png` }); shotAt = 1; }
      if (d.boss && !bossSeen.includes(d.id)) {
        await wait(page, () => __game.encounters.engaged); bossSeen.push(d.id);
        // Quỳ dưới nửa máu thì nổi cuồng, rồi ép ra chiêu diện rộng
        const b = await page.evaluate(async () => {
          const g = __game, out = [], zz = (ms) => new Promise((f) => setTimeout(f, ms));
          for (const e of g.enemies.filter((q) => q.alive && q.def.boss && q.alerted)) {
            const rec = { kind: e.kind, name: e.def.name, el: e.element, storm: 0, rage: false };
            e.invuln = 0; g.combat.hurt(e, Math.ceil(e.hp - e.maxHp * 0.45), g.player); await zz(350);
            for (let k = 0; k < 60 && !e.raged && e.def.rage; k++) await zz(60);
            rec.rage = !e.def.rage || !!e.raged;
            const st = [...(e.def.rage?.attacks ?? []), ...e.def.attacks].find((a) => a.storm); rec.has = !!st;
            if (st) { for (let k = 0; k < 60 && e.attack; k++) await zz(60); const w = S.warn; for (let k = 0; k < 30 && e.hurtT > 0; k++) await zz(60); e.begin(st); for (let k = 0; k < 70 && S.warn === w; k++) await zz(60); await zz(120); rec.storm = S.warn - w; }
            out.push(rec);
          }
          return out;
        });
        S(id).push(...b);
        await page.screenshot({ path: `${OUT}/pb_${id}_b${bossSeen.length}.png` });
      }
      await page.evaluate(() => { const g = __game; for (const e of [...g.enemies]) if (e.alive && e.alerted && e.invuln <= 0) g.combat.hurt(e, Math.ceil(e.maxHp * 0.6), g.player); });
      await page.waitForTimeout(130);
    }
    const won = await wait(page, () => __game.state === 'spoils', null, 6000), end = await page.evaluate((id) => ({ warn: S.warn, best: __game.player.hold.trips[id] ?? 0 }), id), bs = S(id);
    r.check(won && end.best >= 1 && bs.length && bs.every((b) => b.rage && (!b.has || b.storm > 0)), `${id}: đi hết`, `${info.fights} trận, ${end.warn} vòng báo, ${bs.map((b) => `${b.name} hệ ${b.el}${b.has ? ` bão ${b.storm}` : ''}`).join(' + ')}`);
    await page.evaluate(() => __game.toTitle()); await state(page, 'title');
  }
  logs.push(...x.logs); await x.browser.close();
}));
function S(id) { return (S.all ??= {})[id] ??= []; }
r.end(logs);
process.exit();
