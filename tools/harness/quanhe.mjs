/** Đạo hữu. tong: tông môn, chat, chức vụ. doi: đạo lữ, sư đồ, Song Tu Cảnh qua hai trình duyệt (cần npm run pk). man: bố cục trên điện thoại. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const only = process.argv[2] ?? '', on = (n) => !only || only === n, r = report(`Đạo hữu${only ? ` ${only}` : ''}`), { check } = r, logs = [], BASE = process.env.HARNESS_URL ?? 'http://localhost:5199/';
const save = (name, o = {}) => ({ ...IMMORTAL, stones: 3000, realm: 3, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name, ...o });
const wait = (page, f, arg, timeout = 12000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false);
/** Có sổ trên máy chủ mà không phải bấm qua bảng tài khoản. */
const book = async (x) => { const { page } = x; page.setDefaultTimeout(12000); await state(page, 'title'); await page.evaluate(async () => { const h = await __game.ledger.create(__game.input.loadProgress()); __game.adoptBook(h); __game.enterTitle(); }); return page.evaluate(() => __game.ledger.id); };
const calm = (page) => wait(page, () => !document.querySelector('.social.busy') && !!document.querySelector('.ties .body'));
const panel = async (page, tab) => { if (!(await page.evaluate(() => __game.ui.social.shown))) { await page.click('.menu >> text=Đạo Hữu'); await calm(page); } if (tab) await page.click(`.ties .tabs >> text=${tab}`); await calm(page); };
const press = async (page, sel) => { await page.click(sel); await page.waitForTimeout(60); await calm(page); };
const note = (page) => page.evaluate(() => document.querySelector('.ties .note')?.textContent ?? '');
const reload = async (page) => { await page.evaluate(() => { __game.ui.social.hide(); }); await panel(page); };
const TEN = `Thanh Vân ${Date.now().toString(36).slice(-5)}`;

