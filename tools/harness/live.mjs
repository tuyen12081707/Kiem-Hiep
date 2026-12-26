/** Kiểm tra bản đã deploy, chỉ dùng giao diện và localStorage vì bản build không có window.__game. Dùng: node tools/harness/live.mjs <url> */
process.env.HARNESS_URL = process.argv[2];
const { open, OUT, report } = await import('./browser.mjs');

const r = report('link thật'), { browser, page, logs } = await open({ path: '', width: 1440, height: 810, init: () => {} });
// Gom theo tên tệp: lần mở đầu có thể còn đang tải dở khi trang được tải lại nên một tệp có thể trả về hai lần
const files = new Map();
page.on('response', (x) => { if (x.url().includes('.glb')) files.set(x.url(), [x.status(), x.headers()['cache-control'] ?? '']); });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')));
const hud = () => page.waitForFunction(() => { const v = document.querySelector('.vitals'); return v && v.getClientRects().length > 0; }, null, { timeout: 60000 });
await page.reload();
await page.click('text=Bắt Đầu Hành Tẩu', { timeout: 60000 });
const glb = [...files.values()];
const men = [...files.keys()].filter((u) => /\/ready_/.test(u)).length;
r.check(men === 6 && glb.length >= 30 && glb.every(([s, c]) => s === 200 && c.includes('immutable')), 'tải đủ 6 mẫu nhân vật và bộ cảnh, có lưu đệm', `${men} nhân vật, ${glb.length - men} cảnh, ${JSON.stringify(glb[0])}`);
await page.click('[data-hero=ho]');
// Mẫu nhân vật làm sẵn không có phần chọn tóc
const sculpt = await page.locator('text=Tóc và y phục').count() > 0;
if (sculpt) await page.click('text=Tóc và y phục');
await page.click('text=Hồng Mai'); if (sculpt) await page.click('text=Đuôi ngựa');
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/live_dungmao.png` });
await page.click('text=Chọn đường tu'); await page.click('text=Nhập giang hồ');
await hud();
await page.waitForTimeout(1500);
const a = (await saved()).avatar;
await page.mouse.click(900, 400);
await page.waitForTimeout(150);
await page.keyboard.press('Space');
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/live_game.png` });
await page.reload();
await page.click('text=Tiếp Tục', { timeout: 60000 });
await hud();
await page.waitForTimeout(2500);
const b = (await saved()).avatar;
r.check(a.sex === 'f' && a.hero === 5 && (!sculpt || a.hair === 'ponytail') && a.outfit === 3 && JSON.stringify(a) === JSON.stringify(b), 'dung mạo còn nguyên sau khi Tiếp Tục');
await page.screenshot({ path: `${OUT}/live_tieptuc.png` });
r.end(logs);
await browser.close();
