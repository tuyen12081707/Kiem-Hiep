/** Màn Dung Mạo: chỉnh bằng chuột thật, lưu, tải lại trang, Tiếp Tục phải ra đúng nhân vật. Kèm bản lưu cũ và bản lưu hỏng. */
import { open, OUT, report, SAVE, state } from './browser.mjs';

const r = report('dung mạo');
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save'))?.avatar);
/** Mẫu làm sẵn không có thanh trượt: chỉ chọn nam nữ, lưu, tải lại, Tiếp Tục. */
const readyMade = async () => {
  const { browser, page, logs } = await open({ width: 1440, height: 810 });
  await state(page, 'title'); await page.click('text=Bắt Đầu Hành Tẩu'); await state(page, 'avatar'); await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/avatar_nam.png` });
  r.check(await page.locator('text=Sửa dung mạo').count() === 0, 'ẩn phần nặn mặt không còn tác dụng');
  // Mỗi người chọn một nhân vật: mọi người phải khác nhau thật, mẫu tải lẻ phải về kịp
  const rig = () => page.evaluate(() => { const s = __game.player.rig.style; return JSON.stringify([s.model, s.dye, s.tint, s.trinkets, s.weapon, s.palette]); }), ids = await page.evaluate(() => [...document.querySelectorAll('.face')].map((b) => b.dataset.hero)), seen = new Set(), names = new Set();
  for (const id of ids) { await page.click(`[data-hero=${id}]`); await page.waitForFunction(async (id) => { const { HERO_LOOKS } = await import('/src/entities/rigStyles.ts'), s = __game.player.rig.style, l = HERO_LOOKS[id]; return s.model === l.model && s.palette.trim === l.accent; }, id, { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(60); seen.add(await rig()); names.add(await page.textContent('.bio b')); }
  r.check(ids.length >= 30 && seen.size === ids.length && names.size === ids.length, `${ids.length} nhân vật có hình và tên khác nhau`, `${seen.size} hình`);
  r.check(await page.evaluate(() => [...document.querySelectorAll('.face img')].every((i) => i.complete && i.naturalWidth > 100)), 'đủ ảnh chân dung');
  await page.click('[data-hero=chien]'); r.check(await page.locator('.chips >> text=Hồng Mai').count() === 0 && await page.locator('.keep').count() === 1, 'nhân vật có y phục riêng thì không hiện phần nhuộm');
  await page.click('[data-hero=tuyet]'); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/avatar_nu.png` });
  await page.click('.chips >> text=Hồng Mai'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/avatar_yphuc.png` });
  await page.click('text=Chọn đường tu'); await page.waitForTimeout(400);
  const looks = []; for (const n of ['Kiếm Tu', 'Thể Tu', 'Pháp Tu', 'Linh Tu']) { await page.click(`.path >> text=${n}`); await page.waitForTimeout(350); looks.push(await page.evaluate(() => __game.player.rig.style.attire)); await page.screenshot({ path: `${OUT}/avatar_duong${looks.length}.png` }); }
  r.check(new Set(looks).size === 4, 'bốn đường tu mặc bốn bộ khác nhau', looks.join(' '));
  await page.click('.paths .who'); await page.waitForTimeout(300); r.check(await page.evaluate(() => document.querySelector('.face[aria-pressed=true]').dataset.hero === 'tuyet'), 'quay lại đổi nhân vật vẫn giữ lựa chọn');
  await page.click('.chips >> text=Vân Kiếm'); await page.click('text=Chọn đường tu'); await page.waitForTimeout(300);
  await page.click('text=Nhập giang hồ'); await state(page, 'playing');
  await page.reload(); await state(page, 'title'); await page.click('text=Tiếp Tục'); await state(page, 'playing'); await page.waitForTimeout(800);
  const st = await page.evaluate(() => [__game.player.rig.style.attire, __game.player.rig.style.dye?.trim]), av = await saved(page);
  r.check(av?.outfit === 3 && av?.regalia === 1 && st[0] === 1 && st[1] > 0, 'y phục tự chọn được lưu và mặc lại', JSON.stringify([av?.outfit, av?.regalia, st]));
  const m = await page.evaluate(() => [__game.player.rig.style.model, __game.player.rig.style.trinkets?.join()]), a = await saved(page);
  r.check(a?.sex === 'f' && a.hero === ids.indexOf('tuyet') && m[0] === 'ready_f' && m[1] === 'bloom,wings', 'tải lại vẫn đúng nhân vật', m.join(' '));
  await page.screenshot({ path: `${OUT}/avatar_tieptuc.png` }); await browser.close(); return logs;
};
const READY = await (async () => { const { browser, page } = await open(); const v = await page.evaluate(async () => (await import('/src/entities/rigStyles.ts')).READY_MADE); await browser.close(); return v; })();
const main = async () => {
  const { browser, page, logs } = await open({ width: 1440, height: 810 });
  await state(page, 'title');
  await page.click('text=Bắt Đầu Hành Tẩu');
  await state(page, 'avatar');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/avatar_chon.png` });
  await page.click('text=Sửa dung mạo'); await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/avatar_nam.png` });
  await page.click('.chips >> text=Nữ');
  const slide = (key, v) => page.locator(`[data-key=${key}]`).evaluate((i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, String(v));
  await slide('eyeSize', 0.6); await slide('jaw', -0.5);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/avatar_nu.png` });
  await page.click('text=Trang điểm');
  await page.locator('.swatch').nth(3).click();
  await page.click('text=Tóc và y phục');
  await page.click('text=Lam Nguyệt'); await page.click('text=Đuôi ngựa'); await page.click('text=Không >> nth=0');
  await page.mouse.move(1000, 400); await page.mouse.down(); await page.mouse.move(1090, 400, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/avatar_yphuc.png` });
  await page.click('text=Nhập giang hồ');
  await state(page, 'playing');
  const a = await saved(page);
  r.check(a?.sex === 'f' && a.hair === 'ponytail' && a.hat === false && Math.abs(a.face.eyeSize - 0.6) < 0.02 && Math.abs(a.face.jaw + 0.5) < 0.02 && a.skin === 3, 'lưu đủ lựa chọn', JSON.stringify({ sex: a?.sex, hair: a?.hair, outfit: a?.outfit, skin: a?.skin }));
  await page.reload();
  await state(page, 'title');
  await page.click('text=Tiếp Tục');
  await state(page, 'playing');
  await page.waitForTimeout(800);
  const shown = await page.evaluate(async () => { const { avatarStyle } = await import('/src/entities/rigStyles.ts'), s = __game.player.rig.style, w = avatarStyle(JSON.parse(localStorage.getItem('than-kiem-luc.save')).avatar); return JSON.stringify(s) === JSON.stringify(w) && s.model === 'hero_f'; });
  r.check(JSON.stringify(await saved(page)) === JSON.stringify(a) && shown, 'Tiếp Tục hiện đúng nhân vật đã tạo');
  await page.screenshot({ path: `${OUT}/avatar_tieptuc.png` });
  await browser.close();
  return logs;
};
const old = async (label, save) => {
  const { browser, page, logs } = await open({ save, width: 960, height: 540 });
  await state(page, 'title');
  await page.click('text=Tiếp Tục');
  await state(page, 'playing');
  const s = await page.evaluate(() => ({ stones: __game.player.stones, model: __game.player.rig.style.model }));
  r.check(s.stones === 50 && /^(hero|ready)/.test(s.model), label, JSON.stringify(s));
  if (label.includes('cũ')) {
    // Sửa dung mạo của bản lưu có sẵn không được đụng vào tiến trình
    await page.reload(); await state(page, 'title');
    // Tắt hay ẩn tab giữa màn Dung Mạo không được ghi đè bản lưu
    for (const b of ['Bắt Đầu Hành Tẩu', 'Đổi Dung Mạo']) {
      await page.click(`text=${b}`);
      if (b.startsWith('Bắt')) await page.click('text=Nhấn lần nữa'); // đã có bản lưu nên nút hỏi xác nhận
      await state(page, 'avatar');
      const k = await page.evaluate(() => { window.dispatchEvent(new Event('beforeunload')); return JSON.parse(localStorage.getItem('than-kiem-luc.save')); });
      r.check(k.stones === 50 && k.skills.length === SAVE.skills.length, `rời trang ở màn "${b}" không mất bản lưu`);
      if (b.startsWith('Bắt')) { await page.click('text=Quay lại'); await state(page, 'title'); }
    }
    await page.click(READY ? '[data-hero=ho]' : '.chips >> text=Nữ'); if (await page.locator('text=Chọn đường tu').count()) await page.click('text=Chọn đường tu'); await page.click('text=Lưu dung mạo'); await state(page, 'title');
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')));
    r.check(d.avatar.sex === 'f' && d.stones === 50 && d.realm === 1 && SAVE.skills.every((k) => d.skills.includes(k)), 'đổi dung mạo giữ nguyên tiến trình');
    if (READY) { await browser.close(); return logs; }
    await page.click('text=Đổi Dung Mạo'); await state(page, 'avatar');
    await page.click('text=Hắc Mi thiếu hiệp'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/avatar_mau0.png` });
    await page.click('text=Lưu dung mạo'); await state(page, 'title');
    const m = await saved(page);
    r.check(m.sex === 'm' && m.hair === 'swept' && m.beard === 1, 'chọn mẫu có sẵn rồi lưu', JSON.stringify({ hair: m.hair, beard: m.beard }));
  }
  await browser.close();
  return logs;
};
const logs = await Promise.all([READY ? readyMade() : main(), old('bản lưu cũ chưa có dung mạo vẫn mở', SAVE), old('dung mạo hỏng thì về mặc định', { ...SAVE, avatar: { sex: 7, face: 'x', hair: null, outfit: 1e9 } })]);
r.end(logs.flat());