if (on('tong')) {
  const [a, b] = await Promise.all([open({ online: true, save: save('Lục Vô Trần') }), open({ online: true, save: save('Tố Nguyệt', { realm: 1 }) })]), [ida, idb] = await Promise.all([book(a), book(b)]);
  await panel(a.page); await a.page.screenshot({ path: `${OUT}/qh_tim.png` });
  await a.page.fill('#sect-name', TEN); await press(a.page, '.ties >> text="Lập"');
  check(await a.page.evaluate((t) => document.querySelector('.ties h3')?.textContent === t && __game.input.loadProgress().ties.sect?.role === 'chu', TEN), 'lập tông môn ngay ở màn hình chính', await note(a.page));
  check(await a.page.evaluate(() => __game.input.loadProgress().stones) === 2700, 'trừ đúng 300 Linh Thạch');
  await press(a.page, '.seg >> text=Việc chung'); await press(a.page, 'text=đổi sang phải duyệt');
  await panel(b.page); await b.page.fill('[aria-label="Tìm tông môn"]', TEN); await press(b.page, '.ties >> text="Tìm"'); await press(b.page, '.folk >> text=Xin vào');
  check(await b.page.locator('.folk >> text=Đã xin').count() === 1, 'xin vào thì chờ duyệt', await note(b.page));
  await reload(a.page); await press(a.page, '.seg >> text=Thành viên'); await a.page.screenshot({ path: `${OUT}/qh_duyet.png` }); await press(a.page, '.folk >> text=Nhận');
  check(await a.page.locator('.folk li').count() === 2, 'tông chủ duyệt, có hai thành viên'); await reload(b.page);
  check(await b.page.evaluate((t) => document.querySelector('.ties h3')?.textContent === t, TEN), 'người được duyệt thấy tông môn');
  // Chat: gõ dở không mất, chữ lạ không thành thẻ
  await b.page.fill('.talk input', '<img src=x onerror=alert(1)> chào sư huynh'); await b.page.keyboard.press('Enter'); await calm(b.page);
  await a.page.fill('.talk input', 'đang gõ dở'); check(await wait(a.page, () => /chào sư huynh/.test(document.querySelector('.sectchat')?.textContent ?? ''), null, 14000), 'lời của đồng môn tự hiện');
  check(await a.page.evaluate(() => document.querySelectorAll('.sectchat img').length === 0 && document.querySelector('.talk input').value === 'đang gõ dở'), 'chat không chạy mã, không xóa chữ đang gõ');
  await a.page.keyboard.press('Enter'); await calm(a.page); await a.page.screenshot({ path: `${OUT}/qh_chat.png` });
  await a.page.click('.sectchat li:first-child .who'); await a.page.click('.sectchat >> text=Chặn'); await a.page.click('.sectchat >> text=Chặn thật?'); check(!/chào sư huynh/.test(await a.page.textContent('.sectchat')), 'chặn thì không thấy lời người đó nữa');
  // Góp đá, học kỹ năng, chức vụ
  await press(a.page, '.seg >> text=Việc chung'); await press(a.page, 'text=Góp 500'); check(/Đã góp 500/.test(await note(a.page)) && await a.page.locator('text=Góp 100').isDisabled(), 'góp đá, hết hạn mức thì nút khóa');
  await press(a.page, '.seg >> text=Kỹ năng'); const at0 = await a.page.evaluate(() => __game.input.loadProgress().ties); await press(a.page, '.folk li:first-child .btn');
  check(await a.page.evaluate(() => __game.input.loadProgress().ties.arts.kiem === 1) && at0.merit === 50, 'học kỹ năng tông môn ở màn hình chính', await note(a.page)); await a.page.screenshot({ path: `${OUT}/qh_kynang.png` });
  await press(a.page, '.seg >> text=Thành viên'); await press(a.page, '.folk >> text=Trưởng lão >> nth=-1'); check(/Trưởng lão/.test(await a.page.textContent('.folk')), 'phong trưởng lão');
  // Vào game: chỉ số có thật, mở được lúc tạm dừng
  await a.page.click('.ties >> text=Đóng'); await a.page.click('.menu >> text=Tiếp Tục'); await state(a.page, 'playing');
  check(await a.page.evaluate(() => Math.abs(__game.player.mods.attack - 0.02) < 1e-9), 'vào game thì công lực +2%', String(await a.page.evaluate(() => __game.player.mods.attack)));
  await a.page.evaluate(() => { document.exitPointerLock?.(); __game.pause(); }); await state(a.page, 'paused'); await a.page.click('.pause >> text=Đạo Hữu'); await calm(a.page); await a.page.screenshot({ path: `${OUT}/qh_dung.png` });
  check(await a.page.evaluate(() => document.querySelector('.ties h3') !== null), 'mở được bảng lúc tạm dừng'); await a.page.waitForTimeout(350); await a.page.keyboard.press('Escape'); check(await a.page.evaluate(() => !__game.ui.social.shown && __game.state === 'paused'), 'Esc chỉ đóng bảng, vẫn đang tạm dừng');
  await a.page.evaluate(() => __game.toTitle()); await state(a.page, 'title');
  // Mời ra
  await panel(a.page); await press(a.page, '.seg >> text=Thành viên'); await a.page.click('.folk >> text=Mời ra'); await press(a.page, '.folk >> text=Mời ra thật?'); check(await a.page.locator('.folk li').count() === 1, 'mời ra phải nhấn hai lần');
  await reload(b.page); check(await b.page.evaluate(() => __game.input.loadProgress().ties.sect === null && document.querySelector('#sect-name') !== null), 'người bị mời ra về màn tìm tông môn');
  await press(a.page, '.seg >> text=Việc chung'); await a.page.click('text=Giải tán tông môn'); await press(a.page, 'text=Giải tán hẳn'); check(await a.page.evaluate(() => document.querySelector('#sect-name') !== null), 'giải tán được', `${ida.slice(0, 3)}${idb.slice(0, 3)}`);
  for (const x of [a, b]) { logs.push(...x.logs.filter((l) => !/status of 409/.test(l))); await x.browser.close(); }
}

