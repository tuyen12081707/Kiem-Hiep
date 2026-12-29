/** Tranh hạng, cần npm run pk. dau: tìm đối thủ và đấu tính điểm. bo: bỏ đài là thua. yeu: săn Thiên Yêu hai người (vặn giờ máy chủ nên chạy riêng). google: đăng nhập Google qua máy giả lập. man: bố cục. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const only = process.argv[2] ?? '', on = (n) => !only || only === n, r = report(`Tranh hạng${only ? ` ${only}` : ''}`), { check } = r, logs = [], BASE = process.env.HARNESS_URL ?? 'http://localhost:5199/';
const save = (name, o = {}) => ({ ...IMMORTAL, stones: 3000, realm: 3, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name, ...o });
const wait = (page, f, arg, timeout = 12000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false), g = (x, f, a) => x.page.evaluate(f, a), both = async (l, f) => (await Promise.all(l.map(f))).every(Boolean);
const book = async (x) => { const { page } = x; page.setDefaultTimeout(15000); await state(page, 'title'); await page.evaluate(async () => { const h = await __game.ledger.create(__game.input.loadProgress()); __game.adoptBook(h); __game.enterTitle(); }); };
const panel = async (x, tab) => { if (!(await g(x, () => __game.ui.rank.shown))) await x.page.click('.menu >> text=Tranh Hạng'); await wait(x.page, () => __game.ui.rank.data !== null && !!document.querySelector('.ranked .body')); if (tab) await x.page.click(`.ranked .tabs >> text=${tab}`); };
const text = (x, s) => x.page.evaluate((q) => document.querySelector(q)?.textContent ?? '', s), shot = (x, n) => x.page.screenshot({ path: `${OUT}/hang_${n}.png` });
const face = async (a, b) => { await g(a, () => { const p = __game.player; p.revive(); p.hp = p.maxHp; p.place(0, 74, 0); }); await g(b, () => { const p = __game.player; p.revive(); p.place(0, 75.7, Math.PI); }); await wait(a.page, () => { const f = [...__game.duel.foes.values()][0]; return f?.alive && Math.abs(f.pos.z - 75.7) < 0.3; }); await a.page.waitForTimeout(250); };
/** Hai người cùng bấm tìm. Bài khác cũng có thể đang tìm nên dùng điểm riêng cho mỗi bài để không ghép lẫn. */
const pair = async (names, elo) => {
  const l = await Promise.all(names.map((n) => open({ online: true, save: save(n), width: 1100, height: 640 }))); await Promise.all(l.map(book));
  for (const x of l) await fetch(`${BASE}so/__diem`, { method: 'POST', body: `${await g(x, () => __game.ledger.id)}|${elo}` });
  await Promise.all(l.map((x) => panel(x))); return l;
};
const match = async (l) => { await Promise.all(l.map((x) => x.page.click('.ranked >> text=Tìm đối thủ'))); const ok = await both(l, (x) => state(x.page, 'playing', 45000).then(() => true, () => false)); return ok && both(l, (x) => wait(x.page, () => __game.duel?.bout && __game.duel.foes.size === 1)); };

