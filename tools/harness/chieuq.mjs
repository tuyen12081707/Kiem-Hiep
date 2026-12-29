/** Chiêu Q riêng của 30 nhân vật: đúng tên, gây sát thương, ngang sức nhau, xong chiêu thì sạch, bị ngắt giữa chừng không kẹt, trên dốc hay trên không vẫn trúng đủ, và mỗi chiêu một ảnh lúc đẹp nhất. `node tools/harness/chieuq.mjs [phong nguyet ...]`, `ten`: chỉ thử tên và hình trên các bảng, `treo`: treo máy bằng từng người, `doi`: đi bí cảnh chung (cần npm run pk). */
import { arena } from './arena.mjs';
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';

// [nhân vật, khoảng cách đứng, khung hình đẹp nhất để chụp]
const LIST = [['phong', 5, 20], ['nguyet', 6, 29], ['han', 5, 34], ['hanh', 5, 42], ['van', 6, 36], ['mu', 2.5, 40], ['vuky', 2, 40], ['lang', 5, 33], ['chien', 2.8, 18], ['long', 7, 38], ['dong', 6, 18], ['thiet', 6, 40], ['xich', 3.5, 28], ['hon', 4, 27],
  ['ho', 6, 24], ['tuyet', 6, 54], ['vi', 6, 50], ['thu', 6, 28], ['duoc', 2, 44], ['moc', 6, 34], ['lien', 2, 36], ['tung', 5, 31], ['quyen', 1.8, 52], ['giao', 2, 34], ['ca', 8, 24], ['xa', 7, 47], ['thao', 7, 20], ['quat', 5, 34], ['ly', 6, 22], ['yen', 6, 54]];
