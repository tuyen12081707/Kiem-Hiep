/** Đường tu, linh căn, thiên phú, độ kiếp: tạo nhân vật bằng chuột và phím thật rồi thử từng năng lực trong game. */
import { open, OUT, report, SAVE, state } from './browser.mjs';

const r = report('đạo tu'), saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')));
const tao = async () => {
  const { browser, page, logs } = await open();
  await state(page, 'title'); await page.click('text=Bắt Đầu Hành Tẩu'); await state(page, 'avatar');
  if (await page.locator('.cast').count()) await page.click('text=Chọn đường tu');
  await page.click('.path >> text=Pháp Tu');
  // Gõ tên có các phím tắt của game (K mở mật lệnh, C mở tu luyện, Esc)
  await page.fill('.name input', ''); await page.locator('.name input').pressSequentially('Kha Cẩm Thiên');
  r.check(await page.evaluate(() => __game.state === 'avatar' && document.querySelector('.name input').value === 'Kha Cẩm Thiên'), 'gõ tên không kích hoạt phím tắt');
  const roots = await page.textContent('.fate .roots .line'); for (let i = 0; i < 6; i++) await page.click('.fate .dice');
  r.check(roots.length > 5, 'thử lại linh căn', `${roots} → ${await page.textContent('.fate .roots .line')}`);
  // Mẫu nhân vật làm sẵn ẩn phần nặn mặt
  if (await page.locator('text=Sửa dung mạo').count()) { await page.click('text=Sửa dung mạo'); await page.click('text=Quay lại'); }
  r.check(await page.evaluate(() => document.querySelector('.fate h2')?.textContent === 'Pháp Tu' && document.querySelector('.name input').value === 'Kha Cẩm Thiên'), 'sửa dung mạo rồi quay lại giữ nguyên lựa chọn');
  await page.click('text=Nhập giang hồ'); await state(page, 'playing');
  const s = await saved(page), live = await page.evaluate(() => ({ skill: __game.player.mods.skill, reg: __game.player.rig.style.regalia, ready: __game.player.rig.style.model.startsWith('ready'), has: __game.player.skills?.has?.('talisman') ?? null }));
  r.check(s.path === 'phap' && s.name === 'Kha Cẩm Thiên' && s.roots.els.length && s.skills.includes('talisman') && live.skill > 0.2 && (live.reg === 3 || live.ready), 'vào game đúng đường tu, có phép tặng', JSON.stringify({ roots: s.roots, live }));
  await page.reload(); await state(page, 'title');
  r.check((await page.textContent('.menu')).includes('Kha Cẩm Thiên'), 'màn hình chính hiện tên');
  await page.click('text=Đổi Dung Mạo'); await state(page, 'avatar');
  r.check(await page.evaluate(() => !document.querySelector('.path') && !!document.querySelector('.dungmao')), 'đổi dung mạo không cho đổi đường tu');
  await page.click('text=Lưu dung mạo'); await state(page, 'title');
  r.check((await saved(page)).path === 'phap', 'đường tu còn nguyên');
  await browser.close(); return logs;
};
const kiep = async (dodge) => {
  const { browser, page, logs } = await open({ save: { ...SAVE, path: 'kiem', roots: { els: ['kim'], odd: null }, seed: 9, name: 'A', talents: [], pills: 0, realm: 3, stones: 2000, upgrades: { congLuc: 4, noiLuc: 4, hoiKhi: 4, thePhach: 4 } } });
  await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing');
  await page.evaluate(() => { __game.enemies.forEach((e) => { e.alive = false; }); __game.enemies.length = 0; });
  await page.waitForTimeout(500); await page.keyboard.press('c'); await state(page, 'cultivate', 8000);
  const name = await page.textContent('.card b'); await page.click('.card');
  r.check((await saved(page)).talents.length === 1, 'chọn thẻ thiên phú và lưu ngay', name);
  await page.click('text=Luyện (60)'); r.check((await saved(page)).pills === 1, 'luyện Độ Kiếp Đan');
  const before = await page.evaluate(() => ({ stones: __game.player.stones, realm: __game.player.realm }));
  await page.click('.goal .btn'); await state(page, 'playing');
  await page.evaluate((ok) => { if (ok) { __game.player.invuln = 99; } else Math.random = () => 0.999; __game.player.shield = 0; }, dodge);
  if (dodge) await page.evaluate(() => { const p = __game.player; window.__k = setInterval(() => { p.invuln = 5; }, 50); });
  await page.waitForFunction(() => __game.skills.arts.inTrial, null, { timeout: 5000 });
  await page.keyboard.press('c'); await page.waitForTimeout(300);
  r.check(await page.evaluate(() => __game.state === 'playing' && __game.player.realm === 3), 'đang độ kiếp thì chưa lên cảnh giới, không mở được tu luyện');
  await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/kiep_${dodge ? 'thanh' : 'bai'}.png` });
  await page.waitForFunction(() => !__game.skills.arts.inTrial, null, { timeout: 40000 }); await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ stones: __game.player.stones, realm: __game.player.realm, hp: __game.player.hp / __game.player.maxHp, owed: __game.player.talentsOwed }));
  if (dodge) r.check(after.realm === 4 && after.stones < before.stones && after.owed === 3, 'tránh hết thì lên cảnh giới, được ngộ đạo thêm', JSON.stringify(after));
  else r.check(after.realm === 3 && after.stones < before.stones && after.hp > 0 && after.hp < 0.35, 'thất bại thì trọng thương, mất linh thạch, không tụt cảnh giới', JSON.stringify({ before, after }));
  await browser.close(); return logs;
};
const nang = async () => {
  const { browser, page, logs } = await open({ save: { ...SAVE, path: 'linh', roots: { els: ['thuy'], odd: 'bang' }, seed: 9, name: 'B', talents: ['phanChan'], pills: 0, cleared: [] } });
  await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing');
  const o = await page.evaluate(async () => {
    const g = __game, p = g.player, wait = (ms) => new Promise((k) => setTimeout(k, ms)), out = {}; p.place(0, -34, 0); for (let i = 0; i < 60 && !g.enemies.some((x) => x.alive); i++) await wait(100); const e = g.enemies.find((x) => x.alive);
    e.hp = e.maxHp = 1e5; e.pos.x = p.pos.x; e.pos.z = p.pos.z + 5; e.alerted = true; const h0 = e.hp;
    for (let i = 0; i < 60 && e.hp === h0; i++) { p.hp = p.maxHp; await wait(100); } out.spirit = h0 - e.hp;
    g.skills.arts.onMeleeHit(e); out.slow = g.skills.arts.slowOf(e);
    p.build.path = 'the'; p.build.talents.push('huyetAm'); p.recompute(); out.the = { reflect: p.mods.reflect, steady: p.mods.steady, leech: p.mods.leech, hp: p.maxHp };
    out.reduce = p.shield = 0; out.cut = p.limitDamage(100);
    return out;
  });
  r.check(o.spirit > 0, 'linh kiếm tự đánh địch', `${o.spirit}`);
  r.check(o.slow < 1, 'Băng linh căn làm chậm', `${o.slow}`);
  r.check(o.cut < 100 && o.the.reflect > 0.35 && o.the.steady > 0 && o.the.leech > 0, 'Thể Tu giảm sát thương, dội ngược', JSON.stringify(o));
  await browser.close(); return logs;
};
const logs = await Promise.all([tao(), kiep(true), kiep(false), nang()]);
r.end(logs.flat());
