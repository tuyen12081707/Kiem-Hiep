/** Đo sức nặng GPU của bản điện thoại: vẽ lặp một cảnh trận đứng yên ở độ phân giải ép cao, tắt lần lượt từng thành phần. Số chỉ để so với nhau, không phải fps trên điện thoại. */
import { IMMORTAL, open, state } from './browser.mjs';
const { browser, page } = await open({ width: 844, height: 390, dpr: 3, touch: true, save: { ...IMMORTAL, area: process.argv[2] ?? 'bamboo', cleared: [] } });
await state(page, 'title'); await page.tap('.menu button'); await state(page, 'playing'); await page.waitForTimeout(1500);
await page.evaluate(() => { const g = __game, p = g.player, e = g.world.area.encounters[1]; p.invuln = 1e6; p.place(e.x, e.z, 0); g.cam.yaw = 0.4; });
await page.waitForTimeout(1500);
const out = await page.evaluate(async () => {
  const g = __game, E = g.engine, R = E.renderer, gl = R.getContext(), px = new Uint8Array(4), res = {};
  R.setAnimationLoop(null);
  const draw = () => (E.lite ? E.lite.render(R) : E.composer.render(0)), post = E.lite ?? E.scenePass;
  const size = () => { R.setPixelRatio(4); R.setSize(844, 390); if (E.lite) { E.lite.setSize(3376, 1560); E.lite.samples = 0; } else { E.composer.setPixelRatio(4); E.composer.setSize(844, 390); } };
  size();
  const once = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) { R.shadowMap.needsUpdate = true; draw(); } R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; };
  const measure = () => { once(2); return once(12); };
  const off = [];
  g.world.area.group.traverse((o) => { if (o.isMesh) off.push(o); });
  const inst = off.filter((o) => o.isInstancedMesh && o.count > 100);
  const vis = (list, v) => { for (const o of list) o.visible = v; };
  const tests = {
    'đủ': [() => {}, () => {}],
    'bỏ trúc, lá, cỏ': [() => vis(inst, false), () => vis(inst, true)],
    'bỏ nhân vật': [() => { for (const a of [g.player, ...g.enemies]) a.rig.root.visible = false; }, () => { for (const a of [g.player, ...g.enemies]) a.rig.root.visible = true; }],
    'thêm khử răng cưa 2x': [() => { post.samples = 2; }, () => { post.samples = 0; }],
    'bỏ môi trường': [() => { R.__env = E.scene.environment; E.scene.environment = null; }, () => { E.scene.environment = R.__env; }],
    'bỏ đèn điểm': [() => { for (const p of E.points) p.visible = false; }, () => { for (const p of E.points) p.visible = true; }],
    'bỏ bóng đổ': [() => { E.sun.castShadow = false; }, () => { E.sun.castShadow = true; }],
  };
  for (let k = 0; k < 3; k++) for (const [n, [a, b]] of Object.entries(tests)) { a(); (res[n] ??= []).push(measure()); b(); }
  R.info.autoReset = false; R.info.reset(); R.shadowMap.needsUpdate = true; draw(); res.tris = [R.info.render.triangles / 1000]; res.calls = [R.info.render.calls];
  return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, +v.sort((a, b) => a - b)[v.length >> 1].toFixed(2)]));
});
console.log(process.argv[2] ?? 'bamboo', out);
await browser.close();