if (on('doi')) {
  const [a, b] = await Promise.all([open({ online: true, save: save('Lục Vô Trần', { realm: 5 }) }), open({ online: true, save: save('Tố Nguyệt', { realm: 1, avatar: { sex: 'f', outfit: 3 } }) })]), [ida, idb] = await Promise.all([book(a), book(b)]);
  // Gặp nhau ở Tiên Thành, bái sư từ thẻ
  const room = `th${Date.now().toString(36).slice(-6)}`; for (const x of [a, b]) check(await x.page.evaluate(([q, n]) => __game.openTown(q, n), [room, x === a ? 'Lục Vô Trần' : 'Tố Nguyệt']) === null, 'vào thành');
  check(await wait(b.page, () => [...__game.town.souls.values()].some((s) => s.kind === 'live')), 'thấy nhau trong thành');
  await b.page.evaluate(() => { document.exitPointerLock?.(); __game.ui.town.openCard([...__game.town.souls.values()].find((s) => s.kind === 'live')); }); await b.page.click('.tucard >> text=Ngỏ lời'); await b.page.screenshot({ path: `${OUT}/qh_the.png` });
  await b.page.click('.tucard >> text=Bái làm sư phụ'); check(await wait(b.page, () => /Đã ngỏ lời/.test(document.querySelector('.tucard .note')?.textContent)), 'bái sư từ thẻ tu sĩ', await b.page.textContent('.tucard .note'));
  for (const x of [a, b]) { await x.page.evaluate(() => { document.exitPointerLock?.(); __game.ui.town.close(); return __game.toTitle(); }); await state(x.page, 'title'); }
  await a.page.evaluate(() => __game.ledger.flush()); check(await wait(a.page, () => document.querySelector('.menu sup')?.textContent === '1'), 'menu báo có một lời ngỏ'); await a.page.screenshot({ path: `${OUT}/qh_menu.png` });
  await panel(a.page, 'Lời ngỏ'); await a.page.screenshot({ path: `${OUT}/qh_loi.png` }); await press(a.page, 'text=Nhận lời'); await panel(a.page, 'Sư đồ'); check(/Tố Nguyệt/.test(await a.page.textContent('.ties .body')), 'nhận đồ đệ'); await a.page.screenshot({ path: `${OUT}/qh_sudo.png` });
  // Đạo lữ
  await fetch(`${BASE}so/__than`, { method: 'POST', body: `${ida}|${idb}` });
  await panel(b.page, 'Đạo lữ'); await b.page.screenshot({ path: `${OUT}/qh_ngo.png` }); await b.page.fill('[aria-label="Mã nhà"]', ida); await press(b.page, '.half:last-child form .btn'); check(/Đã ngỏ lời/.test(await note(b.page)), 'ngỏ lời kết đạo lữ bằng mã nhà', await note(b.page));
  await reload(a.page); await panel(a.page, 'Lời ngỏ'); await press(a.page, 'text=Nhận lời'); await panel(a.page, 'Đạo lữ'); check(/Song Tu Cảnh/.test(await a.page.textContent('.ties .body')), 'thành đạo lữ, mở Song Tu Cảnh'); await reload(b.page); await panel(b.page, 'Đạo lữ'); await b.page.screenshot({ path: `${OUT}/qh_daolu.png` });
  // Hai người bấm vào cùng một lúc
  const n0 = await b.page.evaluate(() => __game.input.loadProgress().ties.mate.n);
  await Promise.all([a, b].map((x) => x.page.click('.ties .btn.go'))); check((await Promise.all([a, b].map((x) => state(x.page, 'playing', 40000).then(() => true, () => false)))).every(Boolean), 'cả hai vào Song Tu Cảnh', `${await note(a.page)} ${await note(b.page)}`);
  for (const x of [a, b]) await x.page.evaluate(() => { __game.player.limitDamage = () => 0; });
  check((await Promise.all([a, b].map((x) => wait(x.page, () => __game.cave.foes.size === 1 && __game.cave.meta.c === 'tinh')))).every(Boolean), 'thấy nhau trong Song Tu Cảnh');
  check((await Promise.all([a, b].map((x) => x.page.evaluate(() => __game.cave.guest)))).sort().join() === 'false,true', 'đúng một người dẫn đội');
  const put = (x, dx) => x.page.evaluate((d) => { const g = __game, e = g.encounters.next; if (e) { g.player.place(e.x + d, e.z - (e.boss ? 4 : 1), 0); g.player.invuln = 3; } }, dx);
  await Promise.all([put(a, -1), put(b, 1)]); check((await Promise.all([a, b].map((x) => wait(x.page, () => __game.cave.bond === 1 && __game.cave.zeal === 1.25)))).every(Boolean), 'đứng gần thì mạnh thêm 25%'); await a.page.waitForTimeout(500); await a.page.screenshot({ path: `${OUT}/qh_songtu.png` });
  await b.page.evaluate(() => { const p = __game.player, s = __game.world.area.spawn; p.place(s.x, s.z, 0); p.mp = 10; }); check((await Promise.all([a, b].map((x) => wait(x.page, () => __game.cave.bond === -1)))).every(Boolean) && await b.page.evaluate(async () => { const m = __game.player.mp; await new Promise((f) => setTimeout(f, 600)); return __game.player.mp <= m; }), 'xa nhau thì nội lực ngừng hồi'); await b.page.screenshot({ path: `${OUT}/qh_xa.png` });
  let boss = false;
  for (let i = 0; i < 120 && (await a.page.evaluate(() => __game.state)) === 'playing'; i++) { await Promise.all([put(a, -1.5), put(b, 1.5)]); await a.page.waitForTimeout(240); if (!boss && await a.page.evaluate(() => __game.enemies.some((e) => e.alive && e.alerted && e.def.boss))) { boss = true; await a.page.waitForTimeout(700); await a.page.screenshot({ path: `${OUT}/qh_boss.png` }); } for (const x of [a, b]) await x.page.evaluate(() => { const g = __game; for (const e of [...g.enemies]) if (e.alive && e.alerted && e.invuln <= 0) g.combat.hurt(e, Math.ceil(e.maxHp * 0.4), g.player); }); }
  check(boss && (await Promise.all([a, b].map((x) => wait(x.page, () => __game.state === 'spoils')))).every(Boolean), 'dẹp xong Song Tu Cảnh, có đôi Boss');
  await a.page.waitForTimeout(400); await a.page.screenshot({ path: `${OUT}/qh_xong.png` });
  await a.page.evaluate(() => __game.ledger.flush()); await b.page.evaluate(() => __game.ledger.flush()); await a.page.waitForTimeout(300); await a.page.evaluate(() => __game.ledger.flush());
  const got = await Promise.all([a, b].map((x) => x.page.evaluate(() => ({ n: __game.player.hold.ties.mate.n, duo: __game.player.hold.ties.duo, trips: Object.keys(__game.player.hold.trips).length })))); check(got.every((g) => g.n === n0 + 20 && g.duo === 1 && g.trips === 0), 'thân mật +20, tính một lượt song tu, không tính vào hai mươi bí cảnh', JSON.stringify(got));
  // Đóng thẻ ngay ở màn thưởng rồi vào lại đúng phòng cũ: trận mới, không nhận thắng của lần trước
  const db = (p, o = {}) => fetch(`http://127.0.0.1:9010/cave/${hall}/${p}.json?ns=demo-kiem-hiep-default-rtdb`, { ...o, headers: { Authorization: 'Bearer owner' } }).then((q) => q.json()), back = async (label) => {
    await Promise.all([a, b].map(async (x) => { await x.page.goto(BASE); await state(x.page, 'title'); await panel(x.page, 'Đạo lữ'); }));
    await Promise.all([a, b].map((x) => x.page.click('.ties .btn.go'))); const into = (await Promise.all([a, b].map((x) => state(x.page, 'playing', 40000).then(() => true, () => false)))).every(Boolean);
    const met = (await Promise.all([a, b].map((x) => wait(x.page, () => __game.cave?.foes.size === 1)))).every(Boolean); await a.page.waitForTimeout(3200);
    const s = await Promise.all([a, b].map((x) => x.page.evaluate(() => [__game.state, __game.encounters.remaining, __game.cave?.guest, __game.cave?.meta.n]))); check(into && met && s.every((q) => q[0] === 'playing' && q[1] === 3) && s[0][2] !== s[1][2] && s[0][3] === s[1][3], label, JSON.stringify(s));
  };
  const hall = await a.page.evaluate(() => __game.cave.link.room), old = await db('foes'); check(old !== null, 'còn gói quái của trận đã thắng trong phòng', String(old).slice(0, 40)); await back('đóng thẻ ở màn thưởng rồi vào lại: trận mới đủ ba ải');
  await Promise.all([a, b].map((x) => x.page.goto('about:blank'))); await a.page.waitForTimeout(500); await db('foes', { method: 'PUT', body: JSON.stringify(old) }); await db('meta', { method: 'PUT', body: JSON.stringify({ h: '1', c: 'tinh', g: 1, n: JSON.parse(old)[1] }) }); await back('thẻ phòng cũ ghi sai người dẫn: vẫn đúng một người dẫn, trận mới');
  // Trang trống giữa hai lượt không có sessionStorage nên bài thử tự kêu. Bị từ chối là đúng luật: thẻ trong thành chỉ ghi 5 giây một lần, và hai người giành cùng một chỗ thì một người phải sang chỗ kế
  for (const x of [a, b]) { logs.push(...x.logs.filter((l) => !/status of 409|permission_denied|Failed to read the 'sessionStorage'/i.test(l))); await x.browser.close(); }
}

