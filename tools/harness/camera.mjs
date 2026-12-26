/** Camera cao: lăn chuột, chụm hai ngón, nhớ cho lần sau, không chui xuống đất. Và chơi lại bí cảnh phải đúng bản đồ của bí cảnh đó. */
import { IMMORTAL, open, report, SAVE, state } from './browser.mjs';

const r = report('Camera'), logs = [];
const reach = (page) => page.evaluate(() => +__game.cam.reach.toFixed(2)), kept = (page) => page.evaluate(() => __game.settings.reach);
const start = async (o) => { const x = await open(o); await state(x.page, 'title'); await x.page.click('text=Tiếp Tục'); await state(x.page, 'playing'); await x.page.waitForTimeout(500); return x; };

async function wheel() {
  const { browser, page, logs: l } = await start({ save: SAVE });
  await page.mouse.click(700, 400); await page.waitForTimeout(300);
  const spin = async (dy, n) => { for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(20); } await page.waitForTimeout(700); };
  const a = await reach(page); await spin(120, 4); const b = await reach(page); await spin(120, 20); const far = await reach(page); await spin(-120, 40); const near = await reach(page);
  r.check(b > a && far === 1.7 && near === 0.5, 'lăn chuột kéo xa, gần, có chặn hai đầu', `${a} → ${b} → ${far} → ${near}`);
  await spin(120, 3); const k = await kept(page);
  await page.reload(); await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing');
  r.check(Math.abs(await kept(page) - k) < 0.001 && Math.abs(await reach(page) - k) < 0.01, 'nhớ khoảng cách cho lần sau', String(k));
  // Đi dọc cả ba màn, camera luôn trên mặt đất và thấy được nhân vật
  const bad = [];
  for (const id of ['bamboo', 'temple', 'huashan']) for (const far of [0.5, 1, 1.7]) bad.push(...await page.evaluate(async ([id, far]) => {
    const g = __game, out = []; if (g.world.area.id !== id) await g.enterArea(id); g.cam.reach = far; g.player.limitDamage = () => 0;
    for (const e of g.world.area.encounters) for (const yaw of [0, 1.57, 3.14, -1.57]) {
      g.player.place(e.x, e.z, yaw); g.cam.snap(g.player.pos.x, g.player.pos.y, g.player.pos.z, yaw); await new Promise((d) => setTimeout(d, 60));
      const c = g.engine.camera.position, h = g.collision.heightAt(c.x, c.z);
      if (c.y < h + 0.15) out.push(`${id} ${e.id} ${far} ${yaw}: ${(c.y - h).toFixed(2)}`);
    }
    return out;
  }, [id, far]));
  r.check(bad.length === 0, 'camera không chui xuống đất ở bãi đánh nào', bad.slice(0, 5).join('; '));
  logs.push(...l); await browser.close();
}
async function pinch() {
  const { browser, page, logs: l } = await start({ width: 844, height: 390, dpr: 2, touch: true, save: SAVE });
  const c = await page.context().newCDPSession(page), send = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ id, x, y })) });
  const move = async (from, to) => { await send('touchStart', [[515 - from, 200], [515 + from, 200]]); for (let i = 1; i <= 10; i++) { const d = from + (to - from) * i / 10; await send('touchMove', [[515 - d, 200], [515 + d, 200]]); await page.waitForTimeout(16); } await send('touchEnd', []); await page.waitForTimeout(200); };
  const a = await reach(page); await move(90, 25); const b = await reach(page); await move(25, 110); const d = await reach(page);
  r.check(b > a && d < b, 'chụm hai ngón thì xa ra, xòe thì gần lại', `${a} → ${b} → ${d}`);
  logs.push(...l); await browser.close();
}
/** Nơi có mặt bằng riêng (`site`) đều mang mã khu `wild`, từng bị nạp nhầm về khu gốc khi chơi lại. */
async function again(card) {
  const { browser, page, logs: l } = await open({ save: { ...IMMORTAL, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Lục Vô Trần' } });
  await state(page, 'title'); await page.click('.menu >> text=Bí Cảnh'); await page.click(`.cavecard >> text=${card}`); await page.click('.cave >> text=Đi một mình'); await state(page, 'playing');
  const sign = () => page.evaluate(() => { const a = __game.world.area; return JSON.stringify([a.id, a.encounters.map((e) => [e.id, Math.round(e.x), Math.round(e.z)]), Math.round(__game.player.pos.x), Math.round(__game.player.pos.z), a.fogDensity ?? a.light?.fogDensity]); });
  const first = await sign();
  await page.evaluate(() => { const g = __game; g.player.rebirth = false; g.player.invuln = 0; g.player.shield = 0; g.combat.hurt(g.player, 1e7, g.enemies[0] ?? g.player); });
  await page.waitForFunction(() => __game.state === 'spoils', null, { timeout: 15000 }); await page.waitForTimeout(500);
  await page.click('.screen:not(.hidden) >> text=/Đi lượt nữa|Đánh lại|Đi lại|Thử lại/'); await state(page, 'playing');
  const second = await sign();
  r.check(first === second, `${card}: chơi lại vẫn đúng bản đồ`, first === second ? '' : `${first.slice(0, 160)} khác ${second.slice(0, 160)}`);
  logs.push(...l); await browser.close();
}
await Promise.all([wheel(), pinch(), again('Hàn Băng Động'), again('Phần Thiên Cốc')]);
r.end(logs);
