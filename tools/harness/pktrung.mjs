/** Đánh trúng người thật đang di chuyển, đường truyền trễ 80 đến 150 ms mỗi chiều (chạy npm run pk trước): đối thủ đứng yên, lách ngang, chạy vòng quanh sân.
 *  `node tools/harness/pktrung.mjs [kiem thuong cung trong song truong]`: số lần vung, số lần chạm, máu lấy được. */
import { open, report, SAVE, state } from './browser.mjs';

const HERO = { kiem: 0, thuong: 11, cung: 12, trong: 4, song: 7, truong: 5 }, only = process.argv.slice(2), r = report('đánh trúng'), logs = [];
const g = (p, f, x) => p.evaluate(f, x);
const save = (h) => ({ ...SAVE, path: 'kiem', roots: { els: ['kim'], odd: null }, seed: 3, talents: [], pills: 0, realm: 1, avatar: { hero: h, outfit: 0 } });
const enter = async (page, room) => { await state(page, 'title', 30000); await page.click('text=Tỷ Thí Võ Đài'); await page.fill('[aria-label="Mã phòng"]', room); await page.click('text=Vào phòng bạn bè'); await state(page, 'playing', 30000); };
const one = async (tag) => {
const hero = HERO[tag], opt = { width: 640, height: 360 }, A = await open({ ...opt, save: save(hero) }), B = await open({ ...opt, save: save(0) }), a = A.page, b = B.page, room = `m${hero}${Date.now().toString(36)}`.slice(0, 12);
try {
  await enter(a, room); if (await g(a, () => !!__game.duel.setLaw)) await g(a, () => __game.duel.setLaw({ secs: 900, goal: 50 })); await enter(b, room);
  // Đường truyền trễ 80 đến 150 ms mỗi chiều, như 4G
  for (const p of [a, b]) await g(p, () => { const l = __game.duel.link; let last = 0; for (const k of ['send', 'mail']) { const f = l[k].bind(l); l[k] = (...x) => { const at = Math.max(last, performance.now() + 80 + Math.random() * 70); last = at; setTimeout(() => f(...x), at - performance.now()); }; } });
  await Promise.all([a, b].map((p) => p.waitForFunction(() => [...(__game.duel?.foes.values() ?? [])].some((f) => f.alive) && ['free', 'play', undefined].includes(__game.duel?.phase), null, { timeout: 30000 })));
  await g(a, () => {
    const d = __game.duel, p = __game.player, m = window.__m = { sw: 0, sent: 0, got: {} }, s = p.startAttack, at = d.attack, rs = d.result;
    p.startAttack = function (...x) { m.sw++; return s.apply(this, x); };
    d.attack = function (...x) { m.sent++; return at.apply(this, x); };
    d.result = function (f, o, ...x) { m.got[o] = (m.got[o] ?? 0) + 1; m.dmg = (m.dmg ?? 0) + x[0]; return rs.call(this, f, o, ...x); };
  });
  const out = {};
  for (const mode of ['dung', 'vong', 'chay']) {
    await g(b, (mode) => {
      const G = __game, p = G.player, t0 = performance.now(); clearInterval(window.__iv); p.revive?.(); p.place(0, 78, Math.PI);
      window.__iv = setInterval(() => {
        p.hp = p.maxHp; p.posture = 0; const f = [...G.duel.foes.values()][0]; if (!f) return;
        const t = (performance.now() - t0) / 1000; let x = 0, z = 0;
        if (mode === 'vong') { const w = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + (Math.floor(t / 1.3) % 2 ? 1 : -1) * Math.PI / 2; x = Math.sin(w); z = Math.cos(w); }
        // Chạy vòng quanh sân, đối thủ đuổi theo
        if (mode === 'chay') { const cx = p.pos.x, cz = p.pos.z - 76, w = Math.atan2(cx, cz), r = Math.hypot(cx, cz), q = w + Math.PI / 2 + (r - 10) * 0.12; x = Math.sin(q); z = Math.cos(q); }
        window.__go = [x, z];
      }, 30);
      if (!window.__hook) { window.__hook = 1; const u = p.update; p.update = function (dt) { const [x, z] = window.__go ?? [0, 0]; if (x || z) { this.moveBy(x * 5.8 * dt, z * 5.8 * dt); this.yaw = Math.atan2(x, z); } return u.call(this, dt); }; }
    }, mode);
    await g(a, () => { const p = __game.player; p.place(0, 72, 0); const m = __m; m.sw = m.sent = m.dmg = 0; m.got = {}; m.t = 0; __game.lockTarget = [...__game.duel.foes.values()][0]; clearInterval(window.__hit); window.__hit = setInterval(() => { __game.lockTarget = [...__game.duel.foes.values()][0]; p.hp = p.maxHp; if (p.distTo(__game.lockTarget.pos) < (p.arms.shots ? 11 : 3)) __game.input.press('attack'); }, 120); });
    await a.keyboard.down('KeyW'); await a.waitForTimeout(10000); await a.keyboard.up('KeyW'); await a.waitForTimeout(500);
    out[mode] = await g(a, () => { clearInterval(window.__hit); return { vung: __m.sw, cham: __m.sent, mau: +(__m.dmg / [...__game.duel.foes.values()][0].maxHp).toFixed(2), ...__m.got }; });
  }
  for (const [mode, v] of Object.entries(out)) r.check(v.vung > 8 && (v.hit ?? 0) >= v.vung * 0.7 && (v.evade ?? 0) <= v.cham * 0.15, `${tag} ${{ dung: 'đứng yên', vong: 'lách ngang', chay: 'chạy vòng' }[mode]}`, JSON.stringify(v));
} catch (e) { r.check(false, tag, String(e).slice(0, 300)); } finally { logs.push(...A.logs, ...B.logs); await A.browser.close(); await B.browser.close(); }
};
const list = Object.keys(HERO).filter((k) => !only.length || only.includes(k)); for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one));
r.end(logs);