/** Chỗ riêng của từng chiêu, chạy trong trang. Trả về [đạt, số liệu]. Bia là trùm nên phần kéo, trói dùng `soft` đổi thành quái thường. */
const OWN = {
  han: `const [e] = put(4); soft(e); go(40); const k = S.arts.slowOf(e); return [k < 0.8, k];`,
  van: `put(6); p.hp = 10; go(60); return [p.hp > 10, p.hp];`,
  mu: `let [e] = put(2.4); p.hp = p.maxHp; T.tap('KeyQ'); T.step(12); const out = hit(e, 'normal'), h = p.hp; T.step(60); const back = (1e6 - e.hp) / unit; [e] = put(2.4); T.tap('KeyQ'); T.step(12); const red = hit(e, 'danger'); return [out === 'parry' && h === p.maxHp && back > 4 && red !== 'parry', { out, back, red }];`,
  vuky: `put(6); const z = p.pos.z; T.kd('KeyW'); go(50); T.ku('KeyW'); return [p.pos.z - z > 1.5, p.pos.z - z];`,
  xich: `put(3); p.hp = p.maxHp * 0.5; const a = p.hp; T.tap('KeyQ'); T.step(3); const b = p.hp; T.step(60); return [b < a && p.hp > b, [a, b, p.hp]];`,
  hon: `const [e] = put(4.4), d = p.distTo(e.pos); soft(e); go(70); const near = p.distTo(e.pos), b = put(4.4)[0]; const c = p.distTo(b.pos); go(70); return [near < d - 1.5 && Math.abs(p.distTo(b.pos) - c) < 0.3, { d, near, boss: p.distTo(b.pos) }];`,
  duoc: `put(2); p.hp = 10; go(100); return [p.hp > 10 + p.maxHp * 0.06, p.hp];`,
  moc: `const [e] = put(5), x = e.pos.x; soft(e); T.tap('KeyQ'); T.step(30); let far = 0; for (let i = 0; i < 40; i++) { e.moveBy(0.08, 0); T.step(1); far = Math.max(far, Math.abs(e.pos.x - x)); } T.step(60); for (let i = 0; i < 20; i++) { e.moveBy(0.08, 0); T.step(1); } return [far < 0.2 && Math.abs(e.pos.x - x) > 1, { far, after: e.pos.x - x }];`,
  xa: `const f = put(7); go(110); const l = T.hits.map((h) => h / unit); return [l.length === 3 && l[0] < l[1] && l[1] < l[2], l];`,
  ly: `const f = put(5, 3); go(140); return [f.every((e) => e.hp < 1e6), f.map((e) => (1e6 - e.hp) / unit)];`,
  quat: `const f = put(5); go(140); return [S.arms.knives.count >= 1, S.arms.knives.count];`,
  yen: `const f = put(5); go(140); return [S.arms.knives.count >= 1, S.arms.knives.count];`,
  ho: `put(5); go(110); const n = S.arms.trait().n; return [n === 1, n];`,
  nguyet: `const [e] = put(5); go(110); const a = 1e6 - e.hp, [f] = put(5); for (let i = 0; i < 3; i++) S.arms.onParry(); T.tap('KeyQ'); T.step(110); const k = (1e6 - f.hp) / a; return [Math.abs(k - 1.5) < 0.12 && S.arms.trait().n === 0, k];`,
};
const only = process.argv.slice(2), r = report('chiêu Q'), logs = [], out = {}, list = LIST.filter(([id]) => !only.length || only.includes(id)), lanes = Math.min(3, Math.ceil(list.length / 4));
/** Tên và hình của Q ở mọi chỗ hiện ra: nút, bảng tu luyện, khẩu quyết tạm dừng, màn chọn nhân vật. Điện thoại còn có nhãn dưới nút. */
const names = async (touch) => {
  const { browser, page, logs: l } = await open({ width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, save: { ...IMMORTAL, realm: 1, avatar: { hero: 0, outfit: 0 } } }), bad = [], tags = new Set();
  await state(page, 'title'); await page.click('text=Đổi Dung Mạo'); await state(page, 'avatar'); await page.waitForTimeout(500);
  bad.push(...await page.evaluate(async () => {
    const { HEROES } = await import('/src/core/heroes.ts'), { HERO_ARTS } = await import('/src/core/heroArts.ts'), bad = [];
    for (const h of HEROES) { document.querySelector(`[data-hero=${h.id}]`)?.click(); await new Promise((s) => setTimeout(s, 30)); const t = document.querySelector('.bio .kit')?.textContent ?? ''; if (!t.includes(HERO_ARTS[h.id].name)) bad.push(`chọn ${h.id}: ${t}`); }
    return bad;
  }));
  await page.reload(); await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing'); await page.waitForTimeout(400);
  for (const [id] of LIST) {
    const v = await page.evaluate(async (id) => {
      const { HEROES } = await import('/src/core/heroes.ts'), { HERO_ARTS } = await import('/src/core/heroArts.ts'), { iconFor } = await import('/src/ui/icons.ts'), g = __game, p = g.player, old = p.rig, name = HERO_ARTS[id].name, bad = [];
      p.setAvatar({ hero: HEROES.findIndex((h) => h.id === id), outfit: 0 }); for (let k = 0; k < 300 && p.rig === old; k++) await new Promise((s) => setTimeout(s, 30)); await new Promise((s) => setTimeout(s, 60));
      const pure = (x) => { const d = document.createElement('div'); d.innerHTML = x; return d.querySelector('svg').innerHTML; }, icon = pure(iconFor('wave', p.arms)), box = document.querySelector('.slot.s-wave');
      if (box.querySelector('svg').innerHTML !== icon) bad.push('hình nút'); if (box.title !== name) bad.push(`chữ nút ${box.title}`);
      g.ui.openCultivate(p, 'tu'); const rows = [...document.querySelectorAll('.cult .row')].map((r) => [r.textContent, r.querySelector('svg')?.innerHTML]); if (!rows.some(([t, i]) => t.includes(name) && i === icon)) bad.push('bảng tu luyện'); g.ui.closeCultivate();
      g.ui.showPause('pause'); const kit = document.querySelector('.kitlist'); if (!kit.textContent.includes(name) || kit.querySelectorAll('svg')[1].innerHTML !== icon) bad.push('khẩu quyết'); g.ui.hidePause();
      return { bad, tag: box.parentElement.querySelector('kbd').textContent, want: name.split(' ').slice(0, 2).join(' ') };
    }, id);
    bad.push(...v.bad.map((b) => `${id} ${b}`)); tags.add(v.tag); if (touch && v.tag.toLowerCase() !== v.want.toLowerCase()) bad.push(`${id} nhãn ${v.tag}`);
    if (touch && id === 'xa') await page.screenshot({ path: `${OUT}/chieuq_dt.png` });
  }
  r.check(!bad.length && tags.size === (touch ? 30 : 1), `tên và hình Q ở mọi chỗ, ${touch ? 'điện thoại' : 'máy tính'}`, bad.length ? bad.slice(0, 8).join('; ') : `${tags.size} nhãn nút`);
  logs.push(...l); await browser.close();
};
if (!only.length || only[0] === 'ten') { await Promise.all([names(false), names(true)]); if (only.length) { r.end(logs); process.exit(process.exitCode); } }
/** Treo máy với cả 30 người, chỉ mang đánh thường và Q, đấu ba sơn tặc thật sự đi lại và ra đòn: phải tự ra Q đều tay và phần lớn trúng. Lúc tab hiện lại, hình dồn từ lúc ẩn phải được dọn. */
const pilot = async (lane) => {
  const { browser, page, logs: l } = await open({ width: 480, height: 270, save: { ...IMMORTAL, realm: 1, skills: ['combo', 'wave'], avatar: { hero: 0, outfit: 0 } } });
  await arena(page);
  for (const [id] of LIST.filter((_, i) => i % 3 === lane)) {
    const v = await page.evaluate(async (id) => {
      const { HEROES } = await import('/src/core/heroes.ts'), g = T.g, p = g.player, old = p.rig, E = g.engine; E.tick = () => {};
      g.setAuto(false); g.skills.reset(); p.setAvatar({ hero: HEROES.findIndex((h) => h.id === id), outfit: 0 }); for (let k = 0; k < 300 && p.rig === old; k++) await new Promise((s) => setTimeout(s, 30));
      T.reset(5, 1); const foes = []; for (const e of [...g.enemies]) { e.hp = 0; e.alive = false; }
      for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('bandit', p.pos.x + i * 3 - 3, p.pos.z + 8); e.alerted = true; e.hp = e.maxHp = 1e6; foes.push(e); }
      const S = g.combat, strike = S.strike; let hit = 0, casts = 0, fresh = false; S.strike = function (a, b, s, ...x) { const o = strike.call(this, a, b, s, ...x); if (a === p && s.id === 'wave' && fresh && o !== 'miss' && o !== 'dodge') { hit++; fresh = false; } return o; };
      const cast = g.skills.wave, sk = g.skills; sk.wave = function () { const ok = cast.call(this); if (ok) { casts++; fresh = true; } return ok; };
      g.setAuto(true); for (let i = 0; i < 300; i++) { p.hp = p.maxHp; p.mp = p.maxMp; g.behind(0.1); if (i % 40 === 0) await new Promise((s) => setTimeout(s, 0)); }
      g.setAuto(false); g.backstage.start(); document.dispatchEvent(new Event('visibilitychange')); const ghosts = g.spells.forms.list.filter((f) => f.on).length; delete S.strike; delete sk.wave; for (const e of foes) { e.hp = 0; e.alive = false; } return { casts, hit, state: p.state, ghosts };
    }, id);
    r.check(v.casts >= 2 && v.hit / v.casts >= 0.5 && v.ghosts === 0, `treo máy ${id}`, JSON.stringify(v));
  }
  logs.push(...l); await browser.close();
};
if (!only.length || only[0] === 'treo') { await Promise.all([0, 1, 2].map(pilot)); if (only.length) { r.end(logs); process.exit(process.exitCode); } }
/** Đi bí cảnh chung (cần npm run pk): khách không giữ quái tung cả 30 chiêu Q, máu quái phải giảm ở máy trưởng đội, trưởng đội thấy hình, và quái không lệch chỗ vì bị kéo hay trói. */
const team = async () => {
  const save = (name, sex) => ({ ...IMMORTAL, realm: 5, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name, avatar: { sex, outfit: 0, hero: 0 } }), small = { width: 640, height: 360 };
  const [a, b] = await Promise.all([open({ ...small, save: save('Lục Vô Trần', 'm') }), open({ ...small, save: save('Tố Nguyệt', 'f') })]), enter = async (p) => { await state(p, 'title'); await p.click('.menu >> text=Bí Cảnh'); };
  await enter(a.page); await a.page.click('.cavecard >> text=Trúc Lâm'); await a.page.click('text=Lập đội ba người'); await state(a.page, 'playing');
  const code = await a.page.evaluate(() => __game.cave.link.room); await enter(b.page); await b.page.fill('#cave-code', code.toUpperCase()); await b.page.click('text=Vào đội'); await state(b.page, 'playing');
  await a.page.waitForFunction(() => __game.cave.foes.size === 1, null, { timeout: 15000 });
  for (const p of [a.page, b.page]) await p.evaluate(() => { const g = __game, d = g.encounters.next; g.player.limitDamage = () => 0; g.player.place(d.x, d.z - 5, 0); });
  await b.page.waitForFunction(() => __game.cave.guest && __game.encounters.engaged && __game.enemies.filter((e) => e.alerted).length >= 2, null, { timeout: 15000 });
  // Quái đứng yên và trâu máu ở máy trưởng đội, máy khách nhận theo gói tin
  await a.page.evaluate(() => { const g = __game; window.__hold = setInterval(() => { for (const e of g.enemies) { e.attack = null; e.maxHp = 1e6; if (e.hp < 5e5) e.hp = 1e6; e.poise = 0; e.brokenT = 0; e.posture = 0; } }, 50); const F = g.spells.forms, own = F.show, L = g.spells.launch; window.__seen = []; F.show = function (id, ...x) { window.__seen.push(id); return own.call(this, id, ...x); }; g.spells.launch = function (...x) { window.__seen.push('kiem'); return L.apply(this, x); }; });
  await b.page.waitForFunction(() => __game.enemies.every((e) => e.hp > 4e5), null, { timeout: 8000 }).catch(() => {});
  const bad = [], took = {};
  for (const [id, dist] of LIST) {
    await b.page.evaluate(async (id) => { const { HEROES } = await import('/src/core/heroes.ts'), p = __game.player, old = p.rig; __game.skills.reset(); p.setAvatar({ hero: HEROES.findIndex((h) => h.id === id), outfit: 0 }); for (let k = 0; k < 200 && p.rig === old; k++) await new Promise((s) => setTimeout(s, 30)); }, id);
    const hp0 = await a.page.evaluate(() => { __game.player.place(__game.player.pos.x, __game.player.pos.z, 0); window.__seen.length = 0; return __game.enemies.reduce((s, e) => s + e.hp, 0); });
    await b.page.evaluate((d) => { const g = __game, p = g.player, e = g.enemies.filter((q) => q.alive)[0]; p.place(e.pos.x, e.pos.z - d, 0); g.lockTarget = e; p.mp = p.maxMp; g.skills.cooldowns.wave = 0; g.input.press('wave'); }, dist);
    let far = 0; for (let i = 0; i < 9; i++) { await b.page.waitForTimeout(200); const [x, y] = await Promise.all([a.page, b.page].map((p) => p.evaluate(() => Object.fromEntries(__game.enemies.map((e) => [e.netId, [e.pos.x, e.pos.z]]))))); for (const k of Object.keys(x)) if (y[k]) far = Math.max(far, Math.hypot(x[k][0] - y[k][0], x[k][1] - y[k][1])); }
    const [hp1, seen] = await a.page.evaluate(() => [__game.enemies.reduce((s, e) => s + e.hp, 0), [...new Set(window.__seen)].join('+')]);
    took[id] = Math.round(hp0 - hp1);
    if (!(hp1 < hp0) || far > 2.6 || (!seen && !['phong', 'ca'].includes(id)) || (id === 'van' && !seen.includes('kiem'))) bad.push(`${id} máu ${Math.round(hp0 - hp1)} lệch ${far.toFixed(1)} hình ${seen}`);
  }
  r.check(!bad.length, 'đi chung: 30 chiêu của khách đều trừ máu, trưởng đội thấy hình', bad.join('; ') || JSON.stringify(took));
  logs.push(...a.logs, ...b.logs); await a.browser.close(); await b.browser.close();
};
if (only[0] === 'doi') { await team(); r.end(logs); process.exit(process.exitCode); }
await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
  const { browser, page, logs: l } = await open({ width: 960, height: 540, save: { ...IMMORTAL, realm: 1, skills: ['combo', 'wave', 'dash', 'swords'], upgrades: { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 }, avatar: { hero: 0, outfit: 0 } } });
  const shot = await arena(page);
  // Hiệu ứng chỉ chạy theo nhịp của bài thử, chờ chụp ảnh không làm hình trôi đi
  await page.evaluate(() => { const E = T.g.engine; E.tick = () => {}; T.hits = []; T.g.events.on('damage', (d) => { if (!d.toPlayer) T.hits.push(d.amount); }); });
  for (const [id, dist, best] of list.filter((_, i) => i % lanes === lane)) try {
    await page.evaluate(async (id) => {
      const { HEROES } = await import('/src/core/heroes.ts'), p = T.g.player, old = p.rig, hero = HEROES.findIndex((h) => h.id === id);
      T.g.skills.reset(); p.setAvatar({ hero, outfit: 0 }); for (let k = 0; k < 300 && p.rig === old; k++) await new Promise((s) => setTimeout(s, 40));
    }, id);
    await page.evaluate(([d, n]) => { for (let i = 0; i < 70; i++) T.g.engine.render(1 / 60); T.g.skills.reset(); T.reset(d, 3); T.tap('KeyQ'); T.step(n - 2); T.g.engine.render(1 / 60); T.g.engine.advance(1 / 60); T.g.engine.render(1 / 60); }, [dist, best]);
    await shot(`chieuq_${id}`);
    out[id] = await page.evaluate(async ([id, d, src]) => {
      const { HERO_ARTS, worth } = await import('/src/core/heroArts.ts'), { computeDamage } = await import('/src/combat/formulas.ts'), g = T.g, p = g.player, S = g.skills;
      const clean = () => ({ state: p.state, busy: S.arts.busy || S.hero.listening || S.dashing || p.attack !== null, forms: g.spells.forms.list.filter((f) => f.on).map((f) => f.id), swords: g.spells.swords.filter((s) => s.state === 'held').length, shots: g.projectiles.shots.filter((s) => s.active).length, glow: p.rig.glowBoost });
      const ok = (c) => c.state === 'free' && !c.busy && !c.forms.length && !c.swords && !c.shots && !c.glow;
      const cast = (n) => { S.reset(); const f = T.reset(d, n), h = f.map((e) => e.hp = e.maxHp = 1e6); f.forEach((e) => { e.addPosture = () => false; }); p.mp = p.maxMp; T.tap('KeyQ'); T.step(210); return f.reduce((s, e, i) => s + h[i] - e.hp, 0); };
      const unit = (() => { const e = T.reset(3, 1)[0]; return computeDamage({ attack: p.attackPower, multiplier: 1, attackerElement: p.element, defenderElement: e.element, defenderBroken: false }); })();
      const one = cast(1) / unit, name = [...T.used], after = clean(), three = cast(3) / unit, kept = clean();
      // Bị đánh gãy ở ba thời điểm, rồi né ngay, rồi thử ra chiêu lại
      const cut = []; for (const t of [4, 14, 26]) { S.reset(); const [e] = T.reset(d, 1); e.hp = e.maxHp = 1e6; T.tap('KeyQ'); T.step(t); p.invuln = 0; g.combat.strike(e, p, { id: 'x', kind: 'danger', damage: 1, posture: 500, knockback: 3, hitStop: 0 }, 0.2, p.center()); T.step(30); p.brokenT = 0; T.step(230); const c = clean(); T.used.length = 0; S.cooldowns.wave = 0; p.mp = p.maxMp; T.tap('KeyQ'); T.step(2); const again = T.used.length === 1; T.step(200); cut.push(ok(c) && again && ok(clean()) ? 1 : { t, c, again, now: clean() }); }
      // Trên dốc, trên không, và bị ngắt khi còn đang vận chiêu: con dốc có thật ở Trúc Lâm, lên 1.85 m trong 8 m
      const calm = () => { const [e] = T.reset(d, 1); S.reset(); e.hp = e.maxHp = 1e6; e.addPosture = () => false; p.mp = p.maxMp; return e; }, sum = (e) => +((1e6 - e.hp) / unit / one).toFixed(2), slope = [];
      for (const [x, z, s] of [[-16.6, 15.9, 1], [-13.8, 23.4, -1]]) { const e = calm(), w = Math.atan2(2.8 * s, 7.5 * s); p.place(x, z, w); e.place(x + Math.sin(w) * d, z + Math.cos(w) * d, w + Math.PI); T.step(12); T.tap('KeyQ'); T.step(210); slope.push(sum(e)); }
      const high = [2.2, 5].map((h) => { const e = calm(), own = S.moves.ready; p.pos.y += h; p.prev.y += h; p.grounded = false; p.vy = 0; S.moves.ready = () => false; T.tap('KeyQ'); T.step(210); S.moves.ready = own; return sum(e); });
      const early = (() => { const e = calm(); T.tap('KeyQ'); T.step(3); S.interrupt(); p.state = 'free'; T.step(210); return sum(e); })();
      // Địch chết giữa chừng, và người chơi dọn trận giữa chừng
      S.reset(); const [z] = T.reset(d, 1); T.tap('KeyQ'); T.step(16); z.hp = 0; z.alive = false; T.step(220); const dead = clean(); S.reset(); T.reset(d, 1); T.tap('KeyQ'); T.step(18); S.reset(); p.cancelAttack(); p.state = 'free'; T.step(60); const wiped = clean();
      const own = src ? new Function('T', 'g', 'p', 'S', 'unit', `const soft = (e) => Object.defineProperty(e, 'def', { value: { ...e.def, boss: false } }), put = (d, n = 1) => { S.reset(); const f = T.reset(d, n); f.forEach((e) => { e.hp = e.maxHp = 1e6; e.addPosture = () => false; }); p.mp = p.maxMp; p.shield = 0; T.hits.length = 0; return f; }, go = (n) => { T.tap('KeyQ'); T.step(n); }, hit = (e, kind) => g.combat.strike(e, p, { id: 'x', kind, damage: 1, posture: 5, knockback: 0, hitStop: 0 }, 0.5, p.center()); ${src}`)(T, g, p, S, unit) : [true];
      return { slope, high, early, own, one: +one.toFixed(2), three: +three.toFixed(2), sum: +worth(one, three).toFixed(2), want: [HERO_ARTS[id].hits.reduce((s, h) => s + h, 0), HERO_ARTS[id].foes], name, right: name.length === 1 && name[0] === HERO_ARTS[id].name, after: ok(after) || after, kept: ok(kept) || kept, cut, dead: ok(dead) || dead, wiped: ok({ ...wiped, forms: [] }) || wiped, aid: !!HERO_ARTS[id].aid, far: !!p.arms.shots };
    }, [id, dist, OWN[id]]);
  } catch (e) { r.check(false, id, String(e).slice(0, 400)); }
  logs.push(...l); await browser.close();
}));
/** Vừa bấm là hình đã hiện ở chỗ mục tiêu, nên người ra chiêu bị ngắt thì chiêu vẫn chạy nốt. */
const SUMMON = ['tuyet', 'thu', 'thao'], LEVEL = { near: 2.85, far: 2.49, aid: 0.87, spread: 0.2 };
for (const [id] of list) { const v = out[id]; if (!v) continue; const lv = LEVEL[v.far ? 'far' : 'near'] * (v.aid ? LEVEL.aid : 1), k = v.sum / lv; r.check(v.right && v.own[0] && v.one > 0 && v.after === true && v.kept === true && v.dead === true && v.wiped === true && v.cut.every((c) => c === 1) && [...v.slope, ...v.high].every((x) => Math.abs(x - 1) < 0.1) && (v.early === 0 || SUMMON.includes(id)) && Math.abs(k - 1) <= LEVEL.spread && Math.abs(v.one / v.want[0] - 1) < 0.12 && Math.abs(v.three / v.one - v.want[1]) < 0.25, `${id} ${v.name[0]}`, `${v.own.length > 1 ? `riêng ${v.own[0] ? '' : 'HỎNG '}${JSON.stringify(v.own[1], (_, x) => (typeof x === 'number' ? +x.toFixed(2) : x))}, ` : ''}một ${v.one}, ba ${v.three}, so với mức chung ${Math.round(k * 100)}%, khai ${v.want[0].toFixed(2)}x${v.want[1]}, dốc ${v.slope}, trên không ${v.high}, ngắt sớm ${v.early}${v.after === true && v.kept === true && v.dead === true && v.wiped === true && v.cut.every((c) => c === 1) ? '' : ' ' + JSON.stringify([v.after, v.kept, v.cut, v.dead, v.wiped])}`); }
if (list.length === LIST.length) r.check(new Set(Object.values(out).map((v) => v.name[0])).size === 30, '30 người 30 chiêu');
r.end(logs);
