/** Bí kỹ của bốn đường tu: mỗi chiêu phải trúng đích, tự kết thúc, không để hiệu ứng treo, và chụp ảnh lúc rực nhất. */
import { arena } from './arena.mjs';
import { IMMORTAL, OUT, open, report, state } from './browser.mjs';

const only = process.argv[2] ?? '', r = report(`bí kỹ${only ? ` ${only}` : ''}`), logs = [];
// [id, thứ tự, khoảng cách, các tick chụp]
const ARTS = {
  kiem: [['shadowcut', 6, 4, [16, 34]], ['severance', 7, 6, [24, 42]], ['swordtomb', 8, 4, [34, 56]], ['starfall', 9, 7, [40, 66], 'tien'], ['bloodblade', 9, 5, [22, 34], 'ma'], ['skywheel', 0, 5, [18, 34, 54]], ['flashcut', 0, 5, [10, 26, 34]], ['swordtide', 0, 5, [22, 42]]],
  the: [['tigerfist', 6, 3, [18, 28]], ['quake', 7, 4, [26, 46]], ['goldbell', 8, 2.5, [26, 60]], ['elephant', 9, 6, [44, 76], 'tien'], ['bloodburst', 9, 3, [22, 36], 'ma'], ['lionroar', 0, 4, [18, 26]], ['skyfall', 0, 7, [16, 30]], ['fistrain', 0, 2.4, [20, 50]]],
  phap: [['firelotus', 6, 7, [40, 64]], ['icelance', 7, 5, [30, 46]], ['stormcage', 8, 7, [60, 110]], ['fiveseal', 9, 7, [60, 110], 'tien'], ['hellfire', 9, 7, [50, 130], 'ma'], ['chainbolt', 0, 5, [14, 34]], ['tornado', 0, 5, [40, 90]], ['meteors', 0, 7, [44, 80]]],
  linh: [['foxswarm', 6, 7, [30, 50]], ['revival', 7, 2.5, [40, 110]], ['azuredragon', 8, 5, [26, 46]], ['phoenix', 9, 7, [30, 72, 82], 'tien'], ['corpsebomb', 9, 6, [36, 66], 'ma'], ['thornbind', 0, 6, [20, 60]], ['moonwell', 0, 2.5, [30, 90]], ['beasttide', 0, 6, [34, 60]]],
};
await Promise.all(Object.entries(ARTS).filter(([p]) => !only || p === only).map(async ([path, arts]) => {
  const x = await open({ width: 960, height: 540, save: { ...IMMORTAL, realm: 5, path, roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Thử Chiêu', skills: [...IMMORTAL.skills, ...arts.map((a) => a[0])], avatar: { sex: path === 'linh' || path === 'phap' ? 'f' : 'm', outfit: 1 } } }), { page } = x;
  const shot = await arena(page);
  for (const [id, , dist, peaks, dao] of arts) {
    await page.evaluate(([id, dist, dao]) => { const g = __game, p = g.player; p.hold.dao = dao ?? 'tien'; p.carried = [id]; const f = T.reset(dist, 3); T.f = { foes: f, hp: f.map((e) => e.hp), mp: p.mp }; p.bell = 0; }, [id, dist, dao]);
    await page.evaluate(() => T.tap('Digit1'));
    let at = 0;
    for (const [i, t] of peaks.entries()) { await page.evaluate((n) => T.step(n), t - at); at = t; await shot(`ky_${path}_${id}${i + 1}`); }
    const b = await page.evaluate((bell) => { const p = __game.player, was = p.bell; T.step(420); const s = __game.spells; const live = {}; for (const [k, v] of Object.entries(s)) if (Array.isArray(v)) { const n = v.filter((q) => q && typeof q === 'object' && (q.state !== undefined ? q.state !== 'free' : q.mesh?.visible === true)).length; if (n) live[k] = n; } return { hit: T.f.foes.map((e, i) => Math.round(T.f.hp[i] - e.hp)), used: [...T.used], mp: Math.round(T.f.mp - p.mp), state: p.state, busy: __game.skills.arts.busy, bell: Math.round(was), live }; });
    r.check(b.hit.some((d) => d > 0) && b.used.length === 1 && b.state === 'free' && !b.busy && Object.keys(b.live).every((k) => path === 'linh' && k === 'swords' && b.live[k] === 1), `${path} ${id}`, JSON.stringify(b));
  }
  // Trọng 5 phải đau hơn trọng 1, và nhát thứ ba của liên hoàn mang dấu ấn đường tu
  const rank = await page.evaluate((id) => { const p = __game.player, go = (n) => { p.hold.arts = n > 1 ? { [id]: n } : {}; p.adopt(p.hero(), false); p.carried = [id]; const [e] = T.reset(3, 1), hp = e.hp; T.tap('Digit1'); T.step(260); return Math.round(hp - e.hp); }; const a = go(1), b = go(5); p.hold.arts = {}; return { a, b }; }, arts[0][0]);
  r.check(rank.b > rank.a * 1.3, `${path}: trọng 5 mạnh hơn trọng 1`, JSON.stringify(rank));
  const fin = await page.evaluate(() => { const [e] = T.reset(2.2, 1), hp = e.hp; const go = () => { for (let i = 0; i < 3; i++) { T.tap('LMB'); T.step(22); } }; const hits = []; const c = __game.combat, f = c.strike.bind(c); c.strike = (s, t, sp, ...x) => { hits.push(sp.id); return f(s, t, sp, ...x); }; go(); T.step(20); return { hits, dmg: Math.round(hp - e.hp) }; });
  await shot(`ky_${path}_lien_hoan`);
  await page.evaluate(() => T.step(120));
  r.check(fin.hits.some((h) => !/^combo/.test(h)), `${path}: nhát thứ ba có dấu ấn`, JSON.stringify(fin));
  logs.push(...x.logs); await x.browser.close();
}));
r.end(logs);
process.exit();
