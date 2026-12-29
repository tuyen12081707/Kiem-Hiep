/** Bản điện thoại: chạm thật (nhiều ngón) qua CDP, bố cục trên bốn cỡ màn hình, và một lượt trong WebKit. Dùng: node tools/harness/mobile.mjs [choi|bocuc|safari] */
import { IMMORTAL, open, OUT, report, SAVE, state as wait } from './browser.mjs';

const state = (page, s, ms = 15000) => wait(page, s, ms);
const only = process.argv[2], r = report('mobile'), all = [];
const g = (page, f, a) => page.evaluate(f, a);
/** Bộ ngón tay: mỗi ngón một id, gửi đúng như màn cảm ứng thật. */
async function fingers(page) {
  const c = await page.context().newCDPSession(page), on = new Map();
  const send = (type) => c.send('Input.dispatchTouchEvent', { type, touchPoints: [...on].map(([id, p]) => ({ id, x: p.x, y: p.y })) });
  const at = async (t) => (typeof t === 'string' ? page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, t) : t);
  const f = {
    down: async (id, t) => { on.set(id, await at(t)); await send('touchStart'); },
    move: async (id, x, y) => { on.set(id, { x, y }); await send('touchMove'); },
    up: async (id) => { on.delete(id); await send('touchEnd'); },
    tap: async (t, ms = 50) => { await f.down(9, t); await page.waitForTimeout(ms); await f.up(9); },
  };
  return f;
}
const B = { attack: '.at:has(.s-combo) .slot', wave: '.at:has(.s-wave) .slot', dash: '.at:has(.s-dash) .slot', swords: '.at:has(.s-swords) .slot', jump: '.t-jump .slot', dodge: '.t-dodge .slot', guard: '.t-guard .slot', lock: '.t-lock .slot', potion: '.at:has(.s-potion) .slot', zen: '.s-meditate', book: '.t-cultivate .slot', pause: '.t-pause .slot' };
const player = (page) => g(page, () => { const p = __game.player; return { x: p.pos.x, z: p.pos.z, y: p.pos.y, state: p.state, attack: p.attack?.def.id ?? '', yaw: __game.cam.yaw, el: p.element, up: p.grounded, guard: p.guarding }; });
const until = (page, f, a, timeout = 3000) => page.waitForFunction(f, a, { timeout, polling: 16 }).then(() => true, () => false);
const calm = (page) => until(page, () => __game.player.state === 'free' && !__game.player.attack && __game.player.grounded, null, 5000);

