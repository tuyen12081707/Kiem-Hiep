/** Động phủ: trồng, tưới, thu, linh mạch, bằng hữu ghé thăm, hái trộm có giới hạn, linh thú canh vườn. Cần npm run pk cho phần gặp nhau. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const { check, end } = report('Động phủ'), logs = [], BASE = process.env.HARNESS_URL;
const save = (name, o = {}) => ({ ...IMMORTAL, stones: 900, realm: 3, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name, ...o });
const wait = (page, f, arg, timeout = 12000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false);
const synced = (page) => page.evaluate(async () => { const l = __game.ledger; for (let i = 0; i < 40; i++) { await l.flush(); if (!l.pending && l.state === 'live') return true; await new Promise((r) => setTimeout(r, 150)); } return false; });
const book = async (x) => { const { page } = x; page.setDefaultTimeout(12000); await state(page, 'title'); await page.click('.menu >> text=Sổ Tu Sĩ'); await page.click('text=Lập sổ từ nhân vật này'); await page.waitForSelector('text=Đã lập sổ trên máy chủ'); await page.click('.account >> text=Quay lại'); return page.evaluate(() => __game.ledger.id); };
const home = async (page, who = '') => { await page.click('.menu >> text=Động Phủ'); if (who) { await page.fill('#home-who', who); await page.click('.home .field >> text=Ghé thăm'); } else await page.click('text=Về động phủ của mình'); await state(page, 'playing'); };
/** Đứng cạnh một chỗ rồi bấm F, trả về lời nhắc lúc đó. */
const at = async (page, x, z, press = true) => { await page.evaluate(([x, z]) => __game.player.place(x, z, 0), [x, z]); await page.waitForTimeout(180); const t = await page.evaluate(() => document.querySelector('.prompt:not(.hidden)')?.textContent?.trim() ?? ''); if (press) { await page.keyboard.press('KeyF'); await page.waitForTimeout(160); } return t; };
const BED = [[-6.2, -6.2], [-9.4, -6.2], [-6.2, -3], [-9.4, -3]];

const [a, b] = await Promise.all([open({ online: true, save: save('Lục Vô Trần') }), open({ online: true, save: save('Tố Nguyệt', { avatar: { sex: 'f', outfit: 3 } }) })]);
const [ida, idb] = await Promise.all([book(a), book(b)]);
await a.page.screenshot({ path: `${OUT}/nha_menu.png` });
await home(a.page);
check(await a.page.evaluate(() => __game.world.area.id === 'home' && __game.estate.host === null), 'vào được động phủ của mình');
const seed = await at(a.page, ...BED[0]);
check(/Gieo hạt/.test(seed) && await wait(a.page, () => __game.state === 'cultivate' && document.querySelector('.field .plot') !== null), 'đứng cạnh luống trống bấm F thì mở bảng gieo', seed);
await a.page.locator('.plot .seed').first().click(); await a.page.waitForTimeout(150); await a.page.keyboard.press('KeyC'); await state(a.page, 'playing');
await a.page.evaluate(() => { const p = __game.player; for (const [i, c] of [[1, 'sam'], [2, 'lien'], [3, 'thao']]) p.do({ t: 'sow', i, c }); for (let i = 0; i < 2; i++) { p.do({ t: 'room', id: 'spring' }); p.do({ t: 'room', id: 'vein' }); } });
const grow = await a.page.evaluate(() => __game.player.hold.plots.map((p) => p?.crop).join());
const wet = await at(a.page, ...BED[0]); check(/Tưới/.test(wet) && await a.page.evaluate(() => __game.player.hold.plots[0].wet === 1), 'tưới cây bằng phím F', wet);
await a.page.waitForTimeout(1200); await at(a.page, -3.4, -8, false); await a.page.evaluate(() => { __game.cam.yaw = -0.7; }); await a.page.waitForTimeout(500); await a.page.screenshot({ path: `${OUT}/nha_non.png` });
check(await synced(a.page), 'việc nhà gửi được lên sổ', grow);
await fetch(`${BASE}so/__chin`, { method: 'POST', body: ida }); await synced(a.page);
await a.page.waitForTimeout(1300); await a.page.evaluate(() => { __game.player.place(0, -11, 0); __game.cam.yaw = 0; }); await a.page.waitForTimeout(700); await a.page.screenshot({ path: `${OUT}/nha_toan.png` });
await a.page.evaluate(() => { __game.player.place(-4, -8.6, 0); __game.cam.yaw = -0.6; }); await a.page.waitForTimeout(700); await a.page.screenshot({ path: `${OUT}/nha_chin.png` });

