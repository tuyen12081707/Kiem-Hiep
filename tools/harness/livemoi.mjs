/** Bản đã deploy: bản đồ phím M, treo máy phím Z, cung thủ mới. Chỉ dùng giao diện, không để lại sổ thử. HARNESS_URL=<url> node tools/harness/livemoi.mjs */
import { IMMORTAL, open, OUT, report } from './browser.mjs';
const r = report('bản thật'), logs = [], base = { ...IMMORTAL, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Thử Bản Mới', loops: 1, trips: { mtrai: 1, msong: 1 } };
const hud = (page) => page.waitForFunction(() => { const v = document.querySelector('.vitals'); return v && v.getClientRects().length > 0; }, null, { timeout: 60000 }).then(() => true, () => false);
await Promise.all([['cung', 20], ['kiem', 0], ['thuong', 14]].map(async ([n, hero]) => {
  const x = await open({ width: 1280, height: 720, save: { ...base, avatar: { ...(base.avatar ?? {}), hero } } }), { page } = x; page.setDefaultTimeout(60000);
  await page.click('.menu >> text=Tiếp Tục'); r.check(await hud(page), `${n}: vào được màn`); const kit = await page.evaluate(() => ['combo', 'wave', 'dash', 'swords'].map((id) => { const e = document.querySelector(`.slotw .s-${id}`); return [/ a-(\w+)/.exec(e.className)?.[1], e.title]; })); r.check(kit.every(([a, t]) => a === n && t), `${n}: nút chiêu đúng bộ binh khí`, kit.map((k) => k[1]).join(', ')); await page.waitForTimeout(2500);
  await page.keyboard.press('KeyM'); r.check(await page.waitForSelector('.mapland .mark', { timeout: 5000 }).then(() => true, () => false), `${n}: phím M mở bản đồ`); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/moi_${n}_map.png` });
  await page.keyboard.press('KeyM'); await page.waitForTimeout(300); await page.keyboard.press('KeyZ'); r.check(await page.waitForSelector('.auto .active', { timeout: 4000, state: 'attached' }).then(() => true, () => false), `${n}: phím Z bật treo máy`);
  const purse = () => page.locator('.purse').first().innerText(), a = await purse(); let shot = 0, b = a; for (let i = 0; i < 45 && b === a; i++) { await page.waitForTimeout(700); b = await purse(); if (await page.locator('.streak:visible').count() && shot++ < 2) await page.screenshot({ path: `${OUT}/moi_${n}_danh${shot}.png` }); }
  r.check(b !== a, `${n}: treo máy tự hạ địch, nhặt đá`, `${a.trim()} → ${b.trim()}`); await page.screenshot({ path: `${OUT}/moi_${n}_cuoi.png` }); logs.push(...x.logs); await x.browser.close();
}));
r.end(logs);
process.exit();
