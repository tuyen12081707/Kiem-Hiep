/** Bản đã deploy: hai người lập đội riêng vào Lôi Vân Đài qua máy chủ thật, tung bí kỹ, rồi rời phòng. Chỉ dùng giao diện. Dùng: node tools/harness/livecave.mjs <url> */
process.env.HARNESS_URL = process.argv[2];
const { IMMORTAL, open, OUT, report } = await import('./browser.mjs');
const r = report('bí cảnh thật'), save = (name, path, skills) => ({ ...IMMORTAL, name, path, dao: 'tien', skills: [...IMMORTAL.skills, ...skills], carried: skills });
const [a, b] = await Promise.all([open({ save: save('Khách Một', 'kiem', ['shadowcut', 'severance']) }), open({ save: save('Khách Hai', 'phap', ['firelotus', 'icelance']), width: 844, height: 390, dpr: 2, touch: true })]);
const hud = ({ page }) => page.waitForFunction(() => { const v = document.querySelector('.vitals'); return v && v.getClientRects().length > 0; }, null, { timeout: 60000 }).then(() => true, () => false);
const see = ({ page }, t) => page.waitForFunction((x) => document.body.innerText.includes(x), t, { timeout: 25000 }).then(() => true, () => false);
for (const q of [a, b]) await q.page.click('.menu >> text=Bí Cảnh', { timeout: 60000 });
r.check(await a.page.locator('.cavecard').count() === 20, 'bảng có đủ 20 bí cảnh');
await a.page.click('.cavecard >> text=Lôi Vân Đài'); await a.page.click('text=Lập đội ba người'); r.check(await hud(a), 'lập đội được');
const code = await a.page.waitForFunction(() => /mã đội\s+(\w+)/i.exec(document.body.innerText)?.[1], null, { timeout: 15000 }).then((h) => h.jsonValue());
await b.page.fill('#cave-code', code); await b.page.click('text=Vào đội'); r.check(await hud(b), 'khách vào đội bằng mã');
r.check(await see(a, 'Khách Hai') && await see(b, 'Khách Một'), 'hai người thấy nhau');
await a.page.keyboard.press('Digit2'); r.check(await see(a, 'Đoạn Thủy Kiếm Khí'), 'tung được bí kỹ, tên chiêu hiện lên');
await a.page.screenshot({ path: `${OUT}/live_cave0.png` }); await b.page.screenshot({ path: `${OUT}/live_cave1.png` });
await a.page.keyboard.press('Escape'); await a.page.click('button:visible:text-is("Rời bí cảnh")'); await a.page.locator('.menu.two').waitFor({ timeout: 20000 });
await b.page.close(); await a.page.waitForTimeout(1500);
for (const q of [a, b]) await q.browser.close();
r.end([...a.logs, ...b.logs]);
