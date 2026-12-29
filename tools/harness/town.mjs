/** Tiên Thành trên máy chủ giả lập (chạy npm run pk trước): ba trình duyệt riêng, thao tác thật. Tham số: gap (thấy nhau), noi (chat, thẻ, luật máy chủ), ru (rủ vào bí cảnh), dau (mời tỷ thí, rớt mạng), để trống là chạy hết. Ba phần độc lập nên chạy song song được. */
import { open, OUT, report, SAVE, state } from './browser.mjs';

const r = report('Tiên Thành'), g = (p, f, a) => p.evaluate(f, a), wait = (p, f, a, ms = 8000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const PART = process.argv[2] ?? '', on = (x) => !PART || PART === x, ROOM = `${(PART || 'k')[0]}${Date.now().toString(36)}`.slice(0, 12), DB = (path, o = {}) => fetch(`http://127.0.0.1:9010/${path}.json?ns=demo-kiem-hiep-default-rtdb`, { headers: { Authorization: 'Bearer owner' }, ...o });
const save = (name, x = {}) => ({ ...SAVE, path: 'kiem', roots: { els: ['kim', 'thuy'], odd: null }, seed: 3, name, talents: [], pills: 0, realm: 3, kills: 57, tower: 6, stones: 321, skills: ['combo', 'wave', 'fly'], ...x });
const enter = async (p, room = ROOM) => { await state(p, 'title'); await p.click('.menu >> text=Tiên Thành'); const box = p.locator('.duel:visible'); if (room) { await box.locator('[aria-label="Mã phòng"]').fill(room); await box.locator('text=Vào khu của bạn bè').click(); } else await box.locator('text=Vào thành').first().click(); await state(p, 'playing', 25000); };
if (!PART) for (const q of ['town', 'cards', 'report']) await DB(q, { method: 'DELETE' });
const [A, B, C] = await Promise.all([open({ save: save('Lục Vô Trần', { realm: 5 }), width: 1280, height: 720 }), open({ save: save('Mộ Kinh Vũ', { path: 'phap', realm: 2 }), width: 1280, height: 720 }), open({ save: save('Tô Uyển Nhi', { path: 'linh' }), width: 1100, height: 640 })]);
for (const q of [A, B, C]) q.page.setDefaultTimeout(9000);
const a = A.page, b = B.page, c = C.page, live = (p, n) => wait(p, (n) => __game.town && [...__game.town.foes.values()].filter((f) => f.alive).length === n, n);
const before = await g(a, () => localStorage.getItem('than-kiem-luc.save'));

try {
if (on('gap')) {
await enter(c); r.check(await g(c, () => [...__game.town.souls.values()].filter((s) => s.kind === 'elder').length >= 1), 'thành vắng vẫn có trưởng lão ngồi thiền');
{ const yaw = () => g(c, () => { __game.cam.follow = 0; return __game.cam.yaw; }); await c.mouse.move(400, 300); await c.waitForTimeout(150); const y = await yaw(); await c.mouse.move(600, 300, { steps: 8 }); await c.waitForTimeout(250); const d = Math.abs(await yaw() - y) % 6.283; r.check(d > 0.3 && d < 6, 'vào thành là rê chuột xoay được ngay, khỏi phải nhấp', d.toFixed(2)); }
await c.screenshot({ path: `${OUT}/town_alone.png` });
await c.keyboard.press('Escape'); await state(c, 'paused'); await c.click('text=Rời Tiên Thành'); await state(c, 'title', 15000);
}
await Promise.all([enter(a), enter(b)]);
r.check((await Promise.all([live(a, 1), live(b, 1)])).every(Boolean), 'hai người thấy nhau');
if (on('gap')) r.check(await g(a, () => [...__game.town.souls.values()].some((s) => s.kind === 'away' && s.name === 'Tô Uyển Nhi')), 'người đã rời đi vẫn ngồi thiền trong thành');
r.check(await g(a, () => { const s = [...__game.town.souls.values()].find((q) => q.kind === 'live'); return s.name === 'Mộ Kinh Vũ' && s.card.realm === 2 && s.card.path === 'phap'; }), 'đúng tên, cảnh giới, đường tu');

const near = async () => { await g(a, () => { __game.player.place(0, 5, 0); }); await g(b, () => __game.player.place(0.6, 7.2, Math.PI)); await wait(a, () => [...__game.town.foes.values()].some((f) => Math.hypot(f.pos.x - 0.6, f.pos.z - 7.2) < 0.3)); };
if (!on('gap')) await enter(c);
// Phải đợi máy kia thấy người thứ ba đã đi xa, nếu không phím F mở nhầm thẻ của người đó
const apart = async () => { await g(c, () => __game.player.place(-9, 20, 0)); await Promise.all([a, b].map((p) => wait(p, () => [...__game.town.foes.values()].some((f) => Math.hypot(f.pos.x + 9, f.pos.z - 20) < 0.5)))); }; if (!on('gap')) await apart();
if (on('gap')) {
// Đi lại, thiền, bay: máy kia thấy đúng dáng
await near(); await b.keyboard.down('KeyD'); await b.waitForTimeout(900); const mid = await g(a, () => [...__game.town.foes.values()][0].loco.speed); await b.keyboard.up('KeyD'); r.check(mid > 1, 'thấy người khác đang chạy', mid.toFixed(1));
await b.waitForTimeout(500); r.check(await g(a, async () => { const f = [...__game.town.foes.values()][0]; return Math.abs(f.pos.x - 0.6) > 1; }), 'vị trí đi theo');
await near(); await b.keyboard.press('KeyT'); r.check(await wait(a, () => [...__game.town.foes.values()][0].rig.current === 'levitate'), 'thấy người khác ngồi thiền'); await b.waitForTimeout(1500); await a.screenshot({ path: `${OUT}/town_meet.png` });
await enter(c); r.check(await wait(c, () => [...__game.town.foes.values()].some((f) => f.name === 'Mộ Kinh Vũ' && f.rig.current === 'levitate')), 'người vào sau vẫn thấy đúng dáng đang thiền');
const cid = await g(c, () => __game.town.link.uid); r.check(await wait(a, (id) => ![...__game.town.souls.values()].some((s) => s.kind === 'away' && s.uid === id), cid), 'chủ nhân trở lại thì thân ngồi thiền biến mất');
await b.keyboard.press('KeyW'); await b.waitForTimeout(500); await b.keyboard.press('KeyH'); r.check(await wait(a, () => { const f = [...__game.town.foes.values()].find((q) => q.name === 'Mộ Kinh Vũ'); return f.rig.current === 'ride' && f.pos.y - __game.collision.heightAt(f.pos.x, f.pos.z) > 1.8; }), 'thấy người khác ngự kiếm bay', await g(a, () => { const f = [...__game.town.foes.values()].find((q) => q.name === 'Mộ Kinh Vũ'); return [f.rig.current, f.pos.y.toFixed(1), __game.collision.heightAt(f.pos.x, f.pos.z).toFixed(1)].join(' '); })); await b.waitForTimeout(900); await a.screenshot({ path: `${OUT}/town_fly.png` });
await b.keyboard.press('KeyH'); await b.waitForTimeout(1200);

await apart();
// Đánh không ai mất máu
await near(); await g(a, () => { __game.lockTarget = null; }); const hp = await g(b, () => __game.player.hp); for (const k of ['attack', 'wave']) { await g(a, (k) => __game.input.press(k), k); await a.waitForTimeout(800); } r.check(await g(b, (hp) => __game.player.hp >= hp, hp), 'chém nhau trong thành không mất máu');
}
if (on('noi')) {
// Trò chuyện
r.check(await a.locator('.chatkey').isVisible() && /Enter/.test(await a.locator('.chatkey').textContent()), 'máy tính luôn thấy lối mở khung chat');
await a.keyboard.press('NumpadEnter'); r.check(await wait(a, () => __game.state === 'talk', null, 1500), 'Enter ở cụm phím số cũng mở chat'); await a.keyboard.press('Escape'); await state(a, 'playing');
await a.keyboard.down('Enter'); await a.waitForTimeout(80); for (let i = 0; i < 4; i++) await a.keyboard.down('Enter'); await a.keyboard.up('Enter'); r.check(await g(a, () => __game.state) === 'talk', 'nhấn Enter hơi lâu thì khung chat vẫn mở'); await a.keyboard.press('Escape'); await state(a, 'playing');
await g(a, () => document.querySelector('.chatkey').click()); r.check(await g(a, () => __game.state === 'talk' && document.activeElement.tagName === 'INPUT'), 'bấm vào thanh chat cũng mở được'); await a.keyboard.press('Escape'); await state(a, 'playing');
await a.keyboard.press('Enter'); await state(a, 'talk'); await a.fill('[aria-label="Lời nói"]', 'Chào <b>đạo hữu</b>, vcl http://x.vn'); await a.keyboard.press('Enter'); await state(a, 'playing');
const heard = await wait(b, () => document.querySelector('.town .log li span')) && await g(b, () => document.querySelector('.town .log li:last-child').textContent);
r.check(heard === 'Lục Vô TrầnChào <b>đạo hữu</b>, *** [liên kết]', 'chat tới nơi, không nhận mã HTML, che từ tục và đường dẫn', String(heard));
r.check(await wait(b, () => [...document.querySelectorAll('.soul .bubble:not(.hidden)')].some((q) => q.textContent.startsWith('Chào'))), 'lời nói hiện trên đầu'); await b.screenshot({ path: `${OUT}/town_chat.png` });
r.check(await g(a, async () => { const l = __game.town.link; await l.say('một'); return (await l.say('hai')) === false; }), 'máy chủ chặn nói dồn dập');

// Thẻ tu sĩ
await near(); await wait(a, () => document.querySelector('.prompt span')?.textContent === 'Mộ Kinh Vũ'); await a.keyboard.press('KeyF'); await state(a, 'talk'); await a.waitForTimeout(500); await a.screenshot({ path: `${OUT}/town_card.png` });
const card = await a.locator('.tucard').innerText(); r.check(/Mộ Kinh Vũ/.test(card) && /Kết Đan/.test(card) && /tầng 6/.test(card) && /57/.test(card) && !/321/.test(card), 'thẻ hiện đúng, không lộ Linh Thạch', card.replace(/\n+/g, ' ').slice(0, 160));
await a.click('text=Báo xấu'); await a.click('text=Tên không phù hợp'); r.check(await wait(a, () => /Đã ghi nhận/.test(document.querySelector('.tucard .note').textContent)), 'báo xấu được ghi nhận');
await a.click('.tucard >> text=Chặn'); await a.keyboard.press('Escape'); await state(a, 'playing'); const n0 = await g(a, () => document.querySelectorAll('.town .log li').length); await b.waitForTimeout(1700); await g(b, () => __game.town.say('nghe thấy không')); await wait(c, () => [...document.querySelectorAll('.town .log li')].some((l) => /nghe thấy/.test(l.textContent)));
r.check(await g(a, (n) => document.querySelectorAll('.town .log li').length === n, n0) && await g(c, () => [...document.querySelectorAll('.town .log li')].some((l) => /nghe thấy/.test(l.textContent))), 'chặn rồi thì không nghe nữa, người khác vẫn nghe');
await g(a, () => localStorage.removeItem('than-kiem-luc.chan'));

// Luật máy chủ
const cheat = await g(b, async () => { const { rt, root, base, slot, uid } = __game.town.link, no = (p) => p.then(() => 'LỌT', () => 'chặn'), c = (x) => rt.child(root, x), at = (x) => rt.ref(base, x), other = [...__game.town.foes.keys()][0], t = rt.serverTimestamp(), foe = [...__game.town.souls.values()].find((s) => s.kind === 'live').uid;
  return Promise.all([no(rt.set(c(`state/${other}`), '[]')), no(rt.set(c(`say/${other}`), { m: 'giả danh', t })), no(rt.set(c(`say/${slot}`), { m: 'x'.repeat(81), t })), no(rt.set(c(`mail/${other}/${other}00`), { f: other, m: 'i|abc' })), no(rt.set(c('slots/5'), { uid, s: 'a'.repeat(12), name: 'x', look: '{}', card: '{}', t })), no(rt.set(at(`cards/${foe}`), { name: 'x', look: '{}', card: '{}', t })), no(rt.set(at(`report/${uid}/${uid}`), { why: 0, name: 'x', t })), no(rt.get(at('report'))), no(rt.get(at('cards'))), no(rt.set(c(`state/${slot}`), 'x'.repeat(1501)))]); });
r.check(cheat.every((x) => x === 'chặn'), 'máy chủ chặn giả danh, đọc trộm báo xấu, ghi quá cỡ', cheat.join());
await g(b, async () => { const { rt, root, slot } = __game.town.link; for (const m of ['rác', '[[[', '[1,2]']) await rt.set(rt.child(root, `state/${slot}`), m); for (const f of __game.town.foes.keys()) for (const [i, m] of ['x|1', 'i|', 'y|khongmoi'].entries()) await rt.set(rt.child(root, `mail/${f}/${slot}9${i}`), { f: slot, m }).catch(() => {}); }); await a.waitForTimeout(500);
r.check(await g(a, () => __game.state === 'playing' && !!__game.town), 'gói tin rác và lời nhận giả không làm gì được');
const full = await g(c, async (room) => { const { Link, CITY } = await import('/src/net/link.ts'), got = []; let err = ''; for (let i = 0; i < 3; i++) try { got.push(await Link.join(room, 'Khách', '{}', CITY, '{}')); } catch (e) { err = e.message; } const n = got.length; for (const l of got) await l.leave(); return [n, err]; }, ROOM); r.check(full[0] === 2 && /đủ người/.test(full[1]), 'mỗi khu đúng 5 người', full.join());
}
if (PART === 'ru') {
const near2 = () => g(b, () => { const f = [...__game.town.foes.values()].find((x) => x.alive); __game.player.place(f.pos.x + 1.4, f.pos.z, 0); });
await wait(b, () => __game.town.people === 2); await near2();
r.check(await wait(b, () => document.querySelector('.prompt span')?.textContent === 'Lục Vô Trần'), 'đứng cạnh thì thấy tên');
await b.keyboard.press('KeyF'); await b.click('text=Rủ vào bí cảnh');
r.check(await wait(a, () => /Mộ Kinh Vũ rủ bạn vào bí cảnh/.test(document.querySelector('.invite:not(.hidden)')?.textContent ?? '')), 'lời rủ vào bí cảnh tới nơi');
await a.keyboard.press('KeyF');
const both = await Promise.all([a, b].map((p) => wait(p, () => __game.cave && __game.state === 'playing' && __game.cave.mates.size === 1, null, 25000)));
r.check(both.every(Boolean), 'nhận lời thì cả hai vào chung một bí cảnh', JSON.stringify(await Promise.all([a, b].map((p) => g(p, () => [__game.state, __game.cave?.mates.size, __game.cave?.link.room, __game.world.area?.id])))));
await a.screenshot({ path: `${OUT}/town_rucave.png` });
}
if (on('dau')) {
// Mời tỷ thí: từ thẻ, nhận bằng phím F, đấu xong về lại khu cũ
await near(); await wait(a, () => document.querySelector('.prompt span')?.textContent === 'Mộ Kinh Vũ'); await a.keyboard.press('KeyF'); await a.click('.tucard >> text=5 phút, hạ 5'); await a.screenshot({ path: `${OUT}/town_theleduel.png` }); await a.click('text=Mời tỷ thí'); r.check(await wait(b, () => /Lục Vô Trần mời/.test(document.querySelector('.invite:not(.hidden)')?.textContent ?? '')), 'lời mời tới nơi'); r.check(/5 phút, hạ 5 lần là thắng\. Bạn ra sân bằng nhân vật chính/.test(await g(b, () => document.querySelector('.invite')?.textContent)), 'lời mời ghi rõ thể lệ và người ra sân', await g(b, () => document.querySelector('.invite small.law')?.textContent)); await b.screenshot({ path: `${OUT}/town_invite.png` });
await b.keyboard.press('KeyF'); const met = await Promise.all([a, b].map((p) => wait(p, () => __game.duel && __game.state === 'playing' && [...__game.duel.foes.values()].some((f) => f.alive), null, 25000))); r.check(met.every(Boolean), 'nhận lời thì cả hai lên võ đài riêng'); r.check((await Promise.all([a, b].map((p) => wait(p, () => __game.duel.meta?.s === 300 && __game.duel.meta.g === 5 && __game.duel.phase === 'play', null, 15000)))).every(Boolean), 'trận theo đúng thể lệ người mời chọn');
r.check(await wait(c, () => __game.town.foes.size === 0), 'hai người rời thành');
await a.keyboard.press('Escape'); await state(a, 'paused'); await a.click('text=Về Tiên Thành'); r.check(await wait(a, (room) => __game.state === 'playing' && __game.town?.link.room === room, ROOM, 25000), 'đấu xong về lại đúng khu cũ');
const after = await g(a, () => JSON.parse(localStorage.getItem('than-kiem-luc.save'))), b0 = JSON.parse(before); r.check(after.realm === b0.realm && after.stones === b0.stones && after.area === b0.area && after.name === b0.name && b0.skills.every((k) => after.skills.includes(k)) && JSON.stringify(after.upgrades) === JSON.stringify(b0.upgrades), 'bản lưu không bị trận đấu ghi đè', ['realm', 'stones', 'area', 'name', 'skills', 'upgrades'].filter((k) => JSON.stringify(after[k]) !== JSON.stringify(b0[k])).map((k) => `${k}: ${JSON.stringify(b0[k])} thành ${JSON.stringify(after[k])}`).join('; '));
const fps = await g(a, () => new Promise((ok) => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 2500 ? requestAnimationFrame(f) : ok(n / 2.5); }; requestAnimationFrame(f); })); r.check(fps > 50, 'nhịp khung hình trong thành', fps.toFixed(0));
// Rớt mạng
await g(c, () => __game.town.link.rt.goOffline(__game.town.link.base)); r.check(await state(c, 'title', 15000).then(() => true, () => false) && await c.locator('text=Mất kết nối với Tiên Thành').isVisible(), 'rớt mạng thì về màn hình chính và nói rõ');
}
} catch (e) { r.check(false, 'bài thử dừng giữa chừng', String(e.stack).split('\n').filter((l) => /Error|town\.mjs/.test(l)).slice(0, 3).join(' ')); }
await Promise.all([A, B, C].map((q) => q.browser.close()));
r.end([...A.logs, ...B.logs, ...C.logs].filter((l) => !/permission_denied|PERMISSION_DENIED/i.test(l)));
