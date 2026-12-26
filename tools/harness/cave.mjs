/** Bí Cảnh. mot: đi một mình. doi: ba trình duyệt đi chung qua máy chủ giả lập (npm run pk), đổi trưởng đội giữa chừng. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const only = process.argv[2] ?? '', on = (n) => !only || only === n, r = report(`Bí Cảnh${only ? ` ${only}` : ''}`), logs = [];
const save = (name, o = {}) => ({ ...IMMORTAL, realm: 5, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name, ...o });
const enter = async (page) => { await state(page, 'title'); await page.click('.menu >> text=Bí Cảnh'); };
const wait = (page, f, arg, timeout = 15000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false);
/** Hạ mọi quái đang sống quanh mình như người chơi vừa chém trúng. */
const slay = (page, share = 1) => page.evaluate((share) => { const g = __game; for (const e of [...g.enemies]) if (e.alive && e.alerted && e.invuln <= 0) g.combat.hurt(e, Math.ceil(e.maxHp * share), g.player); }, share);
/** Đứng vào giữa trận kế tiếp. */
const go = (page, dx = 0) => page.evaluate((dx) => { const g = __game, d = g.encounters.next; if (d) { const k = d.boss ? 3 : 1; g.player.place(d.x + dx, d.z - k, 0); g.player.invuln = 3; } return d?.id ?? null; }, dx);
const foes = (page) => page.evaluate(() => Object.fromEntries(__game.enemies.filter((e) => e.alive).map((e) => [e.netId, [e.kind, +e.pos.x.toFixed(2), +e.pos.z.toFixed(2), Math.round(e.hp), e.maxHp]])));
const gap = (a, b) => { const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])]; return { same: ids.every((i) => a[i] && b[i] && a[i][0] === b[i][0]), far: Math.max(0, ...ids.filter((i) => a[i] && b[i]).map((i) => Math.hypot(a[i][1] - b[i][1], a[i][2] - b[i][2]))), hp: Math.max(0, ...ids.filter((i) => a[i] && b[i]).map((i) => Math.abs(a[i][3] - b[i][3]) / a[i][4])) }; };

