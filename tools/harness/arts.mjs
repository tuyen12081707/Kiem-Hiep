/** Thần thông và cảnh giới: từng chiêu phải gây sát thương, dừng đúng lúc, không để lại hiệu ứng treo. */
import { arena } from './arena.mjs';
import { IMMORTAL, open, report, state } from './browser.mjs';

const half = process.argv[2] ?? ''; // 'chieu' hoặc 'bidong', bỏ trống thì chạy cả hai
const r = report('thần thông'), { browser, page, logs } = await open({ save: { ...IMMORTAL, realm: 5 } });
const shot = await arena(page);
await page.evaluate(() => { T.g.player.roaming = true; }); // thử từng thần thông, không giới hạn bốn chiêu mang theo
const own = await page.evaluate(() => [...T.g.player.skills]);
r.check(['fly', 'dharma', 'palm', 'domain'].every((s) => own.includes(s)), 'bản lưu đủ cảnh giới thì có thần thông tặng kèm', own.join(' '));

if (half !== 'bidong') {
// [id, phím, khoảng cách, tick chụp ảnh, tick chờ tiếp]
for (const [id, key, dist, peak, rest] of [['talisman', 'talisman', 5, 26, 60], ['thunder', 'thunder', 5, 28, 60], ['array', 'array', 5, 70, 200], ['palm', 'palm', 6, 44, 60], ['domain', 'domain', 5, 90, 400], ['swords', 'KeyR', 4, 50, 140]]) {
  await page.evaluate(([key, dist, peak]) => { const f = T.reset(dist, 3); T.f = { foes: f, hp: f.map((e) => e.hp), mp: T.g.player.mp }; T.art(key); T.step(peak); }, [key, dist, peak]);
  await shot(`art_${id}`);
  if (id === 'palm' || id === 'swords') { await page.evaluate((n) => T.step(n), id === 'palm' ? 14 : 34); await shot(`art_${id}2`); }
  const b = await page.evaluate((rest) => { T.step(rest + 60); const p = T.g.player; return { dmg: T.f.foes.map((e, i) => Math.round(T.f.hp[i] - e.hp)), used: [...T.used], free: p.state === 'free', busy: T.g.skills.arts.busy, held: T.g.spells.swords.filter((s) => s.state !== 'free').length }; }, rest);
  r.check(b.dmg.some((d) => d > 0) && b.free && !b.busy && b.held === 0, id, JSON.stringify(b));
}
// Pháp tướng: cùng một nhát chém phải đau hơn
const dh = await page.evaluate(() => { const hit = (on) => { const [e] = T.reset(2); if (on) { T.art('dharma'); T.step(80); } const hp = e.hp; T.tap('LMB'); T.step(40); return Math.round(hp - e.hp); }; const plain = hit(false), big = hit(true); T.tap('LMB'); T.step(12); return { plain, big, left: T.g.skills.arts.dharmaLeft }; });
await shot('art_dharma');
r.check(dh.big > dh.plain * 1.3 && dh.left > 0, 'pháp tướng chém kèm', JSON.stringify(dh));
r.check(await page.evaluate(() => { T.step(1100); return T.g.skills.arts.dharmaLeft === 0; }), 'pháp tướng tự tan');

}
if (half !== 'chieu') {
// Ngự kiếm
const fly = await page.evaluate(() => {
  const p = T.g.player; T.reset(9, 0); const z = p.pos.z; T.tap('KeyH'); T.step(50); const on = p.state, lift = p.liftY, mp0 = p.mp;
  T.kd('KeyW'); T.kd('Space'); T.step(45); T.ku('Space'); return { on, lift: +lift.toFixed(2), high: +p.liftY.toFixed(2), far: +(p.pos.z - z).toFixed(1), speed: +p.velocity.length().toFixed(1), used: +(mp0 - p.mp).toFixed(1) };
});
await shot('art_fly');
const land = await page.evaluate(() => { const p = T.g.player; T.ku('KeyW'); T.tap('KeyH'); T.step(1); const y = p.pos.y, st = p.state, ticks = T.until(() => p.grounded, 120); T.step(30); const held = T.g.spells.swords.filter((s) => s.state !== 'free').length;
  const exits = {}; for (const [n, k, ok] of [['chém', 'LMB', () => !!p.attack], ['Q', 'KeyQ', () => T.used.length > 1], ['E', 'KeyE', () => p.state === 'dash' || T.used.length > 1]]) { T.reset(9, 0); T.tap('KeyH'); T.step(50); T.tap(k); exits[n] = T.until(ok, 30); T.step(120); if (!p.grounded || p.liftY > 0.1) exits[n] = -9; }
  T.reset(9, 0); T.tap('KeyH'); T.step(40); p.mp = 0.3; T.step(150); const dry = p.state === 'free' && p.grounded;
  T.reset(9, 0); T.tap('KeyH'); T.step(40); p.onHurt(p.pos, 5, true); const hurt = p.state; T.step(120); return { st, ticks, held, exits, dry, hurt, y: +y.toFixed(2), ok: p.grounded }; });
r.check(fly.on === 'fly' && fly.lift > 1.5 && fly.high > fly.lift + 1 && fly.speed > 9, 'ngự kiếm bay lên, lao đi', JSON.stringify(fly));
r.check(land.st === 'free' && land.ticks > 0 && land.held === 0 && land.dry && land.ok && land.hurt === 'free' && Object.values(land.exits).every((t) => t >= 0), 'đáp xuống êm khi tắt, ra chiêu, cạn nội lực, trúng đòn', JSON.stringify(land));

// Bị động
const pas = await page.evaluate(() => {
  const p = T.g.player, C = T.g.combat, S = { id: 'x', kind: 'normal', damage: 1, posture: 1, knockback: 0, hitStop: 0, ranged: true };
  const [e] = T.reset(6); p.shield = p.maxShield; const hp = p.hp, sh = p.shield; C.strike(e, p, S, 0.2, p.center()); const ward = { hp: hp - p.hp, sh: sh - p.shield };
  p.shield = 0; p.invuln = 0; p.rebirth = true; p.hp = 5; C.strike(e, p, S, 50, p.center()); const reborn = { alive: p.alive, k: p.hp / p.maxHp, left: p.rebirth };
  const slow = (T.step(200), T.reset(3), T.art('domain'), T.step(60), T.g.skills.arts.slowOf(T.g.enemies[0]));
  T.reset(9, 0); p.hp = p.maxHp; T.g.skills.arts.tribulation(5, 0, () => {}); let low = 1; for (let i = 0; i < 700; i++) { T.step(1); low = Math.min(low, p.hp / p.maxHp); }
  const stand = { low, alive: p.alive, over: !T.g.skills.arts.inTrial }; p.hp = 2; T.g.skills.arts.tribulation(9, 0, () => {}); T.step(700);
  return { ward, reborn, slow, stand, frail: p.alive && p.hp >= 1 };
});
r.check(pas.ward.hp === 0 && pas.ward.sh > 0, 'linh quang hộ thể chịu đòn trước', JSON.stringify(pas.ward));
r.check(pas.reborn.alive && pas.reborn.k > 0.4 && !pas.reborn.left, 'nguyên anh tái sinh một lần', JSON.stringify(pas.reborn));
r.check(pas.slow < 0.8, 'kiếm vực làm chậm địch', String(pas.slow));
r.check(pas.stand.low < 1 && pas.stand.alive && pas.stand.over && pas.frail, 'thiên kiếp đánh trúng người đứng yên nhưng không giết', JSON.stringify(pas.stand));
await page.evaluate(() => { T.reset(9, 0); T.g.skills.arts.tribulation(5, 0, () => {}); T.step(118); });
await shot('art_tribulation');
await page.evaluate(() => { T.reset(9, 0); T.g.player.stones = 5000; T.g.player.realm = 5; T.step(20); });
await shot('hud');
await page.evaluate(() => { T.g.ui.openCultivate(T.g.player); });
await shot('cultivate');
// Đang bay: đòn cận chiến dưới đất không với tới, ám khí vẫn trúng
const air = await page.evaluate(() => {
  T.g.ui.closeCultivate(); const p = T.g.player; let n = 0, melee = 0; T.g.events.on('damage', (d) => { if (d.toPlayer && d.outcome === 'hit') n++; });
  const swing = (up) => { T.reset(9, 0); if (up) { T.tap('KeyH'); T.kd('Space'); T.step(70); T.ku('Space'); } const e = T.g.spawnEnemy('bandit', p.pos.x, p.pos.z + 1.5); e.place(p.pos.x, p.pos.z + 1.5, Math.PI); e.alerted = true; n = 0; for (let i = 0; i < 260; i++) { p.hp = p.maxHp; p.mp = p.maxMp; T.step(1); } return n; };
  return { ground: swing(false), air: swing(true), state: p.state, lift: +p.liftY.toFixed(1) };
});
r.check(air.ground > 0 && air.air === 0 && air.lift > 3, 'bay cao thì đòn cận chiến không với tới', JSON.stringify(air));
const cut = await page.evaluate(() => { const p = T.g.player, held = () => T.g.spells.swords.filter((s) => s.state !== 'free').length; T.reset(5, 1); T.tap('KeyR'); T.step(30); const on = held(); p.onBroken(); T.step(420); return { on, after: held() }; });
r.check(cut.on > 20 && cut.after === 0, 'gãy thế giữa Vạn Kiếm không để lại kiếm treo', JSON.stringify(cut));
for (const [label, key] of [['đang bay', 'KeyH'], ['giữa Vạn Kiếm', 'KeyR']]) {
  await page.evaluate((key) => { const p = T.g.player, [e] = T.reset(5, 1); T.tap(key); T.step(45); p.rebirth = false; p.shield = 0; p.invuln = 0; p.hp = 1; T.g.combat.strike(e, p, { id: 'x', kind: 'danger', damage: 1, posture: 1, knockback: 0, hitStop: 0, ranged: true }, 90, p.center()); T.auto = setInterval(() => T.step(3), 16); }, key);
  await page.waitForSelector('.dead:not(.hidden) .btn', { timeout: 15000 });
  await page.click('.dead .btn');
  await state(page, 'playing');
  const b = await page.evaluate(() => { clearInterval(T.auto); T.step(60); const p = T.g.player; return { st: p.state, lift: +p.liftY.toFixed(2), held: T.g.spells.swords.filter((s) => s.state !== 'free').length, ground: p.grounded }; });
  r.check(b.st === 'free' && Math.abs(b.lift) < 0.1 && b.held === 0 && b.ground, `chết lúc ${label} rồi đứng dậy sạch sẽ`, JSON.stringify(b));
}
// Hành tẩu lại: địch mạnh hơn, và vẫn giữ sau khi mở lại trang
const hpOf = () => page.evaluate(() => { const e = T.g.spawnEnemy('bandit', 0, -20); return { hp: e.maxHp, stones: e.stoneReward, cycle: T.g.progress.cycle, realm: T.g.player.realm }; });
const c0 = await hpOf();
await page.evaluate(() => { T.g.state = 'victory'; T.g.ui.cb.newJourney(); });
await page.waitForFunction(() => __game.state === 'playing' && __game.progress.cycle === 1, null, { timeout: 40000 });
const c1 = await hpOf();
await page.reload();
await state(page, 'title');
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')).cycle);
r.check(c1.hp > c0.hp * 1.5 && c1.stones > c0.stones && c1.realm === c0.realm && kept === 1, 'hành tẩu lại thì địch mạnh hơn và được lưu', JSON.stringify({ c0, c1, kept }));
await page.click('text=Khẩu Quyết');
await page.waitForTimeout(400);
await shot('khauquyet');
}
r.end(logs);
await browser.close();
