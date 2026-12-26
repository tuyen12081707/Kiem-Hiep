/** Bản đã deploy, máy chủ sổ tu sĩ thật: lập sổ, đổi máy bằng mã, hành trình mới có sổ ngay, ghé nhà nhau. Chỉ dùng giao diện, để lại ba sổ thử trên máy chủ. Dùng: node tools/harness/liveso.mjs <url> */
process.env.HARNESS_URL = process.argv[2];
const { IMMORTAL, open, OUT, report } = await import('./browser.mjs');
const r = report('sổ thật'), save = (name) => ({ ...IMMORTAL, stones: 900, realm: 3, path: 'kiem', name });
const phone = { width: 844, height: 390, dpr: 2, touch: true };
const [a, b, c, d] = await Promise.all([open({ online: true, save: save('Khách Một') }), open({ online: true, save: save('Khách Hai') }), open({ online: true, ...phone }), open({ online: true })]), all = [a, b, c, d];
const calls = []; for (const q of all) { q.page.setDefaultTimeout(25000); q.page.on('response', (x) => { if (x.url().includes('workers.dev')) calls.push(`${x.request().method()} ${new URL(x.url()).pathname} ${x.status()}`); }); }
const see = ({ page }, t) => page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t, { timeout: 40000 }).then(() => true, () => false);
const hud = ({ page }) => page.waitForFunction(() => { const v = document.querySelector('.vitals'); return v && v.getClientRects().length > 0; }, null, { timeout: 60000 }).then(() => true, () => false);
const id = ({ page }) => page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.so') ?? 'null')?.id ?? '');
const book = async (q) => { await q.page.click('.menu >> text=Sổ Tu Sĩ', { timeout: 60000 }); await q.page.click('text=Lập sổ từ nhân vật này'); return see(q, 'Đã lập sổ trên máy chủ'); };
try {
  const made = await Promise.all([book(a), book(b)]);
  r.check(made.every(Boolean), 'hai người lập được sổ trên máy chủ thật');
  await a.page.click('text=Lấy mã chuyển máy');
  const code = await a.page.waitForFunction(() => /^[A-Z0-9]{4} [A-Z0-9]{4}$/.exec(document.querySelector('.account .code')?.textContent ?? '')?.[0], null, { timeout: 20000 }).then((h) => h.jsonValue());
  await a.page.click('.account >> text=Quay lại');
  await c.page.click('.menu >> text=Sổ Tu Sĩ', { timeout: 60000 }); await c.page.fill('#acc-code', code); await c.page.click('text="Mở nhân vật"');
  r.check(await see(c, 'Đã mở nhân vật từ máy chủ') && (await id(c)) === (await id(a)), 'điện thoại nhập mã thì mở đúng nhân vật');
  await c.page.screenshot({ path: `${OUT}/live_so_mo.png` });
  await c.page.click('.account >> text=Quay lại'); await c.page.click('.menu >> text=Tiếp Tục'); r.check(await hud(c), 'chơi tiếp được trên máy mới');
  r.check(await c.page.evaluate(() => JSON.parse(localStorage.getItem('than-kiem-luc.save')).name) === 'Khách Một', 'đúng tên nhân vật');

  await d.page.click('.menu >> text=Bắt Đầu Hành Tẩu', { timeout: 60000 }); await d.page.click('text=Chọn đường tu'); await d.page.click('text=Nhập giang hồ'); await hud(d);
  r.check(await d.page.waitForFunction(() => localStorage.getItem('than-kiem-luc.so'), null, { timeout: 25000 }).then(() => true, () => false), 'hành trình mới có sổ ngay');

  await b.page.click('.account >> text=Quay lại'); await b.page.click('.menu >> text=Động Phủ'); await b.page.fill('#home-who', await id(a)); await b.page.click('.home .field >> text=Ghé thăm');
  r.check(await see(b, 'Động phủ của Khách Một') && await hud(b), 'ghé được động phủ của người khác');
  await b.page.waitForTimeout(1500); await b.page.screenshot({ path: `${OUT}/live_so_nha.png` });
  await d.page.waitForTimeout(22000);
  r.check(calls.some((x) => x === 'POST /sync 200') && calls.filter((x) => x.startsWith('POST')).every((x) => x.endsWith(' 200')), 'mọi lần gọi máy chủ đều được nhận', [...new Set(calls)].join(', '));
} catch (e) { r.check(false, 'chạy hết bài', String(e).slice(0, 400)); }
for (const q of all) await q.browser.close();
r.end(all.flatMap((q) => q.logs));
process.exit();
