/** Bản đã deploy, chỉ dùng giao diện, phòng riêng: máy tính và điện thoại (WebKit) gặp nhau trong Tiên Thành, lập đội vào bí cảnh. Dùng: node tools/harness/livetown.mjs <url> [thanh|doi|nha] */
process.env.HARNESS_URL = process.argv[2];
const { open, OUT, report, SAVE } = await import('./browser.mjs');

const PART = process.argv[3] ?? '', on = (x) => !PART || PART === x, r = report(`nhiều người thật ${PART}`.trim()), wait = (p, f, a, ms = 20000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const save = (name, x = {}) => ({ ...SAVE, path: 'kiem', roots: { els: ['kim', 'thuy'], odd: null }, seed: 3, name, talents: [], pills: 0, realm: 3, ...x });
// Không để lại thân ngồi thiền trong thành của người chơi thật
const init = () => localStorage.setItem('than-kiem-luc.ngoi', '0');
const [A, B] = await Promise.all([open({ save: save('Khách Một'), init }), open({ save: save('Khách Hai', { path: 'phap', realm: 2 }), init, width: 844, height: 390, dpr: 2, touch: true, safari: true })]);
const a = A.page, b = B.page, press = (p, t) => p.locator(`button:visible:has-text("${t}")`).first().click();
for (const p of [a, b]) { p.setDefaultTimeout(30000); await p.locator('.menu').first().waitFor({ timeout: 60000 }); }
try {
  if (on('thanh')) {
    const room = `thu${Date.now().toString(36).slice(-7)}`, took = [];
    await Promise.all([a, b].map(async (p) => {
      await press(p, 'Tiên Thành'); await p.locator('[aria-label="Mã phòng"]:visible').fill(room);
      const t = Date.now(); await press(p, 'Vào khu của bạn bè');
      await wait(p, () => document.querySelector('.town:not(.hidden)')); took.push(((Date.now() - t) / 1000).toFixed(1));
    }));
    const sees = await Promise.all([[a, 'Khách Hai'], [b, 'Khách Một']].map(([p, n]) => wait(p, (n) => [...document.querySelectorAll('.town .tags')].some((q) => q.textContent.includes(n)), n)));
    r.check(sees.every(Boolean), 'hai máy thấy nhau trong Tiên Thành', `vào thành ${took.join(' và ')} giây`);
    await a.waitForTimeout(1500);
    await a.keyboard.press('Enter'); await a.fill('[aria-label="Lời nói"]:visible', 'Chào đạo hữu'); await a.keyboard.press('Enter');
    r.check(await wait(b, () => /Chào đạo hữu/.test(document.querySelector('.town .log')?.textContent ?? '')), 'lời nói tới điện thoại');
    await Promise.all([a.screenshot({ path: `${OUT}/that_thanh_maytinh.png` }), b.screenshot({ path: `${OUT}/that_thanh_dienthoai.png` })]);
  }
  if (on('doi')) {
    await press(a, 'Bí Cảnh'); await press(a, 'Lập đội ba người');
    const got = await wait(a, () => /Mã đội:\s*\w{3,}/.test(document.body.innerText), null, 40000), code = got ? await a.evaluate(() => /Mã đội:\s*(\w+)/.exec(document.body.innerText)[1]) : '';
    r.check(!!code, 'lập được đội và có mã');
    await press(b, 'Bí Cảnh'); await b.locator('#cave-code').fill(code.toLowerCase()); await press(b, 'Vào đội');
    const sees = await Promise.all([[a, 'Khách Hai'], [b, 'Khách Một']].map(([p, n]) => wait(p, (n) => [...document.querySelectorAll('ul,ol,.party')].some((q) => q.getClientRects().length && q.textContent.includes(n)), n, 40000)));
    r.check(sees.every(Boolean), 'hai máy vào chung một bí cảnh', sees.join());
    await a.waitForTimeout(2500);
    await Promise.all([a.screenshot({ path: `${OUT}/that_doi_maytinh.png` }), b.screenshot({ path: `${OUT}/that_doi_dienthoai.png` })]);
  }
  if (on('nha')) {
    await press(a, 'Động Phủ'); await a.waitForTimeout(800);
    console.log('  động phủ:', (await a.locator('.panel.home:visible').innerText()).replace(/\n+/g, ' | '));
    await press(a, 'Về động phủ của mình');
    r.check(await wait(a, () => !document.querySelector('.menu')?.getClientRects().length && document.querySelector('.vitals')?.getClientRects().length > 0, null, 40000), 'vào được động phủ của mình');
    await a.screenshot({ path: `${OUT}/that_nha.png` });
  }
} catch (e) { r.check(false, 'chạy hết bài', e.message.slice(0, 400)); await Promise.all([a.screenshot({ path: `${OUT}/that_hong_a_${PART}.png` }), b.screenshot({ path: `${OUT}/that_hong_b_${PART}.png` })]); }
r.end([...A.logs, ...B.logs]);
await Promise.all([A.browser.close(), B.browser.close()]);
