/** Biến chiêu và hủy chiêu: bấm phím thật qua DOM, bước mô phỏng từng tick 1/60 giây nên kết quả không phụ thuộc máy nhanh hay chậm. */
import { arena } from './arena.mjs';
import { open, report, SAVE } from './browser.mjs';

const r = report('đấu'), { browser, page, logs } = await open({ save: SAVE });
const shot = await arena(page);

// ── Biến chiêu ──
const MOVES = [
  ['waveBack', 'Hồi Long Trảm', 5, ['KeyS'], ['KeyQ'], 17, 60],
  ['waveFwd', 'Phá Sơn Kiếm', 5, ['KeyW'], ['KeyQ'], 16, 40],
  ['waveSide', 'Toàn Phong Trảm', 1.9, ['KeyD'], ['KeyQ'], 15, 40],
  ['dashBack', 'Kim Thiền Thoát Xác', 1.8, ['KeyS'], ['KeyE'], 34, 50],
  ['comboWave', 'Khai Thiên Trảm', 4, [], ['LMB', 'LMB', 'KeyQ'], 26, 60],
  ['airStrike', 'Lạc Nhạn Kích', 2.4, [], ['Space', '+14', 'LMB'], 22, 60],
  ['dodgeStrike', 'Hồi Mã Thương', 2.6, ['KeyD'], ['ShiftLeft', '+13', 'LMB'], 10, 40],
  ['swordShield', 'Kiếm Liên Hộ Thân', 1.9, ['KeyS'], ['KeyR'], 40, 60],
  ['swordLance', 'Nhất Kiếm Khai Sơn', 5, ['KeyD'], ['KeyR'], 34, 60],
  ['airWave', 'Thiên Ngoại Phi Tiên', 5, [], ['Space', '+12', 'KeyQ'], 22, 70],
  ['dodgeWave', 'Ảnh Kiếm Truy Hồn', 5, ['KeyD'], ['ShiftLeft', '+10', 'KeyQ'], 18, 50],
  ['comboThunder', 'Lôi Đình Trảm', 3, [], ['LMB', 'LMB', 'Digit2'], 24, 60],
];
const seen = {};
for (const [id, name, dist, hold, keys, peak, rest] of MOVES) {
  const a = await page.evaluate(([id, dist, hold, keys, peak]) => {
    const foes = T.reset(dist, 1), p = T.g.player;
    T.from = { x: p.pos.x, z: p.pos.z, mp: p.mp, hp: foes[0].hp, foe: foes[0] };
    hold.forEach(T.kd);
    for (const k of keys) {
      if (k[0] === '+') { T.step(Number(k.slice(1))); continue; }
      T.tap(k);
      if (k === 'LMB' && id.startsWith('combo')) { T.step(3); T.until(() => p.attack?.phase === 'recovery', 60); } else T.step(1);
    }
    hold.forEach(T.ku);
    T.step(peak);
    return { last: T.g.skills.moves.last };
  }, [id, dist, hold, keys, peak]);
  await shot(`combo_${id}`);
  const b = await page.evaluate((rest) => {
    T.step(rest + 40);
    const p = T.g.player, f = T.from, foe = f.foe;
    return { used: [...T.used], dmg: Math.round(f.hp - foe.hp), moved: +(p.pos.z - f.z).toFixed(1), side: +(p.pos.x - f.x).toFixed(1), busy: p.state !== 'free' || !!p.attack, ground: p.grounded };
  }, rest);
  seen[id] = b.dmg;
  r.check(a.last === id && b.used.includes(name) && b.dmg > 0 && !b.busy && b.ground, name, `sát thương ${b.dmg}, dời ${b.moved}m dọc, ${b.side}m ngang${a.last !== id ? `, ra nhầm ${a.last}` : ''}${b.busy ? ', KẸT động tác' : ''}`);
  if (id === 'waveBack' || id === 'dashBack') r.check(b.moved < -3, `${name} lùi khỏi địch`, `${b.moved}m`);
}
r.check(new Set(Object.values(seen)).size >= 10, 'mỗi chiêu một mức sát thương', JSON.stringify(seen));
const plain = await page.evaluate(() => { T.reset(5); T.tap('KeyQ'); T.step(40); const n = [...T.used]; T.reset(5); T.kd('KeyS'); T.tap('KeyQ'); T.step(80); T.tap('KeyQ'); T.step(50); T.ku('KeyS'); return { n, again: [...T.used] }; });
r.check(plain.n[0] === 'Kiếm Khí Tung Hoành', 'Q đứng yên vẫn là chiêu gốc');
r.check(plain.again[1] === 'Kiếm Khí Tung Hoành', 'biến chiêu đang hồi thì ra chiêu gốc', plain.again.join(' → '));
const quick = await page.evaluate(() => {
  const out = {};
  for (const [k, c] of [['KeyS', 'KeyQ'], ['KeyD', 'KeyQ'], ['KeyW', 'KeyQ'], ['KeyS', 'KeyE']]) {
    T.reset(5); T.kd(k); T.tap(c); T.ku(k); T.step(3); out[k + c] = T.used[0];
    // Nhấn giữa lúc đang vung rồi nhả hướng ngay
    T.reset(9); T.tap('LMB'); T.until(() => T.g.player.attack?.phase === 'active', 60); T.kd(k); T.tap(c); T.ku(k); T.step(20); out[`${k}${c} giữa đòn`] = T.used[0];
  }
  return out;
});
const want = { KeyS: 'Hồi Long Trảm', KeyD: 'Toàn Phong Trảm', KeyW: 'Phá Sơn Kiếm' };
r.check(Object.entries(quick).every(([k, v]) => v === (k.includes('KeyE') ? 'Kim Thiền Thoát Xác' : want[k.slice(0, 4)])), 'nhấn hướng thật nhanh vẫn ra đúng chiêu', JSON.stringify(quick));
await shot('hud_streak');

