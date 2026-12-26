/** Tỷ thí bằng từng binh khí trên máy chủ giả lập (chạy npm run pk trước): mọi chiêu trúng được người thật, không chiêu nào hạ gục ngay, không hút người. `node tools/harness/pkarms.mjs [cung]` */
import { open, report, SAVE, state } from './browser.mjs';

const only = process.argv[2] ?? '', r = report('tỷ thí binh khí'), logs = [], HERO = { thuong: 3, trong: 4, song: 7, cung: 12, truong: 5, phi: 21 };
const g = (p, f, x) => p.evaluate(f, x), save = (hero) => ({ ...SAVE, path: 'kiem', roots: { els: ['kim'], odd: null }, seed: 3, talents: [], pills: 0, realm: 1, avatar: { hero, outfit: 0 } });
const enter = async (page, room) => { await state(page, 'title', 30000); await page.click('text=Tỷ Thí Võ Đài'); await page.fill('[aria-label="Mã phòng"]', room); await page.click('text=Vào phòng bạn bè'); await state(page, 'playing', 30000); };
// [nút, hướng giữ, khoảng cách]
const near = { thuong: 2.6, trong: 2.2, song: 1.8, cung: 5, truong: 5, phi: 3.5 };
const KEYS = [['attack', '', 1], ['wave', '', 1], ['dash', '', 1], ['swords', '', 1], ['wave', 'KeyW', 1], ['wave', 'KeyS', 0.8], ['wave', 'KeyA', 0.8]];
const one = async (k) => {
  const opt = { width: 640, height: 360 }, A = await open({ ...opt, save: save(HERO[k]) }), B = await open({ ...opt, save: save(0) }), a = A.page, b = B.page, room = `v${k}${Date.now().toString(36)}`.slice(0, 12);
  try {
    await enter(a, room); await enter(b, room);
    await Promise.all([a, b].map((p) => p.waitForFunction(() => [...(__game.duel?.foes.values() ?? [])].some((f) => f.alive), null, { timeout: 12000 })));
    const res = {};
    for (const [id, hold, m] of KEYS) {
      const d = id === 'dash' && ['cung', 'truong'].includes(k) ? 2.2 : near[k] * m;
      await g(a, () => { const p = __game.player; p.revive(); p.cancelAttack(); p.place(0, 12, 0); __game.skills.reset(); p.mp = p.maxMp; });
      await g(b, (d) => { const p = __game.player; p.revive(); p.shield = p.maxShield = 0; p.invuln = 0; p.hp = p.maxHp; p.place(0, 12 + d, Math.PI); }, d);
      await a.waitForFunction((d) => { const f = [...__game.duel.foes.values()][0]; return Math.abs(f.pos.z - 12 - d) < 0.3 && f.alive && f.hp > f.maxHp * 0.95; }, d, { timeout: 6000 });
      await g(b, () => { window.__top = 0; const p = __game.player; clearInterval(window.__iv); p.invuln = 0; window.__iv = setInterval(() => { window.__top = Math.max(window.__top, Math.hypot(p.pos.x, p.pos.z - 12)); }, 30); });
      if (hold) await a.keyboard.down(hold);
      await g(a, (id) => { __game.lockTarget = [...__game.duel.foes.values()][0]; __game.player.mp = __game.player.maxMp; __game.input.press(id); }, id);
      await a.waitForTimeout(120); if (hold) await a.keyboard.up(hold);
      await b.waitForTimeout(id === 'swords' ? 3900 : 1500);
      res[id + (hold && `+${hold.at(-1)}`)] = await g(b, () => { const p = __game.player; return +(1 - p.hp / p.maxHp).toFixed(2); });
    }
    const v = Object.values(res);
    r.check(v.every((x) => x > 0 && x < 0.75), k, JSON.stringify(res));
  } catch (e) { r.check(false, k, String(e).slice(0, 300)); } finally { logs.push(...A.logs, ...B.logs); await A.browser.close(); await B.browser.close(); }
};
const list = Object.keys(HERO).filter((k) => !only || k === only);
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one));
r.end(logs);
