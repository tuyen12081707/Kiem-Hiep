/** Tự động đánh: bật bằng phím Z, tự đi hết bí cảnh, thua thì tích khổ luyện rồi đánh lại, buông tay thì lái tiếp, tab ẩn vẫn chạy.
 *  Đo độ khó: node tools/harness/auto.mjs do [cảnh giới] [nhân vật] in ra số lần thua trước khi qua được từng nơi. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
export const RUN = async (page, minutes, stop) => page.evaluate(async ([m, stop]) => {
  const g = __game, E = g.engine, out = [], t0 = performance.now(); let sim = 0, was = g.state;
  const raf = E.tick; E.tick = function (n) { this.last = n; };
  while (sim < m * 60 && performance.now() - t0 < 100_000) {
    for (let i = 0; i < 8; i++) { g.behind(0.1); sim += 0.1; if (g.state !== was) { if (g.state === 'spoils') out.push({ won: g.cave?.phase === 'won', along: +(g.cave?.along ?? 0).toFixed(2), s: Math.round(g.cave?.clock ?? 0), grit: g.player.hold.grit[g.cave?.meta.c] ?? 0, hp: +(g.player.hp / g.player.maxHp).toFixed(2) }); was = g.state; } }
    await new Promise((r) => setTimeout(r, 0));
    if (stop === 'win' && out.some((o) => o.won)) break;
  }
  E.tick = raf; return { out, sim: Math.round(sim), at: [+g.player.pos.x.toFixed(1), +g.player.pos.z.toFixed(1)], state: g.state, i: g.encounters.states().join('') };
}, [minutes, stop]);
/** Người chơi vừa tới cảnh giới này: đủ căn cơ để đột phá, học các chiêu mua được, chưa có đồ xịn. */
export const typical = (realm, path, hero, extra = {}) => { const need = [0, 2, 5, 8, 12, 16, 20, 24, 27, 30][realm] + 2, u = Math.floor(need / 4), up = { congLuc: u + (need % 4 > 0), noiLuc: u + (need % 4 > 2), hoiKhi: u, thePhach: u + (need % 4 > 1) };
  const gifts = { kiem: 'shadowcut', phap: 'firelotus', the: 'tigerfist', linh: 'foxswarm' }, more = { kiem: ['skywheel', 'severance'], phap: ['chainbolt', 'icelance'], the: ['lionroar', 'quake'], linh: ['thornbind', 'revival'] };
  const skills = ['wave', 'dash', 'talisman', gifts[path], ...(realm ? ['swords', 'thunder', more[path][0]] : []), ...(realm > 1 ? [more[path][1]] : [])];
  return { version: 1, area: 'bamboo', cleared: [], realm, stones: 0, upgrades: up, skills, carried: [gifts[path], ...(realm ? [more[path][0], 'thunder'] : ['talisman']), ...(realm > 1 ? [more[path][1]] : [])].slice(0, 4), path, roots: { els: ['kim'], odd: null }, talents: ['kiemTam'].slice(0, 0), seed: 7, name: 'Treo Máy', loops: 1, avatar: { hero }, trips: {}, ...extra }; };