// ── Hủy chiêu ──
const cancel = await page.evaluate(() => {
  const out = [], p = T.g.player;
  const at = (hits, phase, far) => { T.reset(far ? 9 : 1.9); for (let i = 0; i < hits; i++) { T.tap('LMB'); T.until(() => p.attack?.def.id === `combo${i + 1}`, 60); if (i < hits - 1) T.until(() => p.attack?.phase === 'recovery', 60); } return T.until(() => p.attack?.phase === phase && (phase !== 'active' || far || p.attack.hit.size > 0), 60); };
  for (const [label, key, ok] of [['nhảy', 'Space', () => p.vy > 1], ['né', 'ShiftLeft', () => p.state === 'dodge'], ['đỡ', 'KeyV', () => p.guarding || p.sincePress < 0.05]]) for (const hits of [1, 2, 3]) for (const phase of ['windup', 'active', 'recovery']) {
    const found = at(hits, phase, false);
    T.kd(key);
    const ticks = T.until(ok, 60);
    T.ku(key);
    out.push({ label, hits, phase, found, ticks });
  }
  at(1, 'active', true); T.tap('Space'); const whiff = T.until(() => p.vy > 1, 60);
  at(1, 'recovery', false); T.kd('KeyW'); const run = T.until(() => !p.attack && p.velocity.length() > 2, 60); T.ku('KeyW');
  // Hủy bằng nhảy xong vẫn nối tiếp được chuỗi
  at(1, 'recovery', false); T.kd('KeyW'); T.tap('Space'); T.ku('KeyW'); T.until(() => p.grounded && p.vy <= 0 && T.g.engine.simTime > 0, 1); T.step(8); const alive = T.g.skills.comboHits;
  // Tuyệt kỹ xong là nhảy được, không phải đợi hết động tác
  T.reset(6); T.tap('KeyQ'); T.step(12); T.tap('Space'); const cast = T.until(() => p.vy > 1, 60);
  return { out, whiff, run, alive, cast };
});
const bad = cancel.out.filter((c) => c.found < 0 || c.ticks < 0 || c.ticks > 1);
r.check(bad.length === 0, `nhảy, né, đỡ cắt đòn trong 1 tick (${cancel.out.length} trường hợp)`, bad.length ? JSON.stringify(bad.slice(0, 6)) : `chậm nhất ${Math.max(...cancel.out.map((c) => c.ticks))} tick`);
r.check(cancel.whiff >= 0 && cancel.whiff <= 14, 'chém hụt vẫn nhảy được nhờ buffer', `${cancel.whiff} tick`);
r.check(cancel.run >= 0 && cancel.run <= 9, 'giữ phím chạy thì cắt thu chiêu', `${cancel.run} tick`);
r.check(cancel.alive >= 1, 'nhảy hủy không làm đứt chuỗi');
r.check(cancel.cast >= 0 && cancel.cast <= 4, 'phóng kiếm khí xong nhảy được ngay', `${cancel.cast} tick`);

// ── Thiền ──
const zen = await page.evaluate(() => {
  const p = T.g.player, start = (n) => { T.reset(9, n); p.hp = p.maxHp * 0.3; p.mp = 0; T.tap('KeyT'); T.step(1); };
  start(0); const on = p.state; T.step(180); const lift = p.liftY, hp = p.hp / p.maxHp, mp = p.mp / p.maxMp;
  const exits = {};
  for (const [label, key, ok] of [['nhảy', 'Space', () => p.vy > 1], ['né', 'ShiftLeft', () => p.state === 'dodge'], ['đỡ', 'KeyV', () => p.guarding], ['chém', 'LMB', () => !!p.attack], ['chạy', 'KeyW', () => p.state === 'free' && p.velocity.length() > 1], ['T', 'KeyT', () => p.state === 'free']]) { start(0); T.step(60); T.kd(key); exits[label] = T.until(ok, 30); T.ku(key); }
  start(1); T.step(180); const fight = p.hp / p.maxHp;
  start(0); T.step(60); p.onHurt(p.pos, 5, false); const hit = p.state;
  start(0); T.step(1100); const full = p.hp === p.maxHp && p.mp === p.maxMp;
  T.reset(9, 0); p.hp = p.maxHp * 0.4; T.tap('KeyT'); T.step(150);
  return { on, lift, hp, mp, exits, fight, hit, full };
});
await shot('thien');
r.check(zen.on === 'levitate' && zen.lift > 0.8 && zen.hp > 0.45 && zen.mp > 0.35 && zen.full, 'thiền bay lên, hồi máu và nội lực tới đầy', JSON.stringify({ bay: +zen.lift.toFixed(2), mau: +zen.hp.toFixed(2), noiLuc: +zen.mp.toFixed(2) }));
r.check(Object.values(zen.exits).every((t) => t >= 0 && t <= 6), 'thoát thiền ngay khi thao tác', JSON.stringify(zen.exits));
r.check(zen.hit === 'free' && zen.fight < zen.hp - 0.08, 'trúng đòn là thoát thiền, giữa trận hồi chậm hơn', `giữa trận ${zen.fight.toFixed(2)}, ngoài trận ${zen.hp.toFixed(2)}`);
r.end(logs);
await browser.close();
