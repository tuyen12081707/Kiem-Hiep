/** Màn Dung Mạo: chỉnh bằng chuột thật, lưu, tải lại trang, Tiếp Tục phải ra đúng nhân vật. Kèm bản lưu cũ và bản lưu hỏng. */
import { open, OUT, report, SAVE, state } from './browser.mjs';

const r = report('dung mạo');
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save'))?.avatar);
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
  r.check(s.stones === 50 && s.model.startsWith('hero'), label, JSON.stringify(s));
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
    await page.click('.chips >> text=Nữ'); await page.click('text=Lưu dung mạo'); await state(page, 'title');
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')));
    r.check(d.avatar.sex === 'f' && d.stones === 50 && d.realm === 1 && d.skills.length === SAVE.skills.length, 'đổi dung mạo giữ nguyên tiến trình');
    await page.click('text=Đổi Dung Mạo'); await state(page, 'avatar');
    await page.click('text=Hắc Mi thiếu hiệp'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/avatar_mau0.png` });
    await page.click('text=Lưu dung mạo'); await state(page, 'title');
    const m = await saved(page);
    r.check(m.sex === 'm' && m.hair === 'swept' && m.beard === 1, 'chọn mẫu có sẵn rồi lưu', JSON.stringify({ hair: m.hair, beard: m.beard }));
  }
  await browser.close();
  return logs;
};
const logs = await Promise.all([main(), old('bản lưu cũ chưa có dung mạo vẫn mở', SAVE), old('dung mạo hỏng thì về mặc định', { ...SAVE, avatar: { sex: 7, face: 'x', hair: null, outfit: 1e9 } })]);
r.end(logs.flat());
