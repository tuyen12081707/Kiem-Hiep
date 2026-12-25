/** Nặn mặt theo ảnh: ảnh thử là chính nhân vật của game chụp lại, nên biết trước nét nào to nét nào nhỏ. Chạy cả Chromium lẫn WebKit màn cảm ứng. */
import { open, OUT, report, state } from './browser.mjs';
const r = report('mặt từ ảnh');
const file = (name, url) => ({ name, mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') });
const WANT = { faceWidth: 0.5, chin: -0.5, eyeSize: -0.5, eyeSpace: -0.5, mouthWidth: 0.5 };

const studio = await open({ path: 'tools/harness/facecal.html', width: 640, height: 640 });
await studio.page.waitForFunction(() => window.ok, null, { timeout: 30000 });
const shots = await studio.page.evaluate(async (want) => {
  await window.studio.load(['hero_m', 'hero_f']);
  const a = window.studio.defaultAvatar('m'); Object.assign(a.face, want); a.skin = 3;
  const grab = (yaw) => S.portrait(a, 800, yaw).toDataURL(), front = grab(0), turned = grab(0.7), anti = (() => { for (const k in want) a.face[k] = -want[k]; return grab(0); })(), c = document.createElement('canvas'), two = document.createElement('canvas'), x = two.getContext('2d');
  c.width = c.height = 300; c.getContext('2d').fillRect(0, 0, 300, 300);
  two.width = 1600; two.height = 800; for (const px of [0, 800]) { x.drawImage(S.portrait(a, 800), px, 0); }
  return { front, anti, turned, blank: c.toDataURL(), two: two.toDataURL() };
}, WANT);
await studio.browser.close();

const run = async (safari) => {
  const tag = safari ? 'Safari, ' : '', { browser, page, logs } = await open(safari ? { safari, touch: true, width: 844, height: 390, dpr: 2 } : {}), out = [];
  page.on('request', (q) => { const u = new URL(q.url()); if (!['data:', 'blob:'].includes(u.protocol) && u.host !== new URL(page.url()).host) out.push(q.url()); if (q.method() !== 'GET') out.push(`${q.method()} ${q.url()}`); });
  await state(page, 'title'); await page.click('text=Bắt Đầu Hành Tẩu'); await state(page, 'avatar'); await page.click('text=Sửa dung mạo');
  const pick = async (f) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('.photo button')]); await c.setFiles(f); };
  const said = async (f, re) => { await pick(f); await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('.photo p').textContent), re, { timeout: 40000 }).catch(() => {}); return page.textContent('.photo p'); };
  const face = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, +i.value])));
  await said(file('z.png', shots.anti), 'Đã nặn'); const g = await face();
  await page.click('text=Bỏ ảnh');
  let m = await said(file('a.png', shots.front), 'Đã nặn');
  const f = await face(), gap = Object.fromEntries(Object.entries(WANT).map(([k, v]) => [k, +((f[k] - g[k]) * Math.sign(v)).toFixed(2)]));
  r.check(/Đã nặn/.test(m) && Math.min(...Object.values(gap)) > 0.2 && await page.locator('.photo canvas').count() === 1, `${tag}hai ảnh ngược nhau thì từng nét lệch đúng chiều`, JSON.stringify(gap));
  await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/mat_${safari ? 'safari' : 'may'}.png` });
  for (const [shot, re] of [['blank', 'Không thấy khuôn mặt'], ['turned', 'nghiêng'], ['two', 'nhiều người']]) { m = await said(file('b.png', shots[shot]), re); r.check(new RegExp(re).test(m) && await page.locator('.photo canvas').count() === 0, `${tag}ảnh không dùng được thì nói rõ`, m); }
  m = await said({ name: 'c.png', mimeType: 'image/png', buffer: Buffer.from('không phải ảnh') }, 'Không mở được'); r.check(/Không mở được/.test(m), `${tag}tệp hỏng`, m);
  // Đổi giới tính khi đang có ảnh, rồi thoát lúc máy còn đang xem ảnh
  await said(file('a.png', shots.front), 'Đã nặn'); await page.click('.chips >> text=Nữ');
  r.check((await face()).faceWidth !== 0, `${tag}đổi Nữ vẫn nặn theo ảnh`);
  await pick(file('a.png', shots.front)); await page.click('text=Quay lại'); await page.click('.choose .back'); await state(page, 'title'); await page.waitForTimeout(2500);
  await page.click('text=Bắt Đầu Hành Tẩu'); await state(page, 'avatar'); await page.click('text=Sửa dung mạo');
  r.check((await face()).faceWidth === 0 && await page.locator('.photo canvas').count() === 0, `${tag}thoát giữa chừng thì bỏ ảnh`);
  await said(file('a.png', shots.front), 'Đã nặn'); await page.click('text=Nhập giang hồ'); await state(page, 'playing');
  const keep = await page.evaluate(() => { const s = JSON.stringify({ ...localStorage, ...sessionStorage }); return [JSON.parse(localStorage.getItem('than-kiem-luc.save')).avatar.face.faceWidth, /data:image|blob:/.test(s), s.length]; });
  r.check(Math.abs(keep[0] - f.faceWidth) < 0.02 && !keep[1] && keep[2] < 4000, `${tag}chỉ lưu con số, không lưu ảnh`, keep.join());
  r.check(out.length === 0, `${tag}không gọi ra ngoài trang`, out.slice(0, 3).join(' '));
  await browser.close();
  // Bộ dò tự in dòng này ra console.error dù không có lỗi
  return logs.filter((l) => !/XNNPACK|gl_context|OpenGL error checking|landmark_projection|inference_feedback|face_landmarker_graph/.test(l));
};
const logs = await Promise.all([run(false), run(true)]);
r.end(logs.flat());