if (process.argv[2] === 'do') {
  const STORY = 'mtrai msong mtuyet mcot msa mlo mloi mcung mhoang mtien'.split(' '), SR = [0, 0, 0, 1, 1, 2, 3, 4, 5, 6], realms = (process.argv[3] ?? '0,1,2,3').split(',').map(Number), heroes = (process.argv[4] ?? '0').split(',').map(Number), C = { 0: ['truc', 'mieu'], 1: ['tu', 'doc'], 2: ['son', 'loi'], 3: ['dia', 'hoa'], 4: ['huyet', 'song'], 5: ['kiem', 'thien'], 6: ['tuyet', 'luan'], 7: ['vuc'], 8: ['tien'] }; if (process.argv[5]) for (const k in C) C[k] = STORY.filter((_, i) => SR[i] === +k);
  await Promise.all(realms.flatMap((realm) => heroes.map(async (hero) => {
    const x = await open({ width: 480, height: 270, save: typical(realm, 'kiem', hero, { trips: Object.fromEntries(STORY.map((k) => [k, 1])) }) }), { page } = x; page.setDefaultTimeout(120000);
    await state(page, 'title');
    for (const c of C[realm]) {
      const err = await page.evaluate(([c, g]) => __game.openCave({ how: 'solo', c, g }, 'Treo Máy'), [c, STORY.includes(c) ? (c === 'mtrai' ? 1 : realm + 2) : realm + 1]); if (err) { console.log(c, err); continue; }
      await state(page, 'playing'); await page.evaluate(() => __game.setAuto(true));
      const r = await RUN(page, 60, 'win');
      console.log(`cảnh ${realm} nv ${hero} ${c} bậc ${realm + 1}: ${r.out.map((o) => `${o.won ? 'QUA' : Math.round(o.along * 100) + '%'}(${o.s}s)`).join(' ')} | ${r.state} ${r.at} ${r.i} ${r.sim}s`);
      await page.evaluate(() => __game.toTitle()); await state(page, 'title');
    }
    if (x.logs.length) console.log(x.logs.slice(0, 5)); await x.browser.close();
  })));
  process.exit();
}
const r = report('tự động'), logs = [], part = process.argv[2], wait = (page, f, arg, timeout = 20000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false);
const start = async (opt) => { const x = await open({ width: 960, height: 540, ...opt }); x.page.setDefaultTimeout(60000); await state(x.page, 'title'); return x; }, cave = async (page, c, g) => { const e = await page.evaluate(([c, g]) => __game.openCave({ how: 'solo', c, g }, 'Treo Máy'), [c, g]); if (!e) await state(page, 'playing'); return e; };
const parts = {
  /** Phím Z, tự đi, tự đánh, thua thì có khổ luyện, bảng tự bấm, người cầm lái thì nhường. */
  async phim() {
    const x = await start({ save: typical(0, 'kiem', 0) }), { page } = x; await cave(page, 'truc', 1);
    await page.keyboard.press('KeyZ'); const on = await wait(page, () => __game.auto.on && document.querySelector('.auto .active'), null, 3000), z0 = await page.evaluate(() => __game.player.pos.z);
    const moved = await wait(page, (z) => Math.abs(__game.player.pos.z - z) > 3, z0, 8000); await page.screenshot({ path: `${OUT}/auto_hud.png` });
    r.check(on && moved, 'phím Z bật, tự chạy tới trận', JSON.stringify({ on, moved }));
    await page.keyboard.down('KeyS'); await page.waitForTimeout(400); const hand = await page.evaluate(() => { const { f, r } = __game.input.pilot; return { f, r, dir: __game.input.direction() }; }); await page.keyboard.up('KeyS'); 
    const back = await wait(page, () => { const g = __game, { f, r } = g.input.pilot; return Math.hypot(f, r) > 0.5 || (g.player.attack && !g.input.steering); }, null, 6000);
    r.check(hand.f === 0 && hand.r === 0 && hand.dir.f === -1 && back, 'giữ phím thì người chơi cầm lái, buông ra lái tiếp', JSON.stringify({ ...hand, back }));
    // Ép thua: máu còn 1 và địch đánh trúng
    await page.evaluate(() => { const g = __game; g.enemies.slice(0, 1).forEach((e) => g.combat.hurt(g.player, 99999, e)); }); const lost = await wait(page, () => __game.state === 'spoils', null, 9000);
    const l = await page.evaluate(() => ({ grit: __game.player.hold.grit.truc, guard: __game.cave.guard, zeal: __game.cave.zeal, text: document.querySelector('.dead').innerText })); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/auto_board.png` });
    r.check(lost && l.grit === 1 && l.guard < 1 && l.zeal > 1 && /Khổ luyện 1/.test(l.text) && /Treo máy: 1 lượt/.test(l.text), 'bại trận được một tầng khổ luyện, có ghi trên bảng', JSON.stringify(l));
    const again = await wait(page, () => __game.state === 'playing' && __game.auto.on, null, 9000); r.check(again, 'bảng tự bấm Đi lượt nữa');
    const w = await RUN(page, 40, 'win'), after = await page.evaluate(() => ({ grit: __game.player.hold.grit.truc ?? 0, trip: __game.player.hold.trips.truc ?? 0 })); r.check(w.out.at(-1)?.won && after.grit === 0 && after.trip === 1, 'đánh tới khi dẹp xong, khổ luyện trả về 0', JSON.stringify({ ...after, luot: w.out.length }));
    await page.evaluate(() => __game.setAuto(false)); logs.push(...x.logs); await x.browser.close();
  },
  /** Tab ẩn: không vẽ nữa mà trận vẫn chạy, quay lại vẫn đang chơi. Không treo máy thì tạm dừng như cũ. */
  async an() {
    const x = await start({ save: typical(2, 'kiem', 0) }), { page } = x; await cave(page, 'truc', 1); const hide = (h) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); const E = __game.engine; E.tickRaw ??= E.tick; E.tick = h ? (n) => { E.last = n; } : E.tickRaw; document.dispatchEvent(new Event('visibilitychange')); }, h);
    await page.evaluate(() => __game.setAuto(true)); await page.waitForTimeout(300); const t0 = await page.evaluate(() => __game.engine.simTime); await hide(true); await page.waitForTimeout(4000);
    const a = await page.evaluate((t) => ({ s: __game.state, run: __game.engine.simTime - t }), t0); await hide(false); await page.waitForTimeout(300); const b = await page.evaluate(() => ({ s: __game.state, run: __game.backstage.running }));
    r.check(a.s === 'playing' && a.run > 3 && b.s === 'playing' && !b.run, 'ẩn tab vẫn đánh tiếp, mở lại thì vẽ tiếp', JSON.stringify({ a, b }));
    await page.evaluate(() => __game.setAuto(false)); await hide(true); await page.waitForTimeout(200); r.check(await page.evaluate(() => __game.state === 'paused'), 'không treo máy thì ẩn tab là tạm dừng'); await hide(false);
    // Thành giả chỉ tồn tại trong một lượt chạy, để khung hình kế tiếp không gọi vào nó
    r.check(await page.evaluate(() => { const g = __game; g.town = {}; g.setAuto(true); const off = !g.auto.on; g.town = null; return off; }), 'trong thành không bật được'); await page.evaluate(() => { __game.town = null; });
    logs.push(...x.logs); await x.browser.close();
  },
  /** Ba màn chính: đi hết rừng trúc rồi tự qua Cổ Tự. */
  async chinh() {
    const x = await start({ save: { ...typical(1, 'kiem', 0), loops: 0 } }), { page } = x; await page.evaluate(() => __game.carryOn(__game.input.loadProgress())); await state(page, 'playing'); await page.evaluate(() => __game.setAuto(true));
    let area = '', n = 0; for (; n < 14 && area !== 'temple'; n++) { const w = await RUN(page, 1); await page.waitForTimeout(900); area = await page.evaluate(() => __game.world.area.id); if (w.state === 'title') break; }
    r.check(area === 'temple', 'tự dọn Trúc Lâm rồi sang Cổ Tự', `${area}, ${n} phút`); await page.screenshot({ path: `${OUT}/auto_temple.png` }); logs.push(...x.logs); await x.browser.close();
  },
  /** Vạn Ma Tháp: tự lên tầng, tự chọn chúc phúc. */
  async thap() {
    const x = await start({ save: { ...typical(3, 'kiem', 0), cleared: ['temple:2'] } }), { page } = x; await page.evaluate(() => __game.enterTower(__game.input.loadProgress())); await state(page, 'playing'); await page.evaluate(() => __game.setAuto(true));
    await RUN(page, 5); const t = await page.evaluate(() => ({ floor: __game.tower?.floor.n, best: __game.player.tower, boons: __game.boons.length, s: __game.state })); r.check(t.best >= 3, 'tự leo tháp và chọn chúc phúc', JSON.stringify(t)); logs.push(...x.logs); await x.browser.close();
  },
  /** Điện thoại: nút Tự động bấm được, không đè nút khác. */
  async may() {
    const x = await start({ width: 844, height: 390, touch: true, dpr: 2, save: typical(2, 'phap', 13) }), { page } = x; await cave(page, 'truc', 1); await page.waitForTimeout(1500); await page.evaluate(() => __game.play?.());
    const box = await page.locator('.auto .slot').boundingBox(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); const on = await wait(page, () => __game.auto.on, null, 3000); await page.waitForTimeout(5000); await page.screenshot({ path: `${OUT}/auto_mobile.png` });
    r.check(on, 'điện thoại: chạm nút Tự động', JSON.stringify(box)); logs.push(...x.logs); await x.browser.close();
  },
};
await Promise.all(Object.entries(parts).filter(([k]) => !part || part === k).map(([k, f]) => f().catch((e) => r.check(false, k, String(e).slice(0, 300)))));
r.end(logs);
process.exit();