async function choi() {
  const { browser, page, logs } = await open({ width: 844, height: 390, dpr: 3, touch: true, settings: { quality: 'high' } });
  const f = await fingers(page), shot = (n) => page.screenshot({ path: `${OUT}/m_${n}.png` });
  await state(page, 'title');
  r.check(await g(page, () => document.querySelector('#ui').classList.contains('touch') && __game.engine.quality === 'medium'), 'nhận ra màn cảm ứng, đồ họa Vừa dù bản cũ lưu Cao');
  await page.waitForTimeout(700); await shot('title');
  await f.tap('.menu button'); await state(page, 'avatar'); await page.waitForTimeout(1500); await shot('nhanvat');
  if (await page.locator('.cast').count()) { await page.locator('[data-hero=long]').scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await f.tap('[data-hero=long]'); r.check(await until(page, () => document.querySelector('.bio b')?.textContent === 'Ngao Kình'), 'chạm chọn nhân vật'); await f.tap('.dungmao .go'); await page.waitForTimeout(900); }
  await shot('chon'); await f.tap('.path:nth-child(2)'); r.check(await until(page, () => document.querySelector('.fate h2')?.textContent === 'Thể Tu'), 'chạm chọn đường tu');
  // Mẫu nhân vật làm sẵn ẩn phần nặn mặt nên vào thẳng từ màn chọn đường tu
  const sculpt = await page.locator('.paths .look').count() > 0;
  if (sculpt) {
  await f.tap('.paths .look'); await page.waitForTimeout(1200); await shot('dungmao');
  // Cuộn bằng ngón tay ngay trên thanh trượt
  await f.down(1, { x: 150, y: 250 }); for (let i = 1; i <= 8; i++) { await f.move(1, 150, 250 - i * 16); await page.waitForTimeout(16); } await f.up(1);
  r.check(await until(page, () => document.querySelector('.dungmao .body').scrollTop > 40), 'cuộn bảng dung mạo bằng ngón tay');
  const v0 = await g(page, () => __game.avatarView.yaw); await f.down(1, { x: 650, y: 200 }); await f.move(1, 720, 200); await f.up(1);
  r.check(await g(page, (v) => __game.avatarView.yaw !== v, v0), 'vuốt để xoay nhân vật');
  }
  await f.tap(sculpt ? '.dungmao .go' : '.avatar .go'); if (await page.locator('.avatar .begin').count()) { await page.waitForTimeout(400); await f.tap('.avatar .begin'); } await state(page, 'playing'); await page.waitForTimeout(5200); await shot('vaotran');
  const a = await player(page);
  await f.down(1, { x: 130, y: 280 }); await f.move(1, 130, 215); await page.waitForTimeout(700);
  const b = await player(page), sprint = await g(page, () => __game.input.isHeld('sprint'));
  r.check(Math.hypot(b.x - a.x, b.z - a.z) > 2 && sprint, 'cần gạt: chạy, đẩy xa thì chạy nhanh', Math.hypot(b.x - a.x, b.z - a.z).toFixed(1));
  // Ba ngón: vừa chạy, vừa xoay camera, vừa chém
  await f.down(2, { x: 480, y: 150 }); await f.move(2, 540, 150); await f.down(3, B.attack);
  const hit = await until(page, () => __game.player.attack?.def.id.startsWith('combo')), c = await player(page);
  r.check(Math.abs(c.yaw - b.yaw) > 0.1 && hit && await g(page, () => __game.input.direction().f === 1), 'ba ngón cùng lúc: chạy, xoay, chém');
  await shot('bangon');
  await f.up(1); await f.up(2); await f.up(3); await page.waitForTimeout(1500); await f.down(3, B.attack);
  const seen = await g(page, () => new Promise((ok) => { const s = new Set(), t0 = performance.now(); (function k() { const id = __game.player.attack?.def.id; if (id) s.add(id); if (performance.now() - t0 > 2600) ok([...s]); else requestAnimationFrame(k); })(); }));
  r.check(seen.length >= 3, 'giữ Chém tự nối ba nhát', seen.join(' '));
  // Rời Chém sang Né phải ra né thường, không ra Hồi Thân Kiếm
  await f.up(3); await f.tap(B.dodge);
  const s = await g(page, () => new Promise((ok) => { const ids = new Set(); let dodge = false; const t0 = performance.now(); (function k() { const p = __game.player; if (p.state === 'dodge') dodge = true; if (dodge && p.attack) ids.add(p.attack.def.id); if (performance.now() - t0 > 700) ok({ dodge, ids: [...ids] }); else requestAnimationFrame(k); })(); }));
  r.check(s.dodge && s.ids.length === 0, 'thả Chém rồi Né: chỉ né', JSON.stringify(s));
  await calm(page);
  await f.tap(B.jump); r.check(await until(page, () => !__game.player.grounded), 'nút Nhảy'); await calm(page);
  await f.down(4, B.guard); r.check(await until(page, () => __game.player.guarding), 'giữ Đỡ'); await f.up(4); r.check(await until(page, () => !__game.player.guarding), 'thả Đỡ');
  const el = await g(page, () => __game.player.element); await f.tap('.elem'); r.check(await until(page, (e) => __game.player.element !== e, el), 'chạm đổi ngũ hành');
  await f.tap(B.zen); r.check(await until(page, () => __game.player.state === 'levitate'), 'nút Thiền'); await page.waitForTimeout(500); await f.tap(B.zen); await calm(page);
  await g(page, (p) => __game.player.place(p.x, p.z, 0), a); await until(page, () => !__game.inCombat && __game.player.grounded);
  await f.tap(B.book); await state(page, 'cultivate'); await page.waitForTimeout(400); await shot('tuluyen');
  await f.down(1, { x: 500, y: 300 }); for (let i = 1; i <= 8; i++) { await f.move(1, 500, 300 - i * 22); await page.waitForTimeout(16); } await f.up(1);
  r.check(await until(page, () => document.querySelector('.cult').scrollTop > 60), 'cuộn bảng tu luyện'); await page.waitForTimeout(500);
  await f.tap('.cult .close'); await state(page, 'playing');
  await f.tap(B.pause); await state(page, 'paused'); await page.waitForTimeout(300); await shot('tamdung');
  r.check(await g(page, () => ['Nửa trái', 'Né', `Lùi + ${document.querySelector('.slotw:has(.s-wave) kbd').textContent}`, `Trái / Phải + ${document.querySelector('.slotw:has(.s-swords) kbd').textContent}`, 'Chém, Chém, Cửu Thiên Dẫn Lôi', 'Bản đồ', 'Tự động'].every((t) => [...document.querySelectorAll('.keys kbd')].some((k) => k.textContent === t))), 'tên nút trong bí kíp', await g(page, () => [...document.querySelectorAll('.keys kbd')].map((k) => k.textContent).join(' | ')));
  await g(page, () => document.querySelector('.pause').scrollTo(0, 999));
  const code = await g(page, () => { const e = [...document.querySelectorAll('.pause .menu button')].find((x) => x.textContent === 'Nhập mật lệnh'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await f.tap(code); await page.waitForSelector('.cheat', { state: 'visible' });
  await page.keyboard.type('sai'); await f.tap('.cheat .btn'); const wrong = await g(page, () => __game.player.stones);
  await page.fill('.cheat input', 'Begamob1 '); await shot('matlenh'); await f.tap('.cheat .btn'); await page.waitForTimeout(200);
  r.check(wrong < 1000 && await g(page, () => __game.player.stones === 999999 && JSON.parse(localStorage.getItem('than-kiem-luc.save')).stones === 999999), 'mật lệnh: sai thì không, đúng thì đầy Linh Thạch và được lưu');
  await f.tap('.cheat .btn:last-child');
  await g(page, () => document.querySelector('.pause').scrollTo(0, 0)); await f.tap('.pause .menu button'); await state(page, 'playing');
  // Tới bồ đoàn, bấm lời nhắc
  await g(page, () => { const h = __game.world.area.shrine; __game.player.place(h.x + 1, h.z, 0); });
  await page.waitForSelector('.prompt:not(.hidden)', { timeout: 4000 }); await shot('loinhac');
  await f.tap('.prompt'); r.check(await state(page, 'cultivate', 5000).then(() => true, () => false), 'chạm lời nhắc để tương tác');
  // Cầm dọc thì phải xoay ngang mới chơi tiếp được
  await f.tap('.cult .close'); await state(page, 'playing');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); await shot('xoay');
  const up = await g(page, () => [__game.state, document.elementFromPoint(300, 800).closest('.turn') !== null]);
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(400);
  r.check(up[0] === 'paused' && up[1] && await g(page, () => __game.state === 'playing' && document.querySelector('.turn').getClientRects().length === 0), 'cầm dọc: tạm dừng và bắt xoay ngang, xoay lại chơi tiếp', up.join());
  all.push(...logs); await browser.close();

  const x = await open({ width: 844, height: 390, dpr: 3, touch: true, save: { ...IMMORTAL, cleared: [] } }), q = await fingers(x.page);
  await state(x.page, 'title'); await q.tap('.menu button'); await state(x.page, 'playing'); await x.page.waitForTimeout(2500);
  // Vào trận thật ở rừng trúc, địch trâu máu để còn thử đủ chiêu
  await g(x.page, () => { const p = __game.player, e = __game.world.area.encounters[1]; p.invuln = 1e6; p.place(e.x, e.z, 0); });
  await until(x.page, () => __game.enemies.length > 2); await g(x.page, () => { for (const e of __game.enemies) e.maxHp = e.hp = 1e6; });
  r.check(await until(x.page, () => __game.lockTarget), 'vào trận tự khóa mục tiêu');
  const t0 = await g(x.page, () => __game.enemies.indexOf(__game.lockTarget));
  await q.down(1, { x: 470, y: 200 }); await q.move(1, 510, 200); await q.move(1, 560, 202); await q.up(1);
  r.check(await until(x.page, (i) => __game.enemies.indexOf(__game.lockTarget) !== i, t0), 'vẩy ngang đổi mục tiêu');
  await q.tap(B.lock); await x.page.waitForTimeout(300); r.check(await g(x.page, () => !__game.lockTarget), 'nút Khóa: bỏ khóa không bị khóa lại');
  const used = (id) => until(x.page, (i) => (__game.skills.cooldowns?.[i] ?? 0) > 0 || document.querySelector(`.slotw:has(.s-${i}) .n`).textContent !== '', id, 1500);
  for (const id of ['wave', 'swords', 'talisman', 'thunder', 'array', 'dharma', 'palm', 'domain']) {
    await g(x.page, () => { const p = __game.player; p.mp = p.maxMp; __game.input.clear(); }); await calm(x.page);
    // Màn hình chỉ có bốn ô thần thông: cất bớt rồi mang chiêu cần thử
    await g(x.page, (i) => { const p = __game.player; if (p.skills.has(i) && !p.ready(i)) { p.carry(p.carried[0]); p.carry(i); } }, id); await x.page.waitForTimeout(80);
    await q.tap(`.slotw:has(.s-${id}) .slot`); const ok = await used(id); r.check(ok, `nút ${id}`);
    if (id === 'thunder') await x.page.screenshot({ path: `${OUT}/m_dangdanh.png` });
    await x.page.waitForTimeout(700);
  }
  // Kéo cần lùi + Kiếm khí = Hồi Long Trảm
  await calm(x.page); await x.page.waitForTimeout(3000); await g(x.page, () => { __game.player.mp = __game.player.maxMp; });
  await q.down(1, { x: 130, y: 250 }); await q.move(1, 150, 310); await q.tap(B.wave);
  r.check(await until(x.page, () => __game.skills.moves.cooldown?.('waveBack') > 0 || /Hồi Long/.test(document.querySelector('.callout').textContent)), 'kéo cần lùi + Kiếm khí ra Hồi Long Trảm'); await q.up(1);
  await x.page.waitForTimeout(900);
  // Chết khi đang giữ cần gạt và nút Chém: đứng dậy không được tự chạy hay tự chém, cần gạt vẫn dùng được
  await q.down(1, { x: 130, y: 280 }); await q.move(1, 130, 210); await q.down(3, B.attack); await x.page.waitForTimeout(300);
  await g(x.page, () => { const p = __game.player; p.invuln = 0; p.hp = 0; p.shield = 0; p.reborn = true; __game.events.emit('playerDied', {}); p.alive = false; });
  await x.page.waitForSelector('.dead:not(.hidden)', { timeout: 8000 }); await q.up(1); await q.up(3); await x.page.waitForTimeout(300);
  r.check(await g(x.page, () => __game.state === 'dead'), 'nhấc ngón lúc tử trận không bấm nhầm nút');
  await q.tap('.dead .btn'); await state(x.page, 'playing'); await x.page.waitForTimeout(800);
  const p0 = await player(x.page); await x.page.waitForTimeout(500); const p1 = await player(x.page);
  await q.down(1, { x: 130, y: 280 }); await q.move(1, 130, 210); await x.page.waitForTimeout(500); const p2 = await player(x.page); await q.up(1);
  r.check(Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.05 && !p1.attack && Math.hypot(p2.x - p1.x, p2.z - p1.z) > 1, 'đứng dậy: không kẹt nút, chạy lại được');
  // Tự hạ tải với chuỗi nhịp giả lập, chạy trong một lượt JS nên vòng lặp thật không xen vào
  const load = await g(x.page, () => {
    const e = __game.engine, run = (sec, fps) => { let t = 0; while (t < sec) { const f = typeof fps === 'function' ? fps(e.loadStep) : fps; e.adapt(1 / f); t += 1 / f; } return e.loadStep; }, fresh = () => { localStorage.removeItem('than-kiem-luc.load'); e.setQuality('medium'); }, o = {};
    fresh(); o.pin30 = run(40, 30);
    fresh(); run(20, 30); o.trannang = run(20, 20); o.saunang = run(400, 30);
    fresh(); run(6, 20); o.batdaunang = run(60, 30);
    fresh(); o.gpuyeu = run(60, (s) => [24, 26, 30, 36, 44][s]);
    fresh(); o.muot = run(30, 60); fresh(); return o;
  });
  r.check(load.pin30 <= 1 && load.saunang <= 1 && load.batdaunang <= 1 && load.gpuyeu === 4 && load.muot === 0, 'tự hạ tải: khóa 30 hình vẫn nét, GPU yếu thì hạ', JSON.stringify(load));
  all.push(...x.logs); await x.browser.close();
}
async function bocuc(name, width, height) {
  const { browser, page, logs } = await open({ width, height, dpr: 2, touch: true, save: { ...IMMORTAL, realm: 8, stones: 5000, area: 'huashan', cleared: ['huashan:0'] } });
  const f = await fingers(page), shot = (n) => page.screenshot({ path: `${OUT}/m_${name}_${n}.png` });
  await state(page, 'title'); await page.waitForTimeout(600); await shot('title');
  await f.tap('.menu button:nth-child(3)'); await state(page, 'avatar'); await page.waitForTimeout(1200);
  const cast = await page.locator('.cast').count() > 0; if (cast) { await shot('nhanvat'); await f.tap('.dungmao .go'); await page.waitForTimeout(900); }
  await shot('chon');
  const inside = (sel) => g(page, (s) => { const b = document.querySelector(s).getBoundingClientRect(); return b.top >= 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }, sel);
  for (const s of ['.paths', '.fate', '.name', '.begin']) r.check(await inside(s), `${name}: ${s} của màn chọn nằm trong màn`);
  // Linh căn ngẫu nhiên có câu dài ngắn khác nhau: tung nhiều lần, lần nào cũng không được chồng
  r.check(await g(page, () => Array.from({ length: 40 }, () => { document.querySelector('.fate .dice').click(); const b = (s) => document.querySelector(s).getBoundingClientRect(), hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; return !hit(b('.begin'), b('.fate')) && !hit(b('.begin'), b('.name')) && !hit(b('.paths'), b('.name')); }).every(Boolean)), `${name}: màn chọn không chồng nhau`);
  if (await page.locator('.paths .look').count()) {
  await f.tap('.paths .look'); await page.waitForTimeout(900); await shot('dungmao');
  r.check(await inside('.dungmao .go'), `${name}: nút lưu dung mạo nằm trong màn`);
  await f.tap(cast ? '.dungmao .go' : '.dungmao footer button:nth-last-child(2)'); await page.waitForTimeout(500);
  }
  await f.tap('.choose .back'); if (cast) { await page.waitForTimeout(400); await f.tap('.dungmao footer button'); } await state(page, 'title');
  const layout = () => g(page, () => {
    const out = [], box = (e) => e.getBoundingClientRect(), vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const taps = [...document.querySelectorAll('.tap')].filter(vis).map((e) => { const x = e.querySelector('.slot') ?? e; return [x.className + (e.textContent ?? '').slice(0, 14), box(x)]; });
    for (const [n, b] of taps) { if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push(`ngoài màn ${n}`); if (Math.min(b.width, b.height) < 33) out.push(`nhỏ ${n} ${b.width.toFixed()}`); }
    const hits = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    const round = (a, b) => Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < (a.width + b.width) / 2 - 1;
    for (let i = 0; i < taps.length; i++) for (let j = 0; j < i; j++) { const c = taps[i][0].includes('slot') && taps[j][0].includes('slot'); if ((c ? round : hits)(taps[i][1], taps[j][1])) out.push(`đè ${taps[i][0]} / ${taps[j][0]}`); }
    for (const s of ['.boss', '.vitals', '.purse', '.objective']) for (const [n, b] of taps) if (vis(document.querySelector(s)) && hits(box(document.querySelector(s)), b)) out.push(`${s} đè ${n}`);
    return [taps.length, out];
  });
  await f.tap('.menu button'); await state(page, 'playing'); await page.waitForTimeout(1500);
  const calm = await layout(); r.check(calm[1].length === 0, `${name}: dòng nhiệm vụ và nút không đè nhau lúc yên`, calm[1].join('; '));
  await f.tap(B.book); await state(page, 'cultivate'); await page.waitForTimeout(300); await shot('tuluyen');
  const up = () => g(page, () => [__game.player.totalUpgrades, __game.player.realm, document.querySelector('.cult').scrollTop]);
  const over = await g(page, () => { const b = (s) => document.querySelector(s).getBoundingClientRect(), c = b('.cult .close'); return ['.cult h2', '.cult .purse', '.cult .goal'].filter((s) => { const x = b(s); return Math.min(x.right, c.right) > Math.max(x.left, c.left) && Math.min(x.bottom, c.bottom) > Math.max(x.top, c.top); }); });
  await g(page, () => document.querySelector('.cult .rows .row .btn:not(:disabled)').scrollIntoView({ block: 'center' })); await page.waitForTimeout(120);
  const u0 = await up(); await f.tap('.cult .rows .row .btn:not(:disabled)'); await page.waitForTimeout(150); const u1 = await up();
  r.check(u1[0] === u0[0] + 1 && over.length === 0, `${name}: chạm Nâng trong bảng tu luyện, nút Đóng không che chữ`, `${u0} ${u1} ${over}`);
  await f.tap('.cult .close'); await state(page, 'playing');
  await g(page, () => { const e = __game.world.area.encounters.find((x) => x.boss); __game.player.place(e.x, e.z, 0); __game.player.invuln = 1e6; });
  await until(page, () => document.querySelector('.boss:not(.hidden)')); await g(page, () => { __game.ui.prompt('<kbd>Chạm</kbd> Bước sang Cổ Tự Hoang Phế'); __game.interact = () => {}; });
  await page.waitForTimeout(3500);
  const bad = await layout();
  r.check(bad[0] >= 21 && bad[1].length === 0, `${name}: nút đủ lớn, trong màn, không đè nhau`, `${bad[0]} nút ${bad[1].join('; ')}`);
  await shot('boss');
  await g(page, () => { __game.ui.hint('Kết hợp hướng để ra biến chiêu: <kbd>Kéo cần lùi</kbd> <kbd>Kiếm khí</kbd> lộn ngược phóng kiếm khí.'); __game.input.onUiAction('pause'); }); await page.waitForTimeout(300); await shot('tamdung');
  await g(page, () => { __game.ui.hidePause(); __game.ui.showDeath(); }); await page.waitForTimeout(1500); await shot('chet');
  await g(page, () => { __game.ui.hideScreens(); __game.ui.showHud(false); __game.ui.showVictory(__game.progress); }); await page.waitForTimeout(3200); await shot('thang');
  r.check(await inside('.win .actions button:last-child') && await inside('.win h2'), `${name}: màn chiến thắng vừa khung`);
  all.push(...logs); await browser.close();
}
async function safari() {
  const { browser, page, logs } = await open({ width: 844, height: 390, dpr: 2, touch: true, safari: true, save: SAVE });
  await state(page, 'title', 60000); await page.tap('.menu button'); await state(page, 'playing', 60000); await page.waitForTimeout(2500);
  await page.touchscreen.tap(780, 330); await page.waitForTimeout(150);
  r.check(await g(page, () => document.querySelector('#ui').classList.contains('touch')), 'WebKit: vào game, giao diện cảm ứng');
  await page.screenshot({ path: `${OUT}/m_webkit.png` });
  all.push(...logs.map((l) => `webkit ${l}`)); await browser.close();
}
const jobs = [];
if (!only || only === 'choi') jobs.push(choi());
if (!only || only === 'bocuc') jobs.push((async () => { await Promise.all([bocuc('ngang', 844, 390), bocuc('nho', 667, 375)]); await Promise.all([bocuc('doc', 768, 1024), bocuc('ipad', 1024, 768)]); })());
if (!only || only === 'safari') jobs.push(safari());
for (const j of await Promise.allSettled(jobs)) if (j.status === 'rejected') r.check(false, 'chạy hết bài', String(j.reason?.stack ?? j.reason).slice(0, 700));
r.end(all);
process.exit();