// Bằng hữu ghé thăm
await home(b.page, ida);
check(await b.page.evaluate((id) => __game.estate.host?.id === id && __game.estate.host.name === 'Lục Vô Trần', ida), 'ghé nhà người khác bằng mã');
check(await wait(a.page, () => __game.town.people === 2) && await wait(b.page, () => __game.town.people === 2), 'chủ và khách thấy nhau trong vườn');
const t1 = await at(b.page, ...BED[0]);
check(/Hái trộm/.test(t1) && await wait(b.page, () => __game.player.hold.mats.thao === 1), 'hái trộm được một cây', t1);
await b.page.waitForTimeout(500); await b.page.screenshot({ path: `${OUT}/nha_khach.png` });
await synced(a.page);
check(await a.page.evaluate(() => __game.player.hold.plots[0].lost === 1), 'vườn chủ mất đúng một cây');
const no = await at(b.page, ...BED[0]); await b.page.waitForTimeout(300); const lots = [no, await at(b.page, ...BED[0], false)];
await at(b.page, ...BED[1]); await b.page.waitForTimeout(400); await at(b.page, ...BED[3]); await b.page.waitForTimeout(400); await at(b.page, ...BED[3]); await b.page.waitForTimeout(400);
const got = await b.page.evaluate(() => [Object.values(__game.player.hold.mats).reduce((x, y) => x + y, 0), __game.player.hold.thefts.n]);
check(got[0] <= 3 && got[1] <= 3, 'một ngày hái trộm nhiều nhất ba lần', `${got} / ${lots.join(' | ')}`);
// Thu hoạch, linh mạch
await synced(a.page); const vein = await at(a.page, 8.6, -5.4), s0 = await a.page.evaluate(() => __game.player.stones);
check(/Thu \d+ Linh Thạch/.test(vein) && s0 > 0, 'linh mạch cho đá', vein);
const reap = await at(a.page, ...BED[0]); check(/Thu \d/.test(reap) && await a.page.evaluate(() => __game.player.hold.mats.thao >= 3 && !__game.player.hold.plots[0]), 'thu hoạch, chủ vẫn giữ phần lớn', reap);
// Chủ nuôi linh thú thì khách thấy nó trông vườn
await a.page.evaluate(() => { const p = __game.player; p.do({ t: 'pet', id: 'ho' }); if (p.hold.pet !== 'ho') p.do({ t: 'pet', id: 'ho' }); }); check(await synced(a.page) && await a.page.evaluate(() => __game.player.hold.pets.ho > 0), 'thu phục linh hồ');
await b.page.evaluate(() => __game.toTitle()); await state(b.page, 'title'); await b.page.click('.menu >> text=Động Phủ');
check(await b.page.locator('.friends li').count() === 1, 'ghé một lần là có trong sổ bằng hữu'); await b.page.screenshot({ path: `${OUT}/nha_ban.png` });
await b.page.click('.friends >> text=Ghé thăm'); await state(b.page, 'playing'); await b.page.waitForTimeout(800); await b.page.evaluate(() => { __game.player.place(-3.4, -4.6, 0); __game.cam.yaw = 0; }); await b.page.waitForTimeout(2200); await b.page.screenshot({ path: `${OUT}/nha_thu.png` });
check(await b.page.evaluate(() => __game.estate.host.pet === 'ho'), 'khách thấy linh thú canh vườn');
await b.page.evaluate(() => { document.exitPointerLock?.(); return __game.toTitle(); }); await state(b.page, 'title'); check(await synced(b.page).catch(() => false), 'về nhà, sổ vẫn khớp', idb.slice(0, 3));
// 409 là máy chủ từ chối hái trộm quá lượt, đúng luật
logs.push(...[...a.logs, ...b.logs].filter((l) => !/status of 409/.test(String(l)))); await a.browser.close(); await b.browser.close();
end(logs);
process.exit();
