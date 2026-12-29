/** Bản đã deploy: người chơi máy tính lập phòng, người chơi điện thoại (WebKit) vào bằng link mời, chỉ dùng giao diện. Dùng: node tools/harness/livepk.mjs <url> */
process.env.HARNESS_URL = process.argv[2];
const { open, OUT, report } = await import('./browser.mjs');

const r = report('võ đài thật'), room = `thu${Date.now().toString(36).slice(-7)}`, names = ['Khách Một', 'Khách Hai'], took = [];
const [a, b] = await Promise.all([open({ path: `?phong=${room}` }), open({ path: `?phong=${room}`, width: 844, height: 390, dpr: 2, touch: true, safari: true })]);
const enter = async ({ page }, name) => {
  const box = page.locator('.panel.duel:visible');
  await box.waitFor({ timeout: 60000 });
  r.check(await box.getByLabel('Mã phòng').inputValue() === room, `${name}: link mời điền sẵn mã phòng`);
  await box.getByLabel('Tên hiệu').fill(name);
  const t = Date.now();
  await box.getByText('Vào phòng bạn bè').click();
  await page.waitForFunction(() => document.querySelector('.ranks:not(.hidden) li'), null, { timeout: 30000 });
  took.push(Date.now() - t);
};
await enter(a, names[0]); await enter(b, names[1]);
const both = ({ page }) => page.waitForFunction((n) => { const l = [...document.querySelectorAll('.ranks li span')].map((q) => q.textContent); return n.every((x) => l.includes(x)); }, names, { timeout: 20000 }).then(() => true, () => false);
r.check(await both(a), 'người lập phòng thấy khách'); r.check(await both(b), 'khách thấy người lập phòng');
r.check(took.every((t) => t < 15000), 'vào võ đài nhanh', took.map((t) => `${(t / 1000).toFixed(1)} giây`).join(', '));
await a.page.waitForTimeout(8000); // đợi đếm ngược khai chiến, trong lúc đó chưa ai mất máu
// Khóa mục tiêu, xông tới chém và phóng kiếm khí, xem máu bên kia tụt trên chính máy người bị đánh
const hp = ({ page }) => page.evaluate(() => parseFloat(document.querySelector('[data-e="hpT"]')?.textContent ?? '-1')), full = await hp(b);
await a.page.mouse.click(640, 360); await a.page.keyboard.press('Tab'); await a.page.keyboard.down('w');
let now = full;
for (let i = 0; i < 28 && now >= full - 1; i++) { await a.page.mouse.click(640, 360); if (i % 5 === 2) await a.page.keyboard.press('q'); await a.page.waitForTimeout(350); now = await hp(b); }
await a.page.keyboard.up('w');
r.check(full > 0 && now < full - 1, 'đánh trúng nhau qua mạng thật', `máu ${full} còn ${now}`);
await Promise.all([a.page.screenshot({ path: `${OUT}/vodai_maytinh.png` }), b.page.screenshot({ path: `${OUT}/vodai_dienthoai.png` })]);
await b.browser.close();
r.check(await a.page.waitForFunction(() => document.querySelectorAll('.ranks li').length === 1, null, { timeout: 20000 }).then(() => true, () => false), 'khách đóng trang thì biến mất');
r.end([...a.logs, ...b.logs]);
await a.browser.close();
