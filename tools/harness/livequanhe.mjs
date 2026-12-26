/** Bản đã deploy, máy chủ thật: lập tông môn, xin vào, chat, bái sư, rồi giải tán. Chỉ dùng giao diện, để lại hai sổ thử trên máy chủ. Dùng: node tools/harness/livequanhe.mjs <url> */
process.env.HARNESS_URL = process.argv[2];
const { IMMORTAL, open, OUT, report } = await import('./browser.mjs');
const r = report('đạo hữu thật'), save = (name, realm) => ({ ...IMMORTAL, stones: 900, realm, path: 'kiem', name }), TEN = `Khách ${Date.now().toString(36).slice(-6)}`;
const [a, b] = await Promise.all([open({ online: true, save: save('Khách Một', 5) }), open({ online: true, width: 844, height: 390, dpr: 2, touch: true, save: save('Khách Hai', 1) })]), all = [a, b];
const calls = []; for (const q of all) { q.page.setDefaultTimeout(25000); q.page.on('response', (x) => { if (x.url().includes('workers.dev') && x.request().method() === 'POST') calls.push(`${new URL(x.url()).pathname} ${x.status()}`); }); }
const id = ({ page }) => page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.so') ?? 'null')?.id ?? '');
const see = ({ page }, t) => page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t, { timeout: 25000 }).then(() => true, () => false);
const calm = ({ page }) => page.waitForFunction(() => !document.querySelector('.social.busy') && document.querySelector('.ties .body') && !/Đang đọc/.test(document.querySelector('.ties .body').textContent), null, { timeout: 25000 });
const press = async (q, sel) => { await q.page.click(sel); await q.page.waitForTimeout(80); await calm(q); };
const again = async (q, tab) => { await q.page.click('.ties >> text=Đóng'); await q.page.click('.menu >> text=Đạo Hữu'); await q.page.waitForTimeout(80); await calm(q); await q.page.click(`.ties .tabs >> text=${tab}`); };
let made = false;
try {
  await Promise.all(all.map(async (q) => { await q.page.click('.menu >> text=Sổ Tu Sĩ', { timeout: 60000 }); await q.page.click('text=Lập sổ từ nhân vật này'); await see(q, 'Đã lập sổ trên máy chủ'); await q.page.click('.account >> text=Quay lại'); await q.page.click('.menu >> text=Đạo Hữu'); await q.page.waitForTimeout(80); await calm(q); }));
  await a.page.fill('#sect-name', TEN); made = true; await press(a, '.ties >> text="Lập"'); const ok = await a.page.evaluate((t) => document.querySelector('.ties h3')?.textContent === t, TEN); r.check(ok, 'lập tông môn trên máy chủ thật');
  await b.page.fill('[aria-label="Tìm tông môn"]', TEN); await press(b, '.ties >> text="Tìm"'); await press(b, '.folk >> text="Vào"'); r.check(await b.page.evaluate((t) => document.querySelector('.ties h3')?.textContent === t, TEN), 'điện thoại tìm thấy và vào được');
  await b.page.fill('.talk input', 'Chào sư huynh'); await press(b, '.talk .btn'); r.check(await see(a, 'Chào sư huynh'), 'chat đồng môn tới nơi'); await b.page.screenshot({ path: `${OUT}/live_qh.png` });
  await b.page.click('.ties .tabs >> text=Sư đồ'); await b.page.fill('[aria-label="Mã nhà"]', await id(a)); await press(b, '.half:last-child form .btn'); await again(a, 'Lời ngỏ'); await press(a, 'text=Nhận lời'); await a.page.click('.ties .tabs >> text=Sư đồ'); r.check(await see(a, 'Đồ đệ 1/3') && await see(a, 'Khách Hai'), 'bái sư qua máy chủ thật');
} catch (e) { r.check(false, 'chạy hết bài', String(e).slice(0, 400)); }
// Danh sách tông môn ai cũng thấy nên bài thử phải dọn sạch
if (made) try { await again(b, 'Tông môn'); await press(b, '.seg >> text=Việc chung'); await b.page.click('text=Rời tông môn'); await press(b, 'text=Rời thật?'); await again(a, 'Tông môn'); await press(a, '.seg >> text=Việc chung'); await a.page.click('text=Giải tán tông môn'); await press(a, 'text=Giải tán hẳn'); await a.page.fill('[aria-label="Tìm tông môn"]', TEN); await press(a, '.ties >> text="Tìm"'); r.check(await a.page.locator('.folk li').count() === 0, 'giải tán xong thì không còn trong danh sách'); } catch (e) { r.check(false, `CHƯA DỌN ĐƯỢC tông môn ${TEN}`, String(e).slice(0, 300)); }
r.check(calls.length > 8 && calls.every((x) => x.endsWith(' 200')), 'mọi lần gọi đều được nhận', [...new Set(calls)].join(', '));
for (const q of all) await q.browser.close();
r.end(all.flatMap((q) => q.logs)); process.exit();
