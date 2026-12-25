/**
 * Đo src/assets/face/basis.json cho chức năng nhập mặt từ ảnh, rồi thử vòng kín. Chạy lại khi đổi hình khuôn mặt trong Blender.
 * Cần canonical_face_model.obj của MediaPipe: node tools/harness/facecal.mjs <đường dẫn .obj> <thư mục ảnh chân dung>, ảnh chỉ để lấy mặt nghiêm trung bình và độ dời của nụ cười. Không có thì chỉ thử vòng kín.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open } from './browser.mjs';
const OUTFILE = 'src/assets/face/basis.json', obj = process.argv[2];
const { browser, page } = await open({ path: 'tools/harness/facecal.html', width: 640, height: 640 });
await page.waitForFunction(() => window.ok, null, { timeout: 30000 });
await page.evaluate(async () => { await studio.load(['hero_m', 'hero_f']); window.D = await openDetector(); });
if (obj) {
  const v = readFileSync(obj, 'utf8').split('\n').filter((l) => l.startsWith('v ')).map((l) => l.trim().split(/\s+/).slice(1).map(Number));
  const basis = await page.evaluate((canon) => {
    const L = F.LANDMARKS.map(([i]) => i), mean = L.map((i) => canon[i]), skip = ['ear', 'noseHeight', 'cheek', 'brow'], keys = FACE_KEYS.filter((k) => !skip.includes(k)), push = {};
    const at = (sex, k, x) => { const a = studio.defaultAvatar(sex); if (k) a.face[k] = x; const f = D.find(S.portrait(a)); return F.align(L.map((i) => f.landmarks[i]), mean).points; };
    // Kéo nửa quãng cả hai phía rồi nhân đôi: ở mức cực đại bộ dò kém chính xác hơn
    for (const sex of ['m', 'f']) push[sex] = keys.map((k) => { const p = at(sex, k, 0.6), n = at(sex, k, -0.6); return p.flatMap((q, i) => [0, 1].map((j) => +((q[j] - n[i][j]) / 1.2).toFixed(4))); });
    return { keys, mean: mean.map((p) => p.map((x) => +x.toFixed(3))), push };
  }, v);
  const imgs = readdirSync(process.argv[3]).filter((f) => f.endsWith('.jpg')).map((f) => 'data:image/jpeg;base64,' + readFileSync(`${process.argv[3]}/${f}`, 'base64'));
  Object.assign(basis, await page.evaluate(async ([b, imgs]) => {
    const L = F.LANDMARKS.map(([i]) => i), rows = [];
    for (const u of imgs) {
      const im = new Image(); im.src = u; try { await im.decode(); } catch { continue; }
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
      const f = D.find(c); if (!f || f.faces > 1 || f.jawOpen > 0.3) continue;
      const ys = f.landmarks.map((p) => p[1]), a = F.align(L.map((i) => f.landmarks[i]), b.mean);
      if (Math.max(...ys) - Math.min(...ys) < 90 || Math.abs(a.yaw) > 0.3 || Math.abs(a.pitch) > 0.35) continue;
      rows.push([f.smile, a.points.flatMap((p, i) => [p[0] - b.mean[i][0], p[1] - b.mean[i][1]])]);
    }
    // Hồi quy từng mốc theo độ cười: phần cố định là mặt nghiêm trung bình, phần dốc là nụ cười. Cần đủ cả ảnh nghiêm lẫn ảnh cười
    const n = rows.length, ms = rows.reduce((t, r) => t + r[0], 0) / n, vs = rows.reduce((t, r) => t + (r[0] - ms) ** 2, 0), out = { base: [], smile: [], used: [rows.filter((r) => r[0] < 0.2).length, n] };
    for (let k = 0; k < L.length * 2; k++) { const m = rows.reduce((t, r) => t + r[1][k], 0) / n, s = rows.reduce((t, r) => t + (r[0] - ms) * (r[1][k] - m), 0) / vs; out.base.push(+(m - s * ms).toFixed(4)); out.smile.push(+s.toFixed(4)); }
    return out;
  }, [basis, imgs]));
  console.log('ảnh nghiêm / tổng', basis.used.join('/')); delete basis.used;
  writeFileSync(OUTFILE, JSON.stringify(basis)); console.log('đã ghi', OUTFILE);
}
if (!existsSync(OUTFILE)) process.exit(1);
const r = await page.evaluate((b) => {
  const L = F.LANDMARKS.map(([i]) => i), out = {}, rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const at = (a) => { const f = D.find(S.portrait(a)); return F.align(L.map((i) => f.landmarks[i]), b.mean).points; };
  const cases = [];
  for (const sex of ['m', 'f']) { const zero = at(studio.defaultAvatar(sex)); for (let t = 0; t < 14; t++) { const a = studio.defaultAvatar(sex); for (const k of b.keys) a.face[k] = (rnd() + rnd() - 1) * 0.9; const p = at(a); cases.push([sex, a.face, p.flatMap((q, i) => [q[0] - zero[i][0], q[1] - zero[i][1]])]); } }
  for (const damp of [0.05, 0.15, 0.5, 1.5, 4, 12]) { const err = b.keys.map(() => 0), base = b.keys.map(() => 0); for (const [sex, face, d] of cases) F.solve(b.push[sex], d, damp).forEach((x, i) => { const v = face[b.keys[i]]; err[i] += Math.abs(Math.max(-1, Math.min(1, x)) - v) / cases.length; base[i] += Math.abs(v) / cases.length; }); out[damp] = [(err.reduce((a, x) => a + x) / err.length).toFixed(3), b.keys.map((k, i) => `${k} ${err[i].toFixed(2)}/${base[i].toFixed(2)}`).join(', ')]; }
  return out;
}, JSON.parse(readFileSync(OUTFILE)));
console.log('sai số trung bình / nếu không đoán gì'); for (const [k, v] of Object.entries(r)) console.log(k, ...v);
await browser.close();