if (on('dau')) {
  const l = await pair(['Lục Vô Trần', 'Tố Nguyệt'], 1120), [a, b] = l; await shot(a, 'dau');
  await a.page.click('.ranked >> text=Tìm đối thủ'); await a.page.waitForTimeout(900); check(/Đang tìm/.test(await text(a, '.ranked .note')), 'báo đang tìm'); await a.page.click('.ranked >> text=Thôi tìm'); check(await a.page.locator('.ranked >> text=Tìm đối thủ').count() === 1, 'thôi tìm được'); await a.page.waitForTimeout(700);
  const s0 = await Promise.all(l.map((x) => g(x, () => localStorage.getItem('than-kiem-luc.save'))));
  check(await match(l), 'hai người được ghép và gặp nhau trên đài'); await a.page.waitForTimeout(600); check(/Đấu trường: hạ 3 lần, còn [45]:/.test(await text(a, '.objective')), 'hiện luật và giờ còn lại', await text(a, '.objective')); check(/^[45]:\d\dHạ 3 lần là thắng$/.test(await text(a, '.dial')), 'đồng hồ và mốc hạ trên bảng hạng', await text(a, '.dial')); await shot(a, 'dai');
  for (let i = 1; i <= 3; i++) { await face(a, b); await g(b, () => { const p = __game.player; p.hp = 1; p.invuln = 0; p.shield = p.maxShield = 0; }); await g(a, () => __game.input.press('attack')); await wait(a.page, (n) => __game.duel?.kills === n, i, 5000); if (i < 3) await wait(b.page, () => __game.player.alive, null, 6000); }
  check(await both(l, (x) => state(x.page, 'spoils', 8000).then(() => true, () => false)), 'hạ ba lần thì trận khép lại ở cả hai máy');
  check(await both(l, (x) => wait(x.page, () => /điểm, giờ là/.test(document.querySelector('.dead')?.textContent ?? ''), null, 15000)), 'máy chủ chấm điểm', `${await text(a, '.dead')} / ${await text(b, '.dead')}`);
  check(/Thắng Trận.*\+24 điểm, giờ là 1144/.test(await text(a, '.dead')) && /Bại Trận.*-24 điểm, giờ là 1096/.test(await text(b, '.dead')), 'điểm cộng trừ đúng'); await shot(a, 'thang'); await shot(b, 'thua');
  const core = (s) => { const d = JSON.parse(s); return JSON.stringify([d.realm, d.upgrades, d.skills, d.talents]); }; check((await Promise.all(l.map((x) => g(x, () => localStorage.getItem('than-kiem-luc.save'))))).every((s, i) => core(s) === core(s0[i])), 'trận đấu không đụng vào bản lưu');
  await a.page.click('.dead >> text=Về màn hình chính'); await state(a.page, 'title'); check(await wait(a.page, () => document.querySelector('.ranked .elo b')?.textContent === '1144'), 'về bảng đấu trường thấy điểm mới', await text(a, '.ranked .elo')); check(/Lục Vô Trần/.test(await text(a, '.board')), 'có tên trên bảng'); await shot(a, 'sau');
  await g(a, () => __game.ledger.flush()); check(await g(a, () => __game.input.loadProgress().stones) === 3030, 'thắng nhận 30 Linh Thạch', String(await g(a, () => __game.input.loadProgress().stones)));
  // Đấu lại từ màn kết quả
  // Đổi nhân vật ngay ở bảng kết quả rồi vào tìm trận mới bằng người vừa chọn
  await b.page.click('.dead >> text=Đổi nhân vật'); await b.page.click('.fighter .face >> nth=4'); await shot(b, 'doi'); await b.page.click('.fighter .actions >> text=Đăng ký'); await state(b.page, 'title'); await a.page.click('.ranked >> text=Tìm đối thủ'); check(await both(l, (x) => wait(x.page, () => __game.state === 'playing' && __game.duel?.foes.size === 1, null, 45000)), 'bấm tìm trận khác thì vào trận thứ hai', (await Promise.all(l.map((x) => g(x, () => `${__game.state} ${__game.duel?.foes.size} ${document.querySelector('.ranked .note')?.textContent}`)))).join(' / ')); check(await wait(a.page, () => [...__game.duel.foes.values()][0]?.hero === 4) && await g(b, () => __game.player.arms.id === 'trong' && __game.input.loadProgress().avatar.hero !== 4), 'đấu trường cũng ra sân bằng người đã đăng ký, nhân vật chính không đổi');
  for (const x of l) { logs.push(...x.logs.filter((q) => !/permission_denied/i.test(q))); await x.browser.close(); }
}
if (on('bo')) {
  const l = await pair(['Mộ Kinh Vũ', 'Hàn Nhược Băng'], 1700), [a, b] = l; check(await match(l), 'hai người lên đài'); await a.page.waitForTimeout(21000);
  await g(b, () => { document.exitPointerLock?.(); return __game.toTitle(); }); check(await both([a], (x) => state(x.page, 'spoils', 8000).then(() => true, () => false)), 'đối thủ bỏ đi thì trận khép lại'); check(await wait(a.page, () => /Thắng Trận.*\+24/.test(document.querySelector('.dead')?.textContent ?? ''), null, 15000), 'người ở lại thắng', await text(a, '.dead'));
  await state(b.page, 'title'); await panel(b); check(await wait(b.page, () => document.querySelector('.elo b')?.textContent === '1676', null, 8000), 'người bỏ đài bị trừ điểm', await text(b, '.elo')); check(await g(b, () => __game.state === 'title'), 'người bỏ đài về thẳng màn hình chính');
  for (const x of l) { logs.push(...x.logs.filter((q) => !/permission_denied/i.test(q))); await x.browser.close(); }
}
if (on('yeu')) {
  const clock = (n) => fetch(`${BASE}so/__gio`, { method: 'POST', body: String(n) }), T = 3 * 3600_000, lech = (Math.floor(Date.now() / T) + 1) * T - Date.now() + 60_000; await clock(lech);
  try {
    const l = await Promise.all(['Lục Vô Trần', 'Tố Nguyệt'].map((n) => open({ online: true, save: save(n), width: 1100, height: 640 }))), [a, b] = l; await Promise.all(l.map(book)); check(/đang giáng thế/.test(await text(a, '.menu')), 'menu báo Thiên Yêu đang giáng thế');
    await Promise.all(l.map((x) => panel(x, 'Thiên Yêu'))); await shot(a, 'yeu'); await Promise.all(l.map((x) => x.page.click('.ranked >> text=Xuất trận')));
    check(await both(l, (x) => state(x.page, 'playing', 45000).then(() => true, () => false)), 'cả hai xuất trận'); check(await both(l, (x) => wait(x.page, () => __game.cave?.foes.size === 1 && __game.cave.def.raid)), 'tự ghép vào cùng một đội');
    for (const x of l) await g(x, () => { __game.player.limitDamage = () => 0; }); const go = (x, dx) => g(x, (d) => { const e = __game.enemies.find((q) => q.def.boss && q.alive) ?? __game.encounters.next; if (e) { const p = e.pos ?? e; __game.player.place(p.x + d, p.z - 1.8, 0); } }, dx);
    await go(a, 0); await wait(a.page, () => __game.enemies.some((e) => e.def.boss && e.alerted)); await a.page.waitForTimeout(500);
    for (let i = 0; i < 40 && !(await both(l, (x) => g(x, () => __game.cave.points > 3))); i++) { await Promise.all([go(a, -0.6), go(b, 0.6)]); await Promise.all(l.map((x) => g(x, () => { const e = __game.enemies.find((q) => q.def.boss && q.alive); if (e) __game.player.yaw = __game.player.yawTo(e.pos); __game.input.press('attack'); }))); await a.page.waitForTimeout(350); }
    const pts = await Promise.all(l.map((x) => g(x, () => __game.cave.points))); check(pts.every((p) => p > 3 && p < 100), 'mỗi người tự góp điểm theo sát thương của mình', pts.map((p) => p.toFixed(1)).join(' và ')); check(/điểm, còn [0-3]:/.test(await text(a, '.objective')), 'hiện điểm và giờ', await text(a, '.objective')); await shot(a, 'yeu_dau');
    for (const x of l) await g(x, () => { __game.cave.clock = 178.5; }); check(await both(l, (x) => state(x.page, 'spoils', 9000).then(() => true, () => false)), 'hết ba phút thì khép lại'); check(await both(l, (x) => wait(x.page, () => /Máu chung còn/.test(document.querySelector('.dead')?.textContent ?? ''))), 'ghi vào máu chung', await text(a, '.dead')); await shot(a, 'yeu_xong');
    await a.page.click('.dead >> text=Về Tranh Hạng'); await state(a.page, 'title'); check(await wait(a.page, () => document.querySelectorAll('.ranked .board li').length >= 2), 'bảng góp sức có cả hai'); check(await g(a, () => __game.input.loadProgress().stones) >= 3000, 'chưa trả thưởng trước giờ');
    await clock(lech + T); for (const x of l) await g(x, () => __game.ledger.flush()); const st = await g(a, () => __game.input.loadProgress().stones); check(st >= 3030, 'Thiên Yêu rút đi thì thưởng tự về', String(st));
    for (const x of l) { logs.push(...x.logs.filter((q) => !/permission_denied|status of 409/i.test(q))); await x.browser.close(); }
  } finally { await clock(0); }
}
if (on('google')) {
  const mail = `tu-si-${Date.now().toString(36)}@example.com`, login = async (x, press) => { const pop = x.page.waitForEvent('popup', { timeout: 15000 }); await press(); const w = await pop; await w.waitForLoadState(); if (await w.locator(`text=${mail}`).count()) await w.click(`text=${mail}`); else { await w.click('text=Add new account'); await w.fill('#email-input', mail); await w.click('#sign-in'); } };
  const a = await open({ online: true, save: save('Lục Vô Trần', { stones: 1234 }) }), b = await open({ online: true, save: save('Người Khác') }); await book(a); await state(b.page, 'title');
  await a.page.click('.menu >> text=Sổ Tu Sĩ'); await a.page.waitForSelector('text=Gắn tài khoản Google'); await shot(a, 'google'); await login(a, () => a.page.click('text=Gắn tài khoản Google')); check(await a.page.waitForSelector('text=Đã gắn tài khoản Google').then(() => true, () => false), 'gắn được tài khoản Google', await text(a, '.account')); await shot(a, 'google_xong');
  b.page.setDefaultTimeout(15000); await b.page.click('.menu >> text=Sổ Tu Sĩ'); await b.page.waitForSelector('text=Mở nhân vật bằng Google');
  // Tài khoản giả lập dùng chung nên lần này chọn lại đúng tài khoản đó
  await login(b, async () => { await b.page.click('.google .btn'); if (await b.page.locator('.google .btn >> text=/thật|lần nữa|Thay/').count()) await b.page.click('.google .btn'); });
  check(await wait(b.page, () => { const p = __game.input.loadProgress(); return p?.name === 'Lục Vô Trần' && p.stones === 1234; }, null, 15000), 'máy khác đăng nhập Google thì mở đúng nhân vật', await text(b, '.account')); check(await a.page.evaluate(() => __game.ledger.id) === await b.page.evaluate(() => __game.ledger.id), 'cùng một sổ'); await shot(b, 'google_mo');
  for (const x of [a, b]) { logs.push(...x.logs.filter((q) => !/Cross-Origin-Opener-Policy|apis\.google\.com|status of 40[04]/i.test(q))); await x.browser.close(); }
}
if (on('man')) await Promise.all([['nho', 667, 375], ['vua', 844, 390], ['bang', 1180, 820], ['may', 1280, 720], ['maylon', 1920, 1080]].map(async ([name, width, height]) => {
  const x = await open({ online: true, width, height, dpr: width > 1200 ? 1 : 2, touch: width < 1200, save: save('Lục Vô Trần Thượng Tiên', { tower: 3 }) }), { page } = x; await book(x); await page.waitForTimeout(400); await shot(x, `${name}_menu`);
  const fit = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).flatMap((e) => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1 ? [`${e.textContent.slice(0, 16)} ${b.left | 0},${b.top | 0},${b.right | 0},${b.bottom | 0}`] : []; }), sel);
  const menu = await fit('.menu button, .title h1'); check(!menu.length, `${name}: menu chính nằm gọn trong màn`, menu.join('; '));
  await fetch(`${BASE}so/__diem`, { method: 'POST', body: `${await g(x, () => __game.ledger.id)}|1234` }); await panel(x);
  for (const [t, k] of [['Đấu Trường', 'dt'], ['Thiên Yêu', 'ty'], ['Phong Thần Bảng', 'pt'], ['Mùa Giải', 'mg']]) { await panel(x, t); await shot(x, `${name}_${k}`); const bad = await fit('.ranked .ties, .ranked .tabs button, .ranked header .btn'); check(!bad.length && await page.evaluate(() => [...document.querySelectorAll('.ranked .half, .ranked .body')].every((h) => h.scrollWidth <= h.clientWidth + 1)), `${name}: ${t} nằm trong màn, không tràn ngang`, bad.join('; ')); }
  logs.push(...x.logs); await x.browser.close();
}));
r.end(logs); process.exit();