if (on('man')) await Promise.all([['nho', 667, 375], ['vua', 844, 390], ['dai', 932, 430], ['bang', 1180, 820], ['may', 1280, 720], ['maylon', 1920, 1080]].map(async ([name, width, height]) => {
  const x = await open({ online: true, width, height, dpr: width > 1200 ? 1 : 2, touch: width < 1200, save: save('Lục Vô Trần', { tower: 3 }) }), { page } = x; await book(x); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/qh_${name}_menu.png` });
  const fit = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).flatMap((e) => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1 ? [`${e.textContent.slice(0, 16)} ${b.left | 0},${b.top | 0},${b.right | 0},${b.bottom | 0}`] : []; }), sel);
  const menu = await fit('.menu button, .title h1'); check(!menu.length && await page.locator('.menu .col:last-child button').count() >= 7, `${name}: menu chính đủ các nơi, nằm gọn trong màn`, menu.join('; '));
  await panel(page); check(!(await fit('.ties, .ties .tabs button, .ties > header .btn')).length, `${name}: bảng nằm trong màn`);
  await page.fill('#sect-name', `Vân ${name} ${Date.now().toString(36).slice(-5)}`); await press(page, '.ties >> text="Lập"');
  for (const [s, k] of [['Kỹ năng', 'kn'], ['Thành viên', 'tv'], ['Việc chung', 'vc']]) { await press(page, `.seg >> text=${s}`); await page.screenshot({ path: `${OUT}/qh_${name}_${k}.png` }); }
  const bad = await fit('.talk input, .talk .btn, .seg button, .ties .tabs button'); check(!bad.length, `${name}: ô chat và nút nằm trong màn`, bad.join('; '));
  check(await page.evaluate(() => [...document.querySelectorAll('.ties .half')].every((h) => h.scrollWidth <= h.clientWidth + 1)), `${name}: không tràn ngang`); check(await page.evaluate(() => document.querySelector('.sectchat').clientHeight > 90), `${name}: khung chat đủ cao`);
  await press(page, '.seg >> text=Việc chung'); await page.click('text=Giải tán tông môn'); await press(page, 'text=Giải tán hẳn');
  // Một lời ngỏ thật để đo hàng ba nút
  const other = await fetch(`${BASE}so/new`, { method: 'POST', body: JSON.stringify({ save: { ...save('Người Có Tên Khá Dài'), realm: 0 } }) }).then((q) => q.json()); await fetch(`${BASE}so/soc`, { method: 'POST', body: JSON.stringify({ id: other.id, key: other.key, op: 'ask', k: 'pupil', who: await page.evaluate(() => __game.ledger.id) }) }); await page.evaluate(() => __game.ui.social.hide()); await panel(page, 'Lời ngỏ'); const row = await fit('.folk li .btn'); check(await page.locator('.folk li .btn').count() === 3 && !row.length, `${name}: hàng lời ngỏ ba nút nằm trong màn`, row.join('; ')); await page.screenshot({ path: `${OUT}/qh_${name}_loi.png` });
  for (const t of ['Đạo lữ', 'Sư đồ', 'Lời ngỏ']) { await panel(page, t); check(await page.evaluate(() => [...document.querySelectorAll('.ties .half')].every((h) => h.scrollWidth <= h.clientWidth + 1)), `${name}: tab ${t} không tràn ngang`); }
  logs.push(...x.logs.filter((l) => !/status of 409/.test(l))); await x.browser.close();
}));
r.end(logs); process.exit();