if (on('mot')) {
  await Promise.all([['truc', 'Trúc Lâm'], ['tu', 'Cổ Tự'], ['son', 'Hoa Sơn']].map(async ([name, card]) => {
    const x = await open({ save: save('Lục Vô Trần') }), { page } = x; page.setDefaultTimeout(12000);
    await enter(page);
    await page.click(`.cavecard >> text=${card}`);
    if (name === 'truc') await page.screenshot({ path: `${OUT}/cave_menu.png` });
    await page.click('.cave >> text=Đi một mình');
    await state(page, 'playing');
    const cleared = await page.evaluate(() => JSON.stringify(__game.progress.cleared)), bag = await page.evaluate(() => __game.player.hold.bag.length);
    let last = '', same = 0;
    for (let i = 0; i < 90 && (await page.evaluate(() => __game.state)) === 'playing'; i++) { const id = await go(page); same = id === last ? same + 1 : 0; last = id; await page.waitForTimeout(220); if (i === 3) await page.screenshot({ path: `${OUT}/cave_${name}.png` }); await slay(page, 0.6); }
    r.check(await wait(page, () => __game.state === 'spoils'), `${card}: đi hết một mình`, last);
    r.check(await page.evaluate(([c, b]) => JSON.stringify(__game.progress.cleared) === c && __game.player.hold.bag.length > b, [cleared, bag]), `${card}: có đồ, không đụng tiến trình cốt truyện`);
    if (name === 'truc') { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/cave_end.png` }); await page.click('text=Đi lượt nữa'); r.check(await wait(page, () => __game.state === 'playing' && __game.encounters.remaining === 4), 'đi lượt nữa dựng lại đủ trận');
      await page.evaluate(() => { __game.player.rebirth = false; __game.player.invuln = 0; __game.player.shield = 0; __game.combat.hurt(__game.player, 1e6, __game.enemies[0]); }); r.check(await wait(page, () => __game.state === 'spoils'), 'một mình ngã xuống thì bí cảnh khép lại'); }
    logs.push(...x.logs); await x.browser.close();
  }));
}
if (on('doi')) {
  const [a, b, c] = await Promise.all([open({ save: save('Lục Vô Trần') }), open({ save: save('Tố Nguyệt', { avatar: { sex: 'f', outfit: 3 } }) }), open({ save: save('Hàn Phong', { path: 'the' }), width: 960, height: 540 })]), pages = [a.page, b.page, c.page];
  await enter(a.page); await a.page.click('.cavecard >> text=Trúc Lâm'); await a.page.click('text=Lập đội ba người'); await state(a.page, 'playing');
  const code = await a.page.evaluate(() => __game.cave.link.room);
  for (const p of [b.page, c.page]) { await enter(p); await p.fill('#cave-code', code.toUpperCase()); await p.click('text=Vào đội'); await state(p, 'playing'); }
  for (const p of pages) await p.evaluate(() => { __game.player.limitDamage = (d) => (window.mortal ? d : 0); });
  r.check((await Promise.all(pages.map((p) => wait(p, () => __game.cave.foes.size === 2)))).every(Boolean), 'ba người thấy nhau');
  r.check((await Promise.all(pages.map((p) => p.evaluate(() => __game.cave.guest)))).join() === 'false,true,true', 'người lập đội giữ quái');
  await Promise.all(pages.map((p, i) => go(p, i - 1)));
  r.check((await Promise.all(pages.map((p) => wait(p, () => __game.encounters.engaged && __game.enemies.filter((e) => e.alerted).length >= 2)))).every(Boolean), 'một người vào trận thì cả đội vào trận');
  // Đo độ lệch trong lúc quái đang đi lại và ra đòn
  const hits = await Promise.all(pages.map((p) => p.evaluate(() => { window.seen = 0; const f = __game.combat.strike.bind(__game.combat); __game.combat.strike = (s, t, ...x) => { if (t === __game.player) window.seen++; return f(s, t, ...x); }; return 0; })));
  let far = 0, hp = 0, same = true; const attacks = await Promise.all(pages.map((p) => p.evaluate(() => { window.swung = {}; for (const e of __game.enemies) { const f = e.begin.bind(e); e.begin = (d) => { (window.swung[e.netId] ??= []).push(d.id); f(d); }; } return 1; })));
  for (let i = 0; i < 16; i++) { await a.page.waitForTimeout(450); const s = await Promise.all(pages.map(foes)); for (const o of [s[1], s[2]]) { const g = gap(s[0], o); far = Math.max(far, g.far); hp = Math.max(hp, g.hp); same &&= g.same; } if (i === 6) await Promise.all([a.page.screenshot({ path: `${OUT}/cave_a.png` }), b.page.screenshot({ path: `${OUT}/cave_b.png` })]); }
  r.check(same && far < 2.6, 'quái ở cùng chỗ trên cả ba màn hình', `lệch xa nhất ${far.toFixed(2)}m, máu lệch ${(hp * 100).toFixed(1)}%`);
  const sw = await Promise.all(pages.map((p) => p.evaluate(() => window.swung))), cnt = (o) => Object.values(o).reduce((n, l) => n + l.length, 0);
  r.check(cnt(sw[0]) > 3 && Math.abs(cnt(sw[1]) - cnt(sw[0])) <= 2 && Math.abs(cnt(sw[2]) - cnt(sw[0])) <= 2, 'quái ra cùng số đòn trên cả ba máy', sw.map(cnt).join(' '));
  r.check((await Promise.all(pages.map((p) => p.evaluate(() => window.seen)))).filter((n) => n > 0).length >= 2, 'quái đánh trúng được cả người không giữ quái', (await Promise.all(pages.map((p) => p.evaluate(() => window.seen)))).join(' '));
  // Thành viên đánh thì máu quái ở máy trưởng đội giảm
  const before = await foes(a.page); await slay(b.page, 0.3); await a.page.waitForTimeout(700); const after = await foes(a.page), id = Object.keys(after)[0];
  r.check(id && after[id][3] < before[id][3] * 0.85, 'thành viên đánh trúng thì máu quái giảm ở máy trưởng đội', `${before[id]?.[3]} còn ${after[id]?.[3]}`);
  // Ngã xuống và được đỡ dậy
  await b.page.evaluate(() => { window.mortal = true; const p = __game.player; p.rebirth = false; p.invuln = 0; p.shield = 0; __game.combat.hurt(p, 1e6, __game.enemies[0]); window.mortal = false; });
  r.check(await wait(a.page, () => [...__game.cave.mates.values()].some((m) => m.name === 'Tố Nguyệt' && !m.foe.alive)), 'đồng đội thấy mình ngã xuống');
  const t0 = Date.now(); await a.page.evaluate(() => { const m = [...__game.cave.mates.values()].find((q) => q.name === 'Tố Nguyệt').foe; window.keep = setInterval(() => __game.player.place(m.pos.x + 0.6, m.pos.z, 0), 100); });
  await a.page.waitForTimeout(900); await a.page.screenshot({ path: `${OUT}/cave_down.png` });
  r.check(await wait(b.page, () => __game.player.alive), 'có người đứng cạnh thì dậy nhanh', `${((Date.now() - t0) / 1000).toFixed(1)}s`); await a.page.evaluate(() => clearInterval(window.keep));
  const clear = async (list, until) => { for (let i = 0; i < 70; i++) { if ((await list[0].evaluate(() => __game.encounters.remaining)) <= until || (await list[0].evaluate(() => __game.state)) !== 'playing') return; await Promise.all(list.map((p, k) => go(p, k - 1))); await list[0].waitForTimeout(260); await slay(list[i % list.length], 0.7); } };
  await clear(pages, 2);
  r.check((await Promise.all(pages.map((p) => wait(p, () => __game.encounters.remaining <= 2)))).every(Boolean), 'dọn trận nào thì cả đội cùng qua');
  // Trưởng đội rời đi
  await a.page.evaluate(() => __game.toTitle()); await state(a.page, 'title');
  r.check(await wait(b.page, () => !__game.cave.guest) && await wait(c.page, () => __game.cave.guest && __game.cave.mates.size === 1), 'trưởng đội rời đi thì người khác lên thay');
  await clear([b.page, c.page], 0);
  r.check((await Promise.all([b.page, c.page].map((p) => wait(p, () => __game.state === 'spoils')))).every(Boolean), 'cả đội còn lại cùng phá giải');
  await c.page.waitForTimeout(400); await c.page.screenshot({ path: `${OUT}/cave_won.png` });
  r.check((await Promise.all([b.page, c.page].map((p) => p.evaluate(() => __game.player.hold.bag.length)))).every((n) => n > 0), 'mỗi người có rương riêng');
  await b.page.click('text=Đi lượt nữa'); r.check((await Promise.all([b.page, c.page].map((p) => wait(p, () => __game.state === 'playing' && __game.encounters.remaining === 4)))).every(Boolean), 'trưởng đội mở lượt nữa thì cả đội đi lại từ đầu');
  await b.page.evaluate(() => __game.toTitle()); await c.page.evaluate(() => __game.toTitle()); await Promise.all([state(b.page, 'title'), state(c.page, 'title')]);
  await enter(a.page); await a.page.fill('#cave-code', code); await a.page.click('text=Vào đội'); r.check(await wait(a.page, () => /Không có đội/.test(document.querySelector('.cave .note')?.textContent ?? '')), 'mọi người rời đi thì phòng biến mất');
  for (const q of [a, b, c]) { logs.push(...q.logs); await q.browser.close(); }
}
// Bí cảnh có luật riêng, hai người, khách dùng bí kỹ của đường tu
if (on('moi')) {
  const [a, b] = await Promise.all([open({ save: save('Lục Vô Trần', { dao: 'tien' }) }), open({ save: save('Tố Nguyệt', { path: 'phap', dao: 'ma', avatar: { sex: 'f', outfit: 3 }, skills: [...IMMORTAL.skills, 'firelotus', 'hellfire'], carried: ['hellfire', 'firelotus'] }), width: 960, height: 540 })]), pages = [a.page, b.page];
  await enter(a.page); await a.page.click('.cavecard >> text=Lôi Vân Đài'); await a.page.click('text=Lập đội ba người'); await state(a.page, 'playing');
  const code = await a.page.evaluate(() => __game.cave.link.room);
  await enter(b.page); await b.page.fill('#cave-code', code.toUpperCase()); await b.page.click('text=Vào đội'); await state(b.page, 'playing');
  for (const p of pages) await p.evaluate(() => { window.zaps = 0; const g = __game, f = g.cave.blow.bind(g.cave); g.cave.blow = (t) => { window.zaps++; f(t); }; g.player.limitDamage = () => 0; });
  r.check((await Promise.all(pages.map((p) => p.evaluate(() => `${__game.cave.meta.c} ${__game.world.area.thunder}`)))).every((s) => s === 'loi true'), 'khách vào đúng bí cảnh, đúng bầu trời');
  await wait(a.page, () => __game.cave.foes.size === 1); await Promise.all(pages.map((p, i) => go(p, i)));
  await wait(b.page, () => __game.encounters.engaged && __game.enemies.filter((e) => e.alerted).length >= 2);
  const kinds = await Promise.all(pages.map(foes)); r.check(Object.values(kinds[1]).some((e) => e[0] === 'swordsman') && gap(...kinds).same, 'loại địch mới hiện giống nhau ở hai máy');
  const hp0 = Object.values(await foes(a.page)).reduce((s, e) => s + e[3], 0);
  await b.page.evaluate(() => { const g = __game, e = g.enemies.find((q) => q.alive && q.alerted); g.player.place(e.pos.x, e.pos.z - 4, 0); g.player.mp = g.player.maxMp; const c = `Digit${g.player.carried.findIndex((id) => ['hellfire', 'fiveseal', 'starfall', 'bloodblade', 'elephant', 'bloodburst', 'phoenix', 'corpsebomb'].includes(id)) + 1}`; window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); });
  await b.page.waitForTimeout(1500); await Promise.all(pages.map((p, i) => p.screenshot({ path: `${OUT}/cave_moi${i}.png` }))); await b.page.waitForTimeout(2600);
  const hp1 = Object.values(await foes(a.page)).reduce((s, e) => s + e[3], 0); r.check(hp1 < hp0, 'bí kỹ của khách trừ máu quái ở máy trưởng đội', `${hp0} còn ${hp1}`);
  // Trận đầu có thể đã xong vì bí kỹ, nên dọn nốt rồi đứng yên ở trận sau cho sét đánh
  await Promise.all(pages.map((p) => slay(p, 1))); await wait(a.page, () => !__game.encounters.engaged); await a.page.waitForTimeout(300); await Promise.all(pages.map((p, k) => go(p, k)));
  r.check((await Promise.all(pages.map((p) => wait(p, () => window.zaps >= 2)))).every(Boolean), 'sét của bí cảnh đánh ở cả hai máy', JSON.stringify(await Promise.all(pages.map((p) => p.evaluate(() => ({ zaps: window.zaps, phase: __game.cave.phase, t: +__game.cave.calamityT.toFixed(1), foes: __game.enemies.filter((e) => e.alive).map((e) => [e.alerted, Math.round(e.hp)]) }))))));
  for (let i = 0; i < 60 && (await a.page.evaluate(() => __game.state)) === 'playing'; i++) { await Promise.all(pages.map((p, k) => go(p, k))); await a.page.waitForTimeout(250); await Promise.all(pages.map((p) => slay(p, 0.5))); }
  r.check((await Promise.all(pages.map((p) => wait(p, () => __game.state === 'spoils')))).every(Boolean), 'hai người cùng dẹp xong');
  r.check((await Promise.all(pages.map((p) => p.evaluate(() => __game.player.hold.trips.loi)))).every((n) => n === 1), 'cả hai được ghi lần đầu dẹp');
  for (const q of [a, b]) { logs.push(...q.logs); await q.browser.close(); }
}
r.end(logs);
process.exit();
