/** Tỷ thí qua mạng trên máy chủ giả lập (chạy npm run pk trước). Hai trình duyệt riêng, thao tác thật. Tham số: danh (đánh nhau) hoặc mang (luật máy chủ, đầy phòng, mất mạng). PK_LIVE=1: đấu qua máy chủ thật. */
import { open, OUT, report, SAVE, state } from './browser.mjs';

const r = report('tỷ thí'), rc = r.check; r.check = (ok, l, i = '') => { if (process.env.DBG) console.log(ok ? '+' : 'X', l, i); rc(ok, l, i); };
const LIVE = !!process.env.PK_LIVE, ROOM = `${(process.argv[2] ?? "t")[0]}${Date.now().toString(36)}`.slice(0, 12), g = (p, f, a) => p.evaluate(f, a), wait = (p, f, a, ms = 8000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const save = (path, extra = {}) => ({ ...SAVE, path, roots: { els: ['kim'], odd: null }, seed: 3, name: path === 'kiem' ? 'Lục Vô Trần' : 'Mộ Kinh Vũ', talents: [], pills: 0, realm: 1, ...extra });
const enter = async (page, room = ROOM) => { await state(page, 'title'); await page.click('text=Tỷ Thí Võ Đài'); if (room) { await page.fill('[aria-label="Mã phòng"]', room); await page.click('text=Vào phòng bạn bè'); } else await page.click('text=Vào võ đài chung'); await state(page, 'playing', 30000); };
const out = [], A = await open({ path: LIVE ? '?mayChuThat' : '', save: save('kiem', { realm: 9, stones: 999999 }), width: 1100, height: 640 }), B = await open({ path: LIVE ? '?mayChuThat' : '', save: save('the'), width: 1100, height: 640 }), a = A.page, b = B.page;
for (const p of [a, b]) p.on('request', (q) => { const h = new URL(q.url()).hostname; if (!['localhost', '127.0.0.1', ''].includes(h) && !(LIVE && /\.firebasedatabase\.app$|^(identitytoolkit|securetoken)\.googleapis\.com$/.test(h))) out.push(q.url()); });
const s0 = await Promise.all([a, b].map((p) => g(p, () => localStorage.getItem('than-kiem-luc.save'))));
const lib = []; a.on('request', (q) => { if (/firebase/.test(q.url())) lib.push(q.url()); }); await state(a, 'title'); r.check(lib.length === 0, 'chơi đơn không tải thư viện mạng');
await enter(a); await enter(b);
// tre: giả đường truyền 4G xấu, trễ 80 đến 150 ms mỗi chiều, vẫn giữ thứ tự gói
if (process.argv[3] === 'tre') for (const p of [a, b]) await g(p, () => { const l = __game.duel.link; let last = 0; for (const k of ['send', 'mail']) { const f = l[k].bind(l); l[k] = (...x) => { const at = Math.max(last, performance.now() + 80 + Math.random() * 70); last = at; setTimeout(() => f(...x), at - performance.now()); }; } });
const seen = await Promise.all([a, b].map((p) => wait(p, () => [...(__game.duel?.foes.values() ?? [])].some((f) => f.alive))));
r.check(seen.every(Boolean), 'hai người thấy nhau');
r.check(await g(a, () => __game.input.locked), 'vào võ đài là đã khóa chuột, rê là xoay được ngay');
// Đủ hai người thì trận có giờ đếm ngược rồi mới cho đánh. Để mốc hạ cao cho bài thử không bị cắt ngang
const begun = () => Promise.all([a, b].map((p) => wait(p, () => ['free', 'play'].includes(__game.duel?.phase), null, 15000))); await begun();
r.check(await g(a, () => { const f = [...__game.duel.foes.values()][0]; return f.name === 'Mộ Kinh Vũ' && /^(hero|ready)/.test(f.rig.style.model) && __game.player.maxHp < 400; }), 'đúng tên, dung mạo, cảnh giới ngang nhau');
const PART = process.argv[2] ?? 'het', fight = PART !== 'mang', net = PART !== 'danh';
// Đứng đối mặt, trong vòng kết giới của sân (tâm z 76)
const face = async (d = 1.7) => { await g(a, (d) => { __game.player.place(0, 70, 0); __game.player.revive(); }, d); await g(b, (d) => { const p = __game.player; p.revive(); p.hp = p.maxHp; p.place(0, 70 + d, Math.PI); }, d); await wait(a, (d) => { const f = [...__game.duel.foes.values()][0]; return Math.abs(f.pos.z - 70 - d) < 0.3 && f.alive; }, d); await a.waitForTimeout(250); };
if (fight) {
await face();
await b.keyboard.down('KeyW'); await b.waitForTimeout(10); await b.keyboard.up('KeyW');
const hp = (p) => g(p, () => { const f = [...__game.duel.foes.values()][0]; return { me: __game.player.hp, all: __game.player.hp + __game.player.shield, foe: f.hp, max: __game.player.maxHp }; });
await g(b, () => { __game.player.shield = __game.player.maxShield = 0; });
await a.evaluate(() => __game.input.press('attack')); await a.waitForTimeout(1200);
const h1 = await hp(a), h2 = await hp(b); r.check(h2.me < h2.max && Math.abs(h1.foe - h2.me) < 1.5, 'chém trúng: hai máy cùng một số máu', `${h1.foe.toFixed(1)} và ${h2.me.toFixed(1)} trên ${h2.max}`);
r.check(await g(b, () => __game.duel.foes.size === 1) && await a.evaluate(() => document.querySelector('.foe .tag')?.textContent === 'Mộ Kinh Vũ'), 'hiện tên trên đầu đối thủ');
await a.screenshot({ path: `${OUT}/pk_a.png` });
// Gạt theo mắt nhìn: B nhấn đỡ khi thấy kiếm sắp chạm trên màn hình của mình
let parried = 0; for (let i = 0; i < 4; i++) {
  await face(); await g(b, () => { const p = __game.player, f = [...__game.duel.foes.values()][0]; window.__p = 0; const off = __game.events.on('parry', () => { window.__p++; }); const t = setInterval(() => { p.yaw = p.yawTo(f.pos); if (f.attack && f.attack.t > f.attack.windup * 0.55) { __game.input.press('guard'); __game.input.setTouch('guard', true); setTimeout(() => __game.input.setTouch('guard', false), 260); clearInterval(t); } }, 8); setTimeout(() => clearInterval(t), 1500); });
  await a.evaluate(() => __game.input.press('attack')); await b.waitForTimeout(1300); parried += await g(b, () => window.__p > 0 ? 1 : 0);
}
r.check(parried >= 3, 'gạt đúng lúc theo mắt nhìn', `${parried}/4`);
r.check(await g(a, () => __game.player.posture > 0 || __game.player.brokenT > 0), 'người bị gạt mất thế');
// Từng tuyệt kỹ phải gây sát thương và hiện bên máy kia
const hurt = {}; for (const k of ['wave', 'dash', 'talisman', 'thunder', 'swords', 'palm']) {
  await face(k === 'dash' ? 2.4 : 4); await g(b, () => { __game.player.invuln = 0; window.__fx = []; const d = __game.duel, f = d.replay.bind(d); d.replay = (x, e) => { window.__fx.push(e[2]); f(x, e); }; });
  const m0 = (await hp(b)).all; await g(a, (k) => { const p = __game.player; p.skills.add(k); p.mp = p.maxMp; __game.lockTarget = [...__game.duel.foes.values()][0]; for (const q in __game.skills.cooldowns) __game.skills.cooldowns[q] = 0; if (['talisman', 'thunder', 'palm'].includes(k)) { p.carried = [k, null, null, null]; __game.input.press('slot1'); } else __game.input.press(k); }, k);
  await b.waitForTimeout(k === 'swords' ? 700 : 450); if (k === 'swords' || k === 'thunder') await b.screenshot({ path: `${OUT}/pk_${k}.png` });
  await b.waitForTimeout(k === 'swords' ? 2600 : 1700); hurt[k] = [Math.round(m0 - (await hp(b)).all), await g(b, () => { delete __game.duel.replay; return new Set(window.__fx).size; })];
}
r.check(Object.values(hurt).every(([d]) => d > 0), 'mọi tuyệt kỹ đều trúng được người thật', JSON.stringify(hurt));
r.check(Object.entries(hurt).every(([k, [, n]]) => k === 'dash' || n > 0), 'đối thủ nhìn thấy hiệu ứng');
// Hạ gục và hồi sinh
await face(); await g(b, () => { __game.player.hp = 1; __game.player.invuln = 0; __game.player.shield = 0; }); await a.evaluate(() => __game.input.press('attack'));
const killed = await wait(a, () => __game.duel.kills === 1) && await g(b, () => __game.duel.deaths === 1 && !__game.player.alive); r.check(killed, 'hạ gục được tính cho cả hai bên');
r.check(await wait(b, () => __game.player.alive && __game.player.hp > 100, null, 5000), 'tự hồi sinh sau 3 giây'); await a.waitForTimeout(600);
r.check(await g(a, () => [...document.querySelectorAll('.ranks li')].map((l) => l.textContent).join('|') === 'Lục Vô Trần10|Mộ Kinh Vũ01'), 'bảng xếp hạng', await a.locator('.ranks').innerText().then((t) => t.replace(/\n/g, ' ')));
// Tạm dừng không được thành bất tử
await face(); await b.keyboard.press('Escape'); await state(b, 'paused'); await b.screenshot({ path: `${OUT}/pk_pause.png` }); await g(b, () => { const p = __game.player; p.invuln = 0; p.shield = p.maxShield = 0; }); const m1 = (await hp(b)).all; await a.evaluate(() => __game.input.press('attack')); await a.waitForTimeout(1200); r.check((await hp(b)).all < m1, 'đang mở bảng tạm dừng vẫn trúng đòn'); await b.keyboard.press('Escape'); await b.waitForTimeout(400); if (await g(b, () => __game.state === 'paused')) await b.click('text=Tiếp tục hành tẩu');
}
if (net) {
// Luật máy chủ: không giả danh, không sửa trạng thái người khác, không cướp chỗ
const cheat = await g(b, async () => { const { rt, root } = __game.duel.link, no = (p) => p.then(() => 'LỌT', () => 'chặn'), c = (x) => rt.child(root, x); return [await no(rt.set(c('state/0'), '[]')), await no(rt.push(c('mail/0'), { f: '0', m: '["x",1,999]' })), await no(rt.set(c('slots/0/name'), 'x')), await no(rt.remove(c('slots/0'))), await no(rt.set(c('slots/9'), { uid: 'x', name: 'x', look: '{}', t: 1 })), await no(rt.set(rt.child(root.parent.parent, 'khac'), 1)), await no(rt.set(c('state/1'), 'x'.repeat(4001))), await no(rt.set(c('mail/0/0ab'), { f: '1', m: '[]' })), await no(rt.set(c('mail/0/-rac'), { f: '1', m: '[]' })), await no(rt.get(c('mail/0'))), await no(rt.get(root)), await no(rt.set(rt.child(root.parent, 'ten-phong-la/slots/0'), { uid: 'x', name: 'x', look: '{}', t: 1 }))]; });
r.check(cheat.every((x) => x === 'chặn'), 'máy chủ chặn giả danh, sửa trộm, ghi quá cỡ', cheat.join());
await face(); await g(a, () => { const p = __game.player; p.invuln = 0; p.shield = p.maxShield = 0; });
await g(b, async () => { const { rt, root } = __game.duel.link; let i = 90; for (const m of ['rác', '["h",1,2,120,14,90,12,0,1,1,0]']) await rt.set(rt.child(root, `mail/0/1${i++}`), { f: '1', m }); await rt.set(rt.child(root, 'state/1'), 'rác'); }); await a.waitForTimeout(800); r.check(await g(a, () => __game.player.alive && __game.player.hp > __game.player.maxHp * 0.4 && __game.player.hp < __game.player.maxHp * 0.8), 'gói tin quá tay không giết được trong một đòn', await g(a, () => `${__game.player.hp}/${__game.player.maxHp}`));
// Thư giả: hồi âm và dội ngược không ứng với đòn nào, rồi một loạt đòn tối đa trong tích tắc
await face(); await g(a, () => { const p = __game.player; p.invuln = 0; p.shield = p.maxShield = 0; p.hp = p.maxHp; p.posture = 0; });
const flood = (list) => g(b, async (list) => { const { rt, root } = __game.duel.link; let i = 40; await Promise.all(list.map((m) => rt.set(rt.child(root, `mail/0/1${i++}`), { f: '1', m }).catch(() => {}))); }, list);
await flood([...Array(8).fill('["o",1,2,0,0,1]'), ...Array(12).fill('["r",1,999]')]); await a.waitForTimeout(700);
r.check(await g(a, () => { const p = __game.player; return p.hp === p.maxHp && p.posture === 0 && __game.duel.kills === 0; }), 'thư trả lời giả bị bỏ qua', await g(a, () => `${__game.player.hp}/${__game.player.maxHp}, thế ${__game.player.posture}, hạ ${__game.duel.kills}`));
await flood(Array(20).fill('["h",1,0,120,14,0,0,0,1,0,0]')); await a.waitForTimeout(700); r.check(await g(a, () => __game.player.alive), 'dồn hai mươi đòn tối đa một lúc không hạ gục được ngay', await g(a, () => `${Math.round(__game.player.hp)}/${__game.player.maxHp}`));
// Hai thẻ cùng tài khoản bấm vào cùng lúc phải ngồi hai chỗ khác nhau
const twin = await g(b, async (room) => { const { Link } = await import('/src/net/link.ts'), l = await Promise.all([Link.join(room, 'Song Sinh', '{}'), Link.join(room, 'Song Sinh', '{}')]), s = l.map((q) => q.slot); for (const q of l) await q.leave(); return s; }, `${ROOM.slice(0, 10)}zz`); r.check(twin[0] !== twin[1], 'hai thẻ vào cùng lúc ngồi hai chỗ', twin.join());
// Người rớt mạng không kịp dọn: chỗ quá hạn phải được nhường. Ghi bằng quyền quản trị của máy giả lập
for (const i of LIVE ? [] : [2, 3]) await fetch(`http://127.0.0.1:9010/pk/${ROOM}/slots/${i}.json?ns=demo-kiem-hiep-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ uid: 'ma', name: 'Bóng Ma', look: '{}', t: Date.now() - 90000 }) });
// Đầy phòng
const full = await g(b, async (room) => { const { Link } = await import('/src/net/link.ts'), got = []; let err = ''; for (let i = 0; i < 5; i++) try { got.push(await Link.join(room, 'Khách', '{}')); } catch (e) { err = e.message; } for (const l of got) await l.leave(); return [got.length, err]; }, ROOM); r.check(full[0] === 4 && /đủ người/.test(full[1]), 'phòng nhận tối đa 6 người, dọn được chỗ của người rớt mạng', full.join(', '));
// Rời phòng
if (process.env.DBG) console.log('trước khi rời', await g(a, () => [__game.state, __game.duel?.link.slot, document.querySelector('.duel .note').textContent]));
if (await g(a, () => __game.state === 'playing')) await a.keyboard.press('Escape'); await state(a, 'paused', 5000); await a.click('text=về màn hình chính'); await state(a, 'title', 15000);
r.check(await wait(b, () => __game.duel.foes.size === 0), 'người rời đi biến mất bên máy kia');
// Rời rồi vào lại ngay, phải ngồi yên được trong phòng và thấy nhau
const stay = async (p, ms) => { await enter(p); await p.waitForTimeout(ms); return g(p, () => __game.state === 'playing' && __game.duel?.foes.size === 1); };
r.check(await stay(a, 1500) && await wait(b, () => __game.duel.foes.size === 1), 'rời xong vào lại ngay được');
await B.browser.contexts()[0].setOffline(true).catch(() => {}); const lost = await wait(b, () => __game.state === 'title', null, 70000); r.check(lost && await b.evaluate(() => /Mất kết nối/.test(document.querySelector('.duel .note').textContent)), 'mất mạng thì về màn chính, có lời báo');
await B.browser.contexts()[0].setOffline(false); await b.click('.duel >> text=Quay lại'); await enter(b); await b.waitForTimeout(4000);
r.check(await g(b, () => __game.state === 'playing') && await g(a, () => [...__game.duel.foes.values()].some((f) => f.alive)), 'có mạng lại thì vào lại được và không bị đá ra');
await b.keyboard.press('Escape'); await state(b, 'paused', 5000); await b.click('text=về màn hình chính'); await state(b, 'title', 15000);
// Đổi dung mạo sau trận: cảnh giới và chiêu thức hành trình phải giữ nguyên
const core = () => g(b, () => { const s = JSON.parse(localStorage.getItem('than-kiem-luc.save')); return JSON.stringify([s.realm, s.stones, s.upgrades, s.skills, s.talents, s.area]); }), c0 = await core();
await b.click('.menu >> text=Đổi Dung Mạo'); await state(b, 'avatar'); await b.click('button:visible:text-is("Lưu dung mạo")'); await state(b, 'title', 15000); const [x0, x1] = [c0, await core()].map(JSON.parse); r.check(JSON.stringify([...x0.slice(0, 3), ...x0.slice(4)]) === JSON.stringify([...x1.slice(0, 3), ...x1.slice(4)]) && x0[3].every((k) => x1[3].includes(k)), 'đổi dung mạo sau trận không mất tu vi', `${c0} ${JSON.stringify(x1)}`);
}
// (so bản lưu)
const s1 = await Promise.all([a, b].map((p) => g(p, () => { window.dispatchEvent(new Event('beforeunload')); return localStorage.getItem('than-kiem-luc.save'); })));
r.check(s0[0] === s1[0] && (net || s0[1] === s1[1]), 'bản lưu hành trình không đổi một chữ');
r.check(out.length === 0, 'không gọi ra ngoài', out.slice(0, 3).join(' '));
await A.browser.close(); await B.browser.close();
r.end([...A.logs, ...B.logs].filter((l) => !/permission_denied|PERMISSION_DENIED|ERR_INTERNET_DISCONNECTED/i.test(l)));
