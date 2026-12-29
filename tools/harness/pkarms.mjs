/** Tỷ thí bằng từng binh khí trên máy chủ giả lập (chạy npm run pk trước): mọi chiêu trúng được người thật, không chiêu nào hạ gục ngay, không hút người. `node tools/harness/pkarms.mjs [cung]`.
 *  `node tools/harness/pkarms.mjs q [nhân vật ...]`: chiêu Q riêng của cả 30 người trong một trận, máy kia phải thấy động tác và hình trước khi mất máu.
 *  `node tools/harness/pkarms.mjs ne [nhân vật ...]`: cả 30 chiêu đều né được bằng phản xạ của người thật. */
import { open, report, SAVE, state } from './browser.mjs';

const only = process.argv[2] ?? '', r = report('tỷ thí binh khí'), logs = [], HERO = { thuong: 3, trong: 4, song: 7, cung: 12, truong: 5, phi: 21 };
const g = (p, f, x) => p.evaluate(f, x), save = (hero) => ({ ...SAVE, path: 'kiem', roots: { els: ['kim'], odd: null }, seed: 3, talents: [], pills: 0, realm: 1, avatar: { hero, outfit: 0 } });
const enter = async (page, room) => { await state(page, 'title', 30000); await page.click('text=Tỷ Thí Võ Đài'); await page.fill('[aria-label="Mã phòng"]', room); await page.click('text=Vào phòng bạn bè'); await state(page, 'playing', 30000); };
// [nút, hướng giữ, khoảng cách]
const near = { thuong: 2.6, trong: 2.2, song: 1.8, cung: 5, truong: 5, phi: 3.5 };
const KEYS = [['attack', '', 1], ['wave', '', 1], ['dash', '', 1], ['swords', '', 1], ['wave', 'KeyW', 1], ['wave', 'KeyS', 0.8], ['wave', 'KeyA', 0.8]];
const one = async (k) => {
  const opt = { width: 640, height: 360 }, A = await open({ ...opt, save: save(HERO[k]) }), B = await open({ ...opt, save: save(0) }), a = A.page, b = B.page, room = `v${k.slice(0, 3)}${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 36).toString(36)}`;
  try {
    await enter(a, room); await enter(b, room);
    await Promise.all([a, b].map((p) => p.waitForFunction(() => [...(__game.duel?.foes.values() ?? [])].some((f) => f.alive) && ['free', 'play'].includes(__game.duel?.phase), null, { timeout: 30000 })));
    const res = {};
    for (const [id, hold, m] of KEYS) {
      const d = id === 'dash' && ['cung', 'truong'].includes(k) ? 2.2 : near[k] * m;
      await g(a, () => { const p = __game.player; p.revive(); p.cancelAttack(); p.place(0, 70, 0); __game.skills.reset(); p.mp = p.maxMp; });
      await g(b, (d) => { const p = __game.player; p.revive(); p.shield = p.maxShield = 0; p.invuln = 0; p.hp = p.maxHp; p.place(0, 70 + d, Math.PI); }, d);
      await a.waitForFunction((d) => { const f = [...__game.duel.foes.values()][0]; return Math.abs(f.pos.z - 70 - d) < 0.3 && f.alive && f.hp > f.maxHp * 0.95; }, d, { timeout: 20000 });
      await g(b, () => { window.__top = 0; const p = __game.player; clearInterval(window.__iv); p.invuln = 0; window.__iv = setInterval(() => { window.__top = Math.max(window.__top, Math.hypot(p.pos.x, p.pos.z - 70)); }, 30); });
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
const DIST = { mu: 2.4, vuky: 2, hon: 3.6, xich: 3.2, chien: 2.6, lien: 2, quyen: 1.8, giao: 2.2, duoc: 2.4 };
/** Hai máy một trận, đổi nhân vật ngay trong trận rồi bấm Q: đứng yên thì trúng, hình tới trước máu. `ne`: máy kia thấy động tác đầu tiên rồi mới né và chạy tiếp, thử vài độ trễ phản xạ của người thật, phải có lúc không mất giọt máu nào. */
const all = async (ids, ne = false) => {
  const opt = { width: 640, height: 360 }, A = await open({ ...opt, save: save(0) }), B = await open({ ...opt, save: save(0) }), a = A.page, b = B.page, room = `q${Date.now().toString(36)}`.slice(0, 12);
  try {
    // Bài thử né kéo dài hơn một trận 5 phút, nên lấy thể lệ dài nhất
    await enter(a, room); await a.waitForFunction(() => ['free', 'wait'].includes(__game.duel?.phase)); await g(a, () => __game.duel.setLaw({ secs: 900, goal: 50 })); await enter(b, room);
    await Promise.all([a, b].map((p) => p.waitForFunction(() => [...(__game.duel?.foes.values() ?? [])].some((f) => f.alive) && ['free', 'play'].includes(__game.duel?.phase), null, { timeout: 30000 })));
    await g(b, () => { const F = __game.spells.forms, own = F.show, p = __game.player; window.__seen = []; F.show = function (id, ...x) { window.__seen.push([id, performance.now()]); return own.call(this, id, ...x); }; let was = p.hp; setInterval(() => { if (p.hp < was) (window.__hurt ??= []).push([performance.now(), +((was - p.hp) / p.maxHp).toFixed(3)]); was = p.hp; }, 8); });
    for (const id of ids) {
      const d = DIST[id] ?? 5, name = await g(a, async (id) => { const { HEROES } = await import('/src/core/heroes.ts'), p = __game.player, old = p.rig; p.setAvatar({ hero: HEROES.findIndex((h) => h.id === id), outfit: 0 }); for (let k = 0; k < 200 && p.rig === old; k++) await new Promise((s) => setTimeout(s, 30)); return p.arms.wave.name; }, id);
      // Bị áp sát thì lùi, còn xa thì lách ngang
      const way = d < 2.5 ? 'KeyS' : 'KeyD', round = async (react) => {
        await g(a, () => { const p = __game.player; p.revive(); p.cancelAttack(); p.place(0, 70, 0); __game.skills.reset(); p.mp = p.maxMp; });
        await g(b, (d) => { const p = __game.player; p.revive(); p.shield = p.maxShield = 0; p.invuln = 0; p.hp = p.maxHp; p.place(0, 70 + d, Math.PI); }, d);
        await a.waitForFunction((d) => { const f = [...__game.duel.foes.values()][0]; return Math.abs(f.pos.z - 70 - d) < 0.3 && f.alive && f.hp > f.maxHp * 0.95; }, d, { timeout: 20000 });
        await g(b, () => { __game.player.invuln = 0; window.__seen.length = 0; window.__hurt = []; window.__pose = 0; const { rig } = [...__game.duel.foes.values()][0]; if (window.__rig !== rig) { window.__rig = rig; const own = rig.play; rig.play = function (...x) { window.__pose++; return own.apply(this, x); }; } });
        if (id === 'xich') await g(a, () => { __game.player.hp = __game.player.maxHp * 0.5; });
        // Phản xạ đếm từ động tác đầu tiên nhìn thấy ở đối thủ
        if (react) await g(b, ([ms, way]) => {
          const rig = [...__game.duel.foes.values()][0].rig, play = rig.play, k = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
          rig.play = function (...x) { rig.play = play; setTimeout(() => { k('keydown', way); k('keydown', 'ShiftLeft'); k('keyup', 'ShiftLeft'); }, ms); return play.apply(this, x); };
        }, [react, way]);
        await g(a, () => { __game.lockTarget = [...__game.duel.foes.values()][0]; __game.player.mp = __game.player.maxMp; __game.input.press('wave'); });
        await b.waitForTimeout(2100);
      };
      if (ne) {
        const got = {};
        for (const ms of [180, 320, 480, 650]) { await round(ms); got[ms] = await g(b, () => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS', bubbles: true })); return +(1 - __game.player.hp / __game.player.maxHp).toFixed(2); }); if (!got[ms]) break; }
        r.check(Object.values(got).some((x) => x === 0), `né được ${id} ${name}`, JSON.stringify(got)); continue;
      }
      await round(0);
      const v = await g(b, () => { const p = __game.player, s = __seen[0], h = __hurt[0]; return { mat: +(1 - p.hp / p.maxHp).toFixed(2), hinh: [...new Set(__seen.map((x) => x[0]))].join('+'), truoc: s && h ? Math.round(h[0] - s[1]) : null, nhat: __hurt.map((x) => x[1]), keo: +Math.hypot(p.pos.x, p.pos.z - 70).toFixed(1), dang: __pose }; });
      // Đốt máu của mình rồi phải hút lại được từ người thật
      if (id === 'xich') v.hut = await g(a, () => +(__game.player.hp / __game.player.maxHp - 0.5).toFixed(3));
      // Đối thủ né được Q thì phần hút không dồn sang nhát chém sau
      if (id === 'xich') {
        await g(b, () => { __game.player.invuln = 1.4; }); await g(a, () => { const p = __game.player; __game.skills.reset(); p.cancelAttack(); p.state = 'free'; p.mp = p.maxMp; p.hp = p.maxHp * 0.5; __game.input.press('wave'); }); await a.waitForTimeout(1900);
        await g(b, () => { const p = __game.player, q = [...__game.duel.foes.values()][0].pos; p.invuln = 0; p.hp = p.maxHp; p.place(q.x, q.z + 1.8, Math.PI); }); await a.waitForTimeout(500);
        v.hutLay = await g(a, async () => { const p = __game.player, h = p.hp, s = __game.duel.result, got = []; __game.duel.result = function (...x) { got.push(x[1]); return s.apply(this, x); }; __game.input.press('attack'); await new Promise((f) => setTimeout(f, 1200)); delete __game.duel.result; return [+((p.hp - h) / p.maxHp).toFixed(3), got.join()]; });
      }
      // Vết chém của Hạnh nổ khi người đã lướt ra sau lưng, nên đòn đẩy lùi hướng về chỗ xuất phát chứ không phải hút
      const old = ['phong', 'ca'].includes(id), pull = id === 'hanh' ? 2.5 : 1.2;
      r.check(v.mat > 0 && v.mat < 0.6 && (old || (v.hinh && (id === 'van' || v.truoc > 0))) && v.keo > d - pull && v.dang > 0 && (v.hut ?? 0) >= 0 && (!v.hutLay || (v.hutLay[0] < 0.002 && v.hutLay[1].includes('hit'))), `${id} ${name}`, JSON.stringify(v));
    }
  } catch (e) { r.check(false, ids.join(), String(e).slice(0, 300)); } finally { logs.push(...A.logs, ...B.logs); await A.browser.close(); await B.browser.close(); }
};
if (only === 'q' || only === 'ne') { const ids = process.argv.slice(3); await all(ids.length ? ids : ['phong', 'nguyet', 'han', 'hanh', 'van', 'mu', 'vuky', 'lang', 'chien', 'long', 'dong', 'thiet', 'xich', 'hon', 'ho', 'tuyet', 'vi', 'thu', 'duoc', 'moc', 'lien', 'tung', 'quyen', 'giao', 'ca', 'xa', 'thao', 'quat', 'ly', 'yen'], only === 'ne'); }
else { const list = Object.keys(HERO).filter((k) => !only || k === only); for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one)); }
r.end(logs);
