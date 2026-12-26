/** Các bảng của phần cấp độ, nhiệm vụ, luyện chiêu, phó bản: bấm thật, không tràn khung, chụp trên máy tính và điện thoại. */
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';
const r = report('bảng'), logs = [], hero = { ...IMMORTAL, stones: 900, realm: 2, tu: 90, upgrades: { congLuc: 2, noiLuc: 2, hoiKhi: 1, thePhach: 1 }, roots: { els: ['hoa'], odd: null }, talents: [], pills: 0, seed: 11, name: 'Lục Vô Trần', skills: ['combo', 'wave', 'dash', 'swords'] };
const wait = (page, f, arg, timeout = 9000) => page.waitForFunction(f, arg, { timeout, polling: 60 }).then(() => true, () => false);
/** Phần tử tràn ngang khỏi khung chứa hoặc nút bị che mất chữ. */
const spill = (page, sel) => page.evaluate((sel) => { const box = document.querySelector(sel); if (!box) return ['không thấy ' + sel]; const w = innerWidth, out = []; for (const e of box.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue; if (b.right > w + 1 || b.left < -1) out.push(`${e.className || e.tagName} ra ngoài màn hình`); if (e.matches('button, .cavecard b, .row b, .rise li') && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`tràn chữ: ${(e.textContent ?? '').slice(0, 24)}`); } 
  // Ruột bảng: dãy tab phải thấy được, hai cột không đè lên nhau
  const nav = box.querySelector('.tabs'); if (nav && nav.getBoundingClientRect().height < 34) out.push('dãy tab bị bẹp'); const cols = ['.realm', '.rows', '.caves', '.caveside'].map((q) => box.querySelector(q)).filter(Boolean);
  for (let i = 0; i + 1 < cols.length; i++) { const edge = cols[i + 1].getBoundingClientRect(); for (const e of cols[i].querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && edge.left > cols[i].getBoundingClientRect().left + 20 && b.right > edge.left + 1) out.push(`${e.className || e.tagName} lấn cột bên`); } }
  return [...new Set(out)].slice(0, 6); }, sel);
await Promise.all([['pc', { width: 1280, height: 720 }], ['hep', { width: 960, height: 540 }], ['dt', { width: 844, height: 390, touch: true }], ['nho', { width: 667, height: 375, touch: true }]].map(async ([dev, size]) => {
  const x = await open({ ...size, save: { ...hero, path: null } }), { page } = x; page.setDefaultTimeout(5000); try {
  const shot = (n) => page.screenshot({ path: `${OUT}/bang_${dev}_${n}.png` });
  await state(page, 'title'); await page.click('.menu >> text=Bí Cảnh'); await page.waitForTimeout(350); await shot('phoban');
  r.check((await page.locator('.cavecard').count()) === 20 && !(await spill(page, '.duel.cave')).length, `${dev}: thẻ 20 bí cảnh`, (await spill(page, '.duel.cave')).join('; '));
  const go = await page.evaluate(() => { const b = [...document.querySelectorAll('.cave button')].find((q) => /một mình/.test(q.textContent)).getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.top >= 0; });
  r.check(go, `${dev}: nút vào bí cảnh nằm trong màn hình`);
  await page.locator('.cavecard', { hasText: 'Hàn Băng' }).click(); await page.waitForTimeout(150); r.check(/Hàn khí/.test(await page.textContent('.cavefact')), `${dev}: chọn nơi nào hiện luật nơi đó`); await shot('phoban2');
  await page.reload(); await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing'); await page.waitForTimeout(700);
  await page.evaluate(() => { const g = __game; g.openCultivate?.(); if (g.state !== 'cultivate') { g.state = 'cultivate'; g.ui.openCultivate(g.player); } }); await page.waitForTimeout(300); await shot('tu');
  r.check(!(await spill(page, '.cult')).length, `${dev}: bảng tu luyện`, (await spill(page, '.cult')).join('; '));
  // Chưa có đường tu thì được chọn, chiêu đầu tới tay ngay
  await page.locator('.dao-pick button', { hasText: 'Pháp Tu' }).first().click(); await page.waitForTimeout(200);
  r.check(await page.evaluate(() => __game.player.build.path === 'phap' && __game.player.skills.has('firelotus') && __game.player.carried.includes('firelotus')), `${dev}: chọn đường tu được tặng chiêu đầu`);
  const row = page.locator('.row.skill', { hasText: 'Hỏa Liên Phần Thiên' }); await row.scrollIntoViewIfNeeded(); await shot('chieu');
  const had = await page.evaluate(() => __game.player.insight); await row.locator('.train').click(); await page.waitForTimeout(150);
  const got = await page.evaluate(() => ({ rank: __game.player.rank('firelotus'), left: __game.player.insight })); r.check(got.rank === 2 && got.left === had - 1, `${dev}: luyện chiêu tốn điểm ngộ tính`, JSON.stringify({ had, ...got }));
  r.check(!(await page.locator('.row.skill', { hasText: 'Vô Ảnh Liên Trảm' }).count()), `${dev}: không thấy bí kỹ của đường khác`);
  await page.locator('.tabs button', { hasText: 'Nhiệm vụ' }).click(); await page.waitForTimeout(200); await shot('nv');
  r.check(!(await spill(page, '.cult')).length, `${dev}: bảng nhiệm vụ`, (await spill(page, '.cult')).join('; '));
  const before = await page.evaluate(() => { const p = __game.player; for (let i = 0; i < 3; i++) p.do({ t: 'kill', k: 'bandit' }); __game.ui.renderCultivate(p); return { tu: p.hold.tu, st: p.stones, due: p.due }; });
  await page.locator('.quest.ready button').first().click(); await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({ tu: __game.player.hold.tu, st: __game.player.stones, step: __game.player.hold.quest.step })); r.check(before.due > 0 && after.tu > before.tu && after.st > before.st && after.step === 1, `${dev}: nhận thưởng nhiệm vụ`, JSON.stringify({ before, after }));
  await shot('nv2'); await page.evaluate(() => __game.closeCultivate()); await page.waitForTimeout(700);
  await page.evaluate(() => { const g = __game, p = g.player; for (let i = 0; i < 30 && p.level < 30; i++) p.do({ t: 'sit', s: 120 }); p.hold.tu = 200; p.adopt(p.hero(), false); p.skills.add('talisman'); p.skills.add('icelance'); p.carried = ['firelotus', 'icelance', 'talisman', 'fly']; }); await page.waitForTimeout(3200); await shot('hud');
  const over = await page.evaluate(() => { const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 4 && b.height > 4 && s.visibility !== 'hidden' && +s.opacity > 0.05 ? b : null; }; const items = [...document.querySelectorAll('.hud .slot, .hud .elem, .elems > *, .pad button')].map((e) => [e, vis(e)]).filter((q) => q[1]); const out = []; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const [a, p] = items[i], [b, q] = items[j]; if (a.contains(b) || b.contains(a)) continue; const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 6 && h > 6) out.push(`${a.className} x ${b.className}`); } return [...new Set(out)].slice(0, 6); });
  r.check(!over.length, `${dev}: nút trên màn chính không đè nhau`, over.join('; '));
  } catch (e) { r.check(false, `${dev}: đứt giữa chừng`, String(e).split('\n')[0] + (e.stack.match(/bang\.mjs:\d+/)?.[0] ?? '')); await page.screenshot({ path: `${OUT}/bang_${dev}_loi.png` }); }
  logs.push(...x.logs); await x.browser.close();
}));
r.end(logs); process.exit();
