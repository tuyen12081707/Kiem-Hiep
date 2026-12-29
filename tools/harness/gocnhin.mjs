/**
 * Góc nhìn thứ ba, đo bằng số: va chạm camera khi chạy hết màn, khóa mục tiêu mềm, tự về sau lưng, chuột và cảm ứng.
 * node tools/harness/gocnhin.mjs [chay|che|khoa|theo|chuot|cham|anh]. Số liệu ra gocnhin_<phần>.json, ảnh ra gn_*.png.
 * Mô phỏng tự bước từng 1/60 giây, không theo đồng hồ máy, nên chạy trên máy bận vẫn ra cùng một số.
 */
import { writeFileSync } from 'node:fs';
import { IMMORTAL, open, OUT, report, state } from './browser.mjs';

const only = process.argv[2], r = report('góc nhìn'), logs = [], STORY = 'mtrai msong mtuyet mcot msa mlo mloi mcung mhoang mtien'.split(' ');
const save = { ...IMMORTAL, realm: 6, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Xem Góc', loops: 1, trips: Object.fromEntries(STORY.map((k) => [k, 1])) };
const keep = (name, v) => writeFileSync(`${OUT}/gocnhin_${name}.json`, JSON.stringify(v, null, 1));

/** Đồ nghề trong trang: giữ nhịp, dắt nhân vật đi theo mặt bằng, chiếu lên màn hình. */
const LAB = () => {
  const g = __game, E = g.engine, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), V = g.player.pos.constructor, v = new V();
  const L = window.L = {
    g, wrap, draw: false,
    hold() { E.tick = () => { if (L.draw) { L.draw = false; E.render(0); } }; g.player.limitDamage = () => 0; g.encounters.update = () => {}; L.clear(); return true; },
    clear() { for (const e of g.enemies) e.dispose(); g.enemies.length = 0; g.lockTarget = null; },
    /** Một khung hình: mô phỏng rồi dựng khung, không vẽ. */
    step(f) { f?.(); E.advance(1 / 60); g.cam.trauma = 0; E.hooks.frame(1 / 60, 0); E.camera.updateMatrixWorld(); E.camera.matrixWorldInverse.copy(E.camera.matrixWorld).invert(); },
    /** Đẩy cần theo hướng của thế giới. */
    steer(h, sprint = false) { const a = wrap(h - g.cam.yaw); g.input.setStick(Math.cos(a), -Math.sin(a), sprint); },
    stop() { g.input.setStick(0, 0, false); },
    ndc(x, y, z) { v.set(x, y, z).project(E.camera); return [v.x, v.y, v.z]; },
    seen(p, h) { const c = L.ndc(p.x, p.y + h * 0.55, p.z); return Math.abs(c[0]) < 0.97 && Math.abs(c[1]) < 0.97 && c[2] < 1; },
    boom() { const c = E.camera.position, p = g.player.renderPos; return Math.hypot(c.x - p.x, c.y - p.y - 1.5, c.z - p.z); },
    /** Mặt lưới đất đang vẽ, đọc thẳng từ cảnh. Ở vách dựng đứng nó phình ra so với hàm độ cao. */
    land() {
      let m = null; E.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry.index && o.geometry.attributes.color && o.geometry.attributes.position.count > (m?.geometry.attributes.position.count ?? 4000)) m = o; });
      if (L.of === m) return; L.of = m; const p = m.geometry.attributes.position.array, w = p.findIndex((v, i) => i > 1 && i % 3 === 2 && v !== p[2]) / 3 | 0, h = p.length / 3 / w, x0 = p[0], z0 = p[2], dx = p[3] - x0, dz = p[w * 3 + 2] - z0;
      L.mesh = (x, z) => { const u = (x - x0) / dx, v = (z - z0) / dz, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -1e3; const a = u - i, b = v - j, k = (j * w + i) * 3 + 1, d = k + w * 3; return a + b <= 1 ? p[k] + (p[k + 3] - p[k]) * a + (p[d] - p[k]) * b : p[d + 3] + (p[d] - p[d + 3]) * (1 - a) + (p[k + 3] - p[d + 3]) * (1 - b); };
    },
    /** Mặt đất có che mất người chơi không. Máy đang ở trong lòng đất thì nhìn xuyên ra được vì mặt sau không vẽ, nên chỉ tính lúc tia đi từ ngoài vào. */
    veiled() { const c = E.camera.position, p = g.player.renderPos; let out = false; for (let i = 0; i < 60; i++) { const t = i / 60, x = c.x + (p.x - c.x) * t, z = c.z + (p.z - c.z) * t, y = c.y + (p.y + 1.3 - c.y) * t, u = y < L.mesh(x, z); if (u && out) return true; out = !u; } return false; },
    put(x, z, yaw) { g.player.place(x, z, yaw); g.player.interpolate(1, 0); g.cam.snap(g.player.pos.x, g.player.pos.y, g.player.pos.z, yaw); L.step(); },
  };
};
const enter = async (page, c) => {
  if (['bamboo', 'temple', 'huashan'].includes(c)) await page.evaluate((c) => __game.begin({ ...__game.input.loadProgress(), area: c, cleared: [] }), c); else await page.evaluate((c) => __game.openCave({ how: 'solo', c, g: 1 }, 'Xem Góc'), c);
  await state(page, 'playing'); await page.waitForTimeout(300); await page.evaluate(LAB); await page.evaluate(() => L.hold());
};
const start = async (o = {}) => { const x = await open({ width: 1280, height: 720, save, settings: { quality: 'low', picked: true }, ...o }); x.page.setDefaultTimeout(60000); await state(x.page, 'title'); return x; };
const shot = async (page, name) => { await page.evaluate(() => { L.draw = true; }); await page.waitForTimeout(250); await page.evaluate(() => { L.draw = true; }); await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}/gn_${name}.png` }); };
const done = async (x) => { logs.push(...x.logs); await x.browser.close(); };

/** Chạy hết các bãi của một màn, camera nhìn thẳng, nhìn chếch hai bên, và ngoái lại. */
const RUN = async (site) => {
  const { SITES } = await import('/src/core/sites.ts'), { g, wrap } = L, all = SITES[site].main, out = {};
  g.cam.follow = 0; L.land();
  for (const [name, side] of [['thẳng', () => 0], ['chếch', (t) => Math.sin(t * 0.7) * 1.3], ['ngoái', (t) => Math.PI * 0.8 + Math.sin(t * 0.5) * 0.5]]) {
    let yaw = Math.atan2(all[1].x - all[0].x, all[1].z - all[0].z), t = 0, last = null, top = 0, turns = 0, dir = 0, mark = 0, near = 99, squeeze = 0, veil = 0, n = 0, jolts = 0, py = 0, vy = 0, bump = 0, sum = 0, dip = 9, sunk = 0, buried = 0; const where = [], dark = [];
    L.put(all[0].x, all[0].z, yaw);
    for (const w of all.slice(1)) for (let k = 0; k < 900 && Math.hypot(w.x - g.player.pos.x, w.z - g.player.pos.z) > 1.2; k++) {
      const h = Math.atan2(w.x - g.player.pos.x, w.z - g.player.pos.z), d = wrap(h + side(t) - yaw); yaw += Math.sign(d) * Math.min(Math.abs(d), 1.8 / 60); t += 1 / 60;
      L.step(() => { g.cam.yaw = wrap(yaw); L.steer(h, true); if (k === 899) g.player.place(w.x, w.z, h); });
      const D = L.boom(), c = g.engine.camera.position, cy = c.y - g.player.renderPos.y; n++; sum += D; near = Math.min(near, D); const under = g.player.renderPos.y + 1.4 < L.mesh(g.player.renderPos.x, g.player.renderPos.z); if (under) buried++; else { const e = c.y - Math.max(g.collision.heightAt(c.x, c.z), L.mesh(c.x, c.z)); dip = Math.min(dip, e); if (e < 0) sunk++; }
      if (last !== null) { const s = D - last; if (Math.abs(s) > top) { top = Math.abs(s); where[0] = [+g.player.pos.x.toFixed(1), +g.player.pos.z.toFixed(1), +yaw.toFixed(2), +last.toFixed(2), +D.toFixed(2)]; } if (Math.abs(s) > 0.12) jolts++; bump = Math.max(bump, Math.abs(cy - py - vy)); vy = cy - py; }
      if (dir >= 0 && D < mark - 0.6) { dir = -1; turns++; mark = D; } else if (dir <= 0 && D > mark + 0.6) { dir = 1; turns++; mark = D; } else mark = dir >= 0 ? Math.max(mark, D) : Math.min(mark, D);
      if (D < g.cam.distance * 0.7) squeeze++; if (!under && L.veiled()) { veil++; if (veil % 6 === 1) dark.push([+g.player.pos.x.toFixed(1), +g.player.pos.z.toFixed(1), +yaw.toFixed(2), +D.toFixed(1), +g.cam.open?.toFixed(2)]); }
      last = D; py = cy;
    }
    out[name] = { giay: +t.toFixed(1), nhayLonNhat: +top.toFixed(3), khungGiat: jolts, lanThutRaVao: turns, ganNhat: +near.toFixed(2), trungBinh: +(sum / n).toFixed(2), biEp: +(squeeze / n * 100).toFixed(1), biChe: +(veil / n * 100).toFixed(1), giatDoc: +bump.toFixed(3), catDat: +dip.toFixed(2), trongDat: +(sunk / n * 100).toFixed(1), taiDau: where[0], daTrumDau: +(buried / n * 100).toFixed(1), choChe: dark.slice(0, 12) };
  }
  L.stop();
  return out;
};
async function chay() {
  const res = {}, all = [[['temple', 'tu'], ['huashan', 'hoa']], [['mcot', 'cot'], ['mcung', 'cung']]], one = process.argv[3];
  await Promise.all(all.map((l) => l.filter(([c]) => !one || c === one)).filter((l) => l.length).map(async (list) => {
    const x = await start(); for (const [c, s] of list) { await enter(x.page, c); res[c] = await x.page.evaluate(RUN, s); await x.page.evaluate(() => { delete __game.engine.tick; }); if (!c.startsWith('m')) continue; await x.page.evaluate(() => __game.toTitle()); await state(x.page, 'title'); } await done(x);
  }));
  keep('chay', res);
  for (const [c, m] of Object.entries(res)) for (const [k, v] of Object.entries(m)) r.check(v.nhayLonNhat <= 0.2 && v.trongDat < 2 && v.biChe < 4, `${c}, nhìn ${k}: khoảng cách không nhảy, không chui đất, đất không che người`, JSON.stringify(v));
}

/** Nhà cửa, cột, cầu có che mất người không: bắn tia từ máy quay tới ngực và đầu, bỏ qua những thứ tự mờ. Phần `chay` chỉ xét mặt đất. tuMo: số góc có vật chắn nhưng đã tự mờ; daTrum: đất đá trùm lên chính chỗ đứng, lỗi của cảnh nên không chấm; sat: vật dính sát người, trong khoảng một mét nên không mờ được. */
const VEIL = async (site) => {
  const T = await import('/node_modules/.vite/deps/three.js'), { SITES } = await import('/src/core/sites.ts'), { g, wrap } = L, S = site && SITES[site], cam = g.engine.camera, V = T.Vector3, rc = new T.Raycaster(), out = { mau: 0, che: 0, sat: 0, tuMo: 0, daTrum: 0, cho: {} }; L.land();
  const own = new Set(); g.player.rig.root.traverse((o) => own.add(o));
  const list = []; g.engine.scene.updateMatrixWorld(true); g.engine.scene.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || own.has(o)) return; for (let q = o; q; q = q.parent) if (!q.visible) return; const m = [o.material].flat()[0]; if (m.transparent || m.isShaderMaterial || m.isMeshDepthMaterial) return; list.push([o, m.customProgramCacheKey().includes('cut')]); });
  const look = (x, z, yaw) => {
    const c = cam.position.clone(), p = g.player.renderPos; if (p.y + 1.4 < L.mesh(p.x, p.z)) { out.daTrum++; return; }
    const hit = { hard: 0, soft: 0, fade: 0, who: null }; rc.camera = cam;
    for (const h of [1.05, 1.55]) {
      const to = new V(p.x, p.y + h, p.z), dir = to.sub(c), far = dir.length(); rc.set(c, dir.normalize()); rc.near = 0.1; rc.far = far - 0.45; let hard = null, soft = false, fade = false;
      for (const [o, cut] of list) { const q = rc.intersectObject(o, false)[0]; if (!q) continue; if (!cut) hard ??= [o, q]; else if (q.distance > far - 1.4) soft = true; else fade = true; }
      if (hard) { hit.hard++; hit.who = hard; } if (soft) hit.soft++; if (fade) hit.fade++;
    }
    out.mau++; if (hit.soft === 2) out.sat++; if (hit.fade === 2) out.tuMo++; if (hit.hard < 2) return; out.che++;
    const [o, q] = hit.who, k = `${o.name || o.geometry.name || o.geometry.type}/${o.isInstancedMesh ? o.count : 1}/${o.geometry.attributes.position.count}/${o.material.color?.getHexString?.()}`, e = (out.cho[k] ??= { lan: 0, vd: [] }); e.lan++; if (e.vd.length < 4) e.vd.push([+x.toFixed(1), +z.toFixed(1), +yaw.toFixed(2), +(c.distanceTo(p)).toFixed(1), q.point.toArray().map((v) => +v.toFixed(1))]);
  };
  g.cam.follow = 0;
  // Đứng ở từng nút và giữa các nút, nhìn đủ tám hướng. Cả nhánh phụ, vì nhà nằm nhiều ở đó
  const spots = []; if (!S) { const o = g.world.area.spawn; for (let x = -72; x <= 72; x += 5) for (let z = -72; z <= 72; z += 5) { g.player.place(o.x + x, o.z + z, 0); if (Math.hypot(g.player.pos.x - o.x - x, g.player.pos.z - o.z - z) < 0.3 && g.collision.boundaryDistance(o.x + x, o.z + z) < -0.4) spots.push([o.x + x, o.z + z]); } }
  else for (const all of [S.main, ...S.sides.map((e) => [S.main[e.from], ...e.nodes])]) all.forEach((n, i) => { spots.push([n.x, n.z]); const m = all[i + 1]; if (m) for (const t of [0.33, 0.67]) spots.push([n.x + (m.x - n.x) * t, n.z + (m.z - n.z) * t]); if (n.r > 6) for (let a = 0; a < 6; a++) spots.push([n.x + Math.sin(a * 1.047) * (n.r - 1.6), n.z + Math.cos(a * 1.047) * (n.r - 1.6)]); });
  for (const [x, z] of spots) for (let a = 0; a < 8; a++) { const yaw = a * Math.PI / 4; L.put(x, z, yaw); for (let i = 0; i < 24; i++) L.step(() => { g.cam.yaw = wrap(yaw); }); look(g.player.pos.x, g.player.pos.z, yaw); }
  out.phanTram = +(out.che / out.mau * 100).toFixed(2); out.satPhanTram = +(out.sat / out.mau * 100).toFixed(2); return out;
};
const PLACES = [['bamboo', 'truc'], ['temple', 'tu'], ['huashan', 'hoa'], ['mtrai', 'trai'], ['msong', 'song'], ['mtuyet', 'tuyet'], ['mcot', 'cot'], ['msa', 'sa'], ['mlo', 'lo'], ['mloi', 'loi'], ['mcung', 'cung'], ['mhoang', 'hoang'], ['mtien', 'tien'], ['town', null], ['home', null]];
async function che() {
  const res = {}, one = process.argv[3]?.split(','), list = PLACES.filter(([c]) => !one || one.includes(c));
  await Promise.all([0, 1].map(async (k) => {
    const mine = list.filter((_, i) => i % 2 === k); if (!mine.length) return; const x = await start();
    for (const [c, s] of mine) { await enter(x.page, s ? c : 'temple'); if (!s) await x.page.evaluate((c) => { __game.world.load(c); }, c); res[c] = await x.page.evaluate(VEIL, s); await x.page.evaluate(() => { delete __game.engine.tick; __game.toTitle(); }); await state(x.page, 'title'); }
    await done(x);
  }));
  keep('che', res);
  for (const [c, v] of Object.entries(res)) r.check(v.phanTram < 1, `${c}: nhà cửa, cột, cầu không che mất người`, JSON.stringify(v));
}

/** Dựng địch đứng theo kịch bản rồi đo camera khi khóa. */
const LOCK = async () => {
  const { SITES } = await import('/src/core/sites.ts'), { g, wrap } = L, end = SITES.hoa.main.at(-1), out = {};
  const foe = (x, z) => { const e = g.spawnEnemy('swordsman', x, z); e.alert(); e.update = () => {}; e.poseRig = () => {}; return e; };
  const at = (e, a, d) => { const p = g.player.pos, y = e.yaw; e.place(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, y); };
  const trial = (name, sec, move, act) => {
    let was = g.cam.yaw, w0 = 0, peak = 0, jerk = 0, both = 0, off = 0, n = 0, dMin = 99, dMax = 0; const ws = [];
    for (let i = 0; i < sec * 60; i++) { const t = i / 60; L.step(() => { move?.(t, i); act?.(t, i); }); const w = wrap(g.cam.yaw - was) * 60; was = g.cam.yaw; peak = Math.max(peak, Math.abs(w)); jerk = Math.max(jerk, Math.abs(w - w0)); w0 = w; ws.push(Math.abs(w)); const e = g.lockTarget; n++; if (L.seen(g.player.renderPos, 1.8) && e && L.seen(e.renderPos, e.height)) both++; if (e) { off += Math.abs(wrap(g.player.yawTo(e.pos) - g.cam.yaw)); const d = g.player.distTo(e.pos); dMin = Math.min(dMin, d); dMax = Math.max(dMax, d); } }
    ws.sort((a, b) => a - b); out[name] = { gocMax: +peak.toFixed(2), goc95: +ws[Math.floor(ws.length * 0.95)].toFixed(2), giatMax: +jerk.toFixed(2), caHai: +(both / n * 100).toFixed(1), lechTB: +(off / n).toFixed(2), cach: [+dMin.toFixed(1), +dMax.toFixed(1)] };
  };
  const reset = (n = 1) => { L.clear(); L.stop(); L.put(end.x, end.z, 0); const l = Array.from({ length: n }, () => foe(end.x, end.z + 5)); g.lockTarget = l[0]; return l; };
  { const [e] = reset(); at(e, 0, 2.2); trial('vòng sát 2,2 m', 6, (t) => at(e, t * 2.5, 2.2)); }
  { const [e] = reset(); trial('vòng xa 5,5 m', 7, (t) => at(e, t * 1.2, 5.5)); }
  for (const [name, d, r] of [['giữ D vòng quanh địch đứng yên 3 m', 3, 1], ['giữ D vòng quanh địch đứng yên 6 m', 6, 1]]) { const [e] = reset(); const x = g.player.pos.x, z = g.player.pos.z + d; e.place(x, z, Math.PI); trial(name, 5, () => { e.place(x, z, e.yaw); g.input.setStick(0, r, false); }); L.stop(); }
  { const [e] = reset(); let i = 7; trial('lao xuyên ra sau lưng rồi quay lại', 7, (t) => { const k = t % 3.5, a = Math.floor(t / 3.5) % 2 ? -1 : 1; i = k < 0.6 ? 7 : k < 1.5 ? 7 - (k - 0.6) * 15 : -6.5; const d = i * a; at(e, d >= 0 ? 0.04 : Math.PI + 0.04, Math.max(0.75, Math.abs(d))); }); }
  { const [e] = reset(); let s = 1; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; let a = 0; trial('địch dính sát người 0,9 m, chập chờn', 5, () => { a += (rnd() - 0.5) * 0.9; at(e, a, 0.9); }); }
  { const [e, f] = reset(2); trial('đổi mục tiêu lệch 150 độ', 3, (t) => { at(e, 0, 6); at(f, 2.6, 6); }, (t, i) => { if (i === 30) g.lockTarget = f; }); }
  { const [e] = reset(); at(e, 0, 4); trial('địch đứng yên', 1.5, () => at(e, 0, 4)); let top = 0, back = -1; for (let i = 0; i < 300; i++) { L.step(() => { if (i < 30) g.input.addLook(-1.2 / 0.0023 / 30, 0); at(e, 0, 4); }); const o = Math.abs(wrap(g.cam.yaw)); top = Math.max(top, o); if (i > 30 && back < 0 && o < 0.25) back = (i - 30) / 60; } out['tự nhìn quanh khi khóa'] = { xoayDuoc: +top.toFixed(2), veLaiSau: +back.toFixed(2) }; }
  // Đánh thật: Boss thật, tay lái tự động, camera khóa
  L.clear(); L.put(end.x, end.z - 6, 0); const b = g.spawnEnemy('bloodSwordLord', end.x, end.z + 4); b.alert(); g.lockTarget = b; g.player.hp = g.player.maxHp; const auto = g.auto; auto.toggle(true); let s = 7; const R = Math.random; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  trial('đánh trùm thật 40 giây', 40, () => { b.hp = b.maxHp; g.player.hp = g.player.maxHp; if (!g.lockTarget) g.lockTarget = b; }); Math.random = R; auto.toggle(false); L.clear();
  return out;
};
async function khoa() {
  const x = await start(); await enter(x.page, 'huashan'); const m = await x.page.evaluate(LOCK); keep('khoa', m); await done(x);
  for (const [k, v] of Object.entries(m)) if (v.gocMax !== undefined) r.check(v.gocMax <= 3.4 && v.giatMax <= 0.9 && v.caHai >= 97, `khóa, ${k}: không quay giật, cả hai trong khung`, JSON.stringify(v)); else r.check(v.xoayDuoc > 0.9 && v.veLaiSau > 0.4 && v.veLaiSau < 2.6, 'khóa vẫn nhìn quanh được, buông ra thì về lại', JSON.stringify(v));
}

/** Chạy mà không xoay camera: bao lâu camera về sau lưng, và giữ một phím thì đường cong ra sao. */
const FOLLOW = async () => {
  const { SITES } = await import('/src/core/sites.ts'), { g, wrap } = L, end = SITES.hoa.main.at(-1), out = {}, deg = (a) => +(a * 57.3).toFixed(0);
  const home = () => { L.clear(); L.stop(); L.put(end.x, end.z - 9, 0); for (let i = 0; i < 90; i++) L.step(); };
  // Giữ hướng của thế giới: chạy thẳng 3 giây (kéo người về chỗ cũ để khỏi đụng biên) rồi rẽ phải 90 độ
  home(); const far = () => { if (Math.hypot(g.player.pos.x - end.x, g.player.pos.z - end.z) > 14) { const dx = end.x - g.player.pos.x, dz = end.z - g.player.pos.z; for (const p of [g.player.pos, g.player.prev, g.player.renderPos, g.cam.focus]) { p.x += dx; p.z += dz; } } };
  for (let i = 0; i < 180; i++) L.step(() => { far(); L.steer(0); }); let to45 = -1, to15 = -1, w = 0, was = g.cam.yaw;
  for (let i = 0; i < 480; i++) { L.step(() => { far(); L.steer(-Math.PI / 2); }); const o = Math.abs(wrap(-Math.PI / 2 - g.cam.yaw)); w = Math.max(w, Math.abs(wrap(g.cam.yaw - was)) * 60); was = g.cam.yaw; if (to45 < 0 && o < 0.79) to45 = i / 60; if (to15 < 0 && o < 0.262) to15 = i / 60; }
  out.re90 = { toi45: +to45.toFixed(2), toi15: +to15.toFixed(2), gocMax: +w.toFixed(2) };
  // Giữ nguyên phím: 2 giây, camera xoay bao nhiêu và đường đi lệch bao xa so với đi thẳng
  for (const [name, f, r] of [['D', 0, 1], ['W+D', 0.707, 0.707], ['S', -1, 0], ['S+D', -0.707, 0.707], ['W', 1, 0]]) {
    home(); for (let i = 0; i < 60; i++) L.step(() => g.input.setStick(1, 0, false)); const y0 = g.cam.yaw, p0 = g.player.pos.clone();
    for (let i = 0; i < 120; i++) L.step(() => g.input.setStick(f, r, false)); const h = y0 + Math.atan2(-r, f), d = g.player.pos.clone().sub(p0), side = d.x * Math.cos(h) - d.z * Math.sin(h);
    out[`giữ ${name} 2 giây`] = { xoay: deg(wrap(g.cam.yaw - y0)), lechNgang: +side.toFixed(2), di: +Math.hypot(d.x, d.z).toFixed(1) };
  }
  // Vừa xoay camera xong thì không được giành lái
  home(); for (let i = 0; i < 60; i++) L.step(() => g.input.setStick(0, 1, false)); for (let i = 0; i < 20; i++) L.step(() => { g.input.addLook(-20, 0); g.input.setStick(0, 1, false); }); for (let i = 0; i < 4; i++) L.step(); const y1 = g.cam.yaw; for (let i = 0; i < 36; i++) L.step(() => g.input.setStick(0, 1, false)); out.vuaXoay = { giuDuoc06s: deg(wrap(g.cam.yaw - y1)) };
  // Tab khi không có ai để khóa
  home(); g.player.yaw = 2.6; let top = 0, last = g.cam.yaw, took = -1; for (let i = 0; i < 120; i++) { L.step(() => { if (i === 0) g.input.press('lock'); }); top = Math.max(top, Math.abs(wrap(g.cam.yaw - last)) * 60); last = g.cam.yaw; if (took < 0 && Math.abs(wrap(2.6 - g.cam.yaw)) < 0.05) took = (i + 1) / 60; } out.tab = { gocMax: +top.toFixed(1), xongSau: +took.toFixed(2) };
  // Nhảy và lướt: khung hình có nhấp nhô không
  const bob = (act) => { home(); let lo = 9, hi = -9, l2 = null, v = 0; for (let i = 0; i < 110; i++) { L.step(() => { L.steer(0); act(i); }); const y = g.engine.camera.position.y; lo = Math.min(lo, y); hi = Math.max(hi, y); if (l2 !== null) v = Math.max(v, Math.abs(y - l2) * 60); l2 = y; } return { bienDo: +(hi - lo).toFixed(2), nhanhNhat: +v.toFixed(2) }; };
  out.nhay = bob((i) => { if (i === 20) g.input.press('jump'); }); out.nhayDoi = bob((i) => { if (i === 20 || i === 40) g.input.press('jump'); });
  return out;
};
async function theo() {
  const res = {}; await Promise.all([['máy tính', {}], ['điện thoại', { width: 844, height: 390, dpr: 2, touch: true }]].map(async ([k, o]) => { const x = await start(o); await enter(x.page, 'huashan'); res[k] = await x.page.evaluate(FOLLOW); await done(x); })); keep('theo', res);
  for (const [k, v] of Object.entries(res)) {
    r.check(v.re90.toi15 > 0.8 && v.re90.toi15 < 3.6 && v.re90.gocMax < 1.6, `${k}: rẽ ngang thì camera tự về sau lưng, êm`, JSON.stringify(v.re90));
    r.check(Math.abs(v['giữ S 2 giây'].xoay) <= 2 && Math.abs(v['giữ S+D 2 giây'].xoay) <= 12 && Math.abs(v['giữ W 2 giây'].xoay) <= 2, `${k}: chạy lùi hoặc chạy thẳng thì camera đứng yên`, JSON.stringify([v['giữ S 2 giây'], v['giữ S+D 2 giây'], v['giữ W 2 giây']]));
    r.check(Math.abs(v['giữ D 2 giây'].xoay) >= 25 && Math.abs(v['giữ D 2 giây'].xoay) <= 75, `${k}: giữ phím sang ngang vẫn đi được theo ý`, JSON.stringify([v['giữ D 2 giây'], v['giữ W+D 2 giây']]));
    r.check(Math.abs(v.vuaXoay.giuDuoc06s) <= 6, `${k}: vừa tự xoay thì không bị giành lái`, JSON.stringify(v.vuaXoay));
    r.check(v.tab.gocMax < 14 && v.tab.xongSau > 0.2 && v.tab.xongSau < 0.9, `${k}: về sau lưng êm, không nhảy`, JSON.stringify(v.tab));
    r.check(v.nhay.bienDo < 1, `${k}: nhảy không làm hình nhấp nhô`, JSON.stringify([v.nhay, v.nhayDoi]));
  }
}

/** Chuột thật: khóa con trỏ, bị từ chối khóa, độ trễ và tỷ lệ dọc ngang. */
async function chuot() {
  const m = {}, yaw = (p) => p.evaluate(() => [__game.cam.yaw, __game.cam.pitch]), diff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  { const x = await start(), { page } = x; await enter(page, 'huashan');
    m.tre = await page.evaluate(() => { const { g } = L, y0 = g.cam.yaw; g.input.addLook(200, 0); const l = []; for (let i = 0; i < 8; i++) { L.step(); l.push(+((y0 - g.cam.yaw) / (200 * 0.0023)).toFixed(2)); } const p0 = g.cam.pitch; g.input.addLook(0, 200); for (let i = 0; i < 12; i++) L.step(); return { theoKhung: l, docSoVoiNgang: +((g.cam.pitch - p0) / (200 * 0.0023)).toFixed(2) }; });
    await page.evaluate(() => { delete __game.engine.tick; }); await done(x); }
  { const x = await open({ save, settings: { quality: 'low', picked: true } }), { page } = x; await state(page, 'title'); await page.evaluate(() => __game.begin({ ...__game.input.loadProgress(), area: 'huashan', cleared: [] })); await state(page, 'playing'); await page.evaluate(() => { __game.input.releaseLock(); }); await page.waitForTimeout(400); await page.evaluate(() => { if (__game.state === 'paused') __game.play?.(); const c = __game.engine.renderer.domElement; c.requestPointerLock = () => Promise.reject(new Error('không cho')); __game.input.active = true; }); await page.waitForTimeout(200);
    await page.mouse.move(500, 400); await page.waitForTimeout(100); const a = await yaw(page); await page.mouse.move(800, 420, { steps: 10 }); await page.waitForTimeout(250); const b = await yaw(page); m.diKhongKhoa = +diff(a[0], b[0]).toFixed(3);
    for (const button of ['right', 'left']) { await page.mouse.move(500, 400); await page.waitForTimeout(100); const c = await yaw(page); await page.mouse.down({ button }); await page.mouse.move(800, 400, { steps: 10 }); await page.waitForTimeout(150); await page.mouse.up({ button }); const d = await yaw(page); m[`keo_${button}`] = +diff(c[0], d[0]).toFixed(3); await page.waitForTimeout(500); }
    m.trangThai = await page.evaluate(() => [__game.state, __game.input.locked]); await done(x); }
  // Con trỏ khóa thật: treo máy thả chuột ra, cầm lái lại hay tắt treo máy thì rê chuột phải xoay được ngay; bị từ chối một lần thì phím kế tiếp khóa lại
  { const x = await start(), { page } = x; await page.evaluate(() => __game.begin({ ...__game.input.loadProgress(), area: 'huashan', cleared: [] })); await state(page, 'playing'); await page.evaluate(() => { const g = __game; for (const e of g.enemies) e.dispose(); g.enemies.length = 0; g.encounters.update = () => {}; g.cam.follow = 0; g.auto.travel = () => {}; }); await page.mouse.click(500, 400); await page.waitForTimeout(400);
    const locked = () => page.evaluate(() => __game.input.locked), swipe = async () => { await page.mouse.move(400, 300); await page.waitForTimeout(150); const a = await yaw(page); await page.mouse.move(600, 300, { steps: 8 }); await page.waitForTimeout(250); return +diff(a[0], (await yaw(page))[0]).toFixed(2); }, t = (m.treo = { khoa: await locked() });
    await page.keyboard.press('KeyZ'); await page.waitForTimeout(400); t.thaChuot = !(await locked()); t.reKhiTreo = await swipe(); await page.keyboard.down('KeyW'); t.reKhiCamLai = await swipe(); await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyZ'); await page.waitForTimeout(500); t.tatTreo = [await locked(), await swipe()];
    await page.evaluate(() => { const i = __game.input, c = i.canvas, ask = c.requestPointerLock.bind(c); let n = 0; i.releaseLock(); c.requestPointerLock = () => (n++ ? ask() : Promise.reject(new Error('vừa bấm Esc'))); i.requestLock(); }); await page.waitForTimeout(300); t.biTuChoi = !(await locked()); await page.keyboard.press('KeyD'); await page.waitForTimeout(400); t.phimKeTiep = [await locked(), await swipe()]; await done(x); }
  keep('chuot', m);
  r.check(m.tre.theoKhung[0] >= 0.55 && m.tre.theoKhung[2] >= 0.93, 'chuột làm mượt rất nhẹ, trễ không quá hai khung', JSON.stringify(m.tre)); r.check(m.tre.docSoVoiNgang < 0.8, 'dọc nhẹ hơn ngang', String(m.tre.docSoVoiNgang));
  r.check(m.treo.khoa && m.treo.thaChuot && Math.abs(m.treo.reKhiTreo) < 0.02 && Math.abs(m.treo.reKhiCamLai) > 0.3 && m.treo.tatTreo[0] && Math.abs(m.treo.tatTreo[1]) > 0.3, 'treo máy thả chuột, cầm lái lại hay tắt treo máy là rê chuột xoay được ngay', JSON.stringify(m.treo)); r.check(m.treo.biTuChoi && m.treo.phimKeTiep[0] && Math.abs(m.treo.phimKeTiep[1]) > 0.3, 'bị từ chối khóa một lần thì phím kế tiếp khóa lại, khỏi phải nhấp', JSON.stringify(m.treo.phimKeTiep));
  r.check(Math.abs(m.diKhongKhoa) < 0.01, 'chưa khóa con trỏ thì rê chuột không quay camera', String(m.diKhongKhoa)); r.check(Math.abs(m.keo_right) > 0.4 && Math.abs(m.keo_left) > 0.4, 'bị từ chối khóa vẫn kéo chuột để xoay được', JSON.stringify([m.keo_right, m.keo_left, m.trangThai]));
}

/** Ngón tay thật qua CDP. */
async function cham() {
  const m = {};
  for (const [w, h] of [[844, 390], [1180, 820]]) {
    const x = await open({ width: w, height: h, dpr: 2, touch: true, save }), { page } = x; await state(page, 'title'); await page.tap('text=Tiếp Tục'); await state(page, 'playing'); await page.waitForTimeout(700); await page.evaluate(() => { const g = __game; for (const e of g.enemies) e.dispose(); g.enemies.length = 0; g.encounters.update = () => {}; });
    const c = await page.context().newCDPSession(page), send = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] }), yaw = () => page.evaluate(() => [__game.cam.yaw, __game.cam.pitch]), diff = (a, b) => +(Math.atan2(Math.sin(b - a), Math.cos(b - a)) * 57.3).toFixed(1);
    const X = w * 0.5, Y = h * 0.3, res = m[`${w}×${h}`] = {};
    // Vuốt chậm một phần tư màn rồi giữ yên: không được có quán tính
    let a = await yaw(); await send('touchStart', X, Y); for (let i = 1; i <= 20; i++) { await send('touchMove', X + w * 0.25 * i / 20, Y); await page.waitForTimeout(16); } await page.waitForTimeout(220); let b = await yaw(); await send('touchEnd'); await page.waitForTimeout(400); let d = await yaw(); res.motPhanTuMan = diff(a[0], b[0]); res.giuYenRoiNhac = diff(b[0], d[0]);
    // Vẩy: nhấc tay lúc ngón đang chạy. Trang tự ghi góc đúng lúc nhấc, vì hỏi từ ngoài mất vài chục mili giây và làm ngón tay thành ra đã dừng. Máy đang bận nặng thì thao tác giả lập bị giãn ra thành vuốt chậm, nên được thử lại vài lần
    await page.evaluate(() => addEventListener('pointerup', () => { window.upYaw = [__game.cam.yaw]; }, true)); for (let k = 0; k < 4 && !(Math.abs(res.quanTinh) > 2); k++) { await send('touchStart', X, Y); for (let i = 1; i <= 8; i++) { await send('touchMove', X + 28 * i, Y); if (i < 8) await page.waitForTimeout(12); } await send('touchEnd'); await page.waitForTimeout(600); a = await page.evaluate(() => window.upYaw); b = await yaw(); res.quanTinh = diff(a[0], b[0]); }
    // Chạm đúp chỗ trống
    for (let k = 0; k < 4 && !(res.chamDup < 0.1); k++) { await page.evaluate(() => { __game.player.yaw = __game.cam.yaw + 2; }); await page.waitForTimeout(900); for (let i = 0; i < 2; i++) { await send('touchStart', X, Y); await page.waitForTimeout(40); await send('touchEnd'); await page.waitForTimeout(90); } await page.waitForTimeout(1000); res.chamDup = await page.evaluate(() => +Math.abs(Math.atan2(Math.sin(__game.player.yaw - __game.cam.yaw), Math.cos(__game.player.yaw - __game.cam.yaw))).toFixed(2)); }
    await done(x);
  }
  keep('cham', m);
  for (const [k, v] of Object.entries(m)) { r.check(Math.abs(v.motPhanTuMan) > 78 && Math.abs(v.motPhanTuMan) < 102, `${k}: vuốt nửa màn quay khoảng 180 độ`, JSON.stringify(v)); r.check(Math.abs(v.giuYenRoiNhac) < 1.5 && Math.abs(v.quanTinh) > 2 && Math.abs(v.quanTinh) < 40, `${k}: nhấc ngón lúc đang vuốt thì trôi thêm một chút, giữ yên thì dừng ngay`, `${v.quanTinh}, ${v.giuYenRoiNhac}`); r.check(v.chamDup < 0.1, `${k}: chạm đúp thì camera về sau lưng`, String(v.chamDup)); }
}

/** Ảnh ở vài chỗ hẹp để nhìn bằng mắt. */
const SPOTS = [['temple', 0, -103.2, 1.2, 'cot_cong'], ['temple', 14.5, 87, -1.2, 'tuong'], ['temple', -32, -38, 2.9, 'dinh_nhanh'], ['temple', 0, -70, 3.1, 'nhin_nguoc_doc'], ['huashan', 0, 47.4, 1.25, 'cot_cong'], ['huashan', 13, -71, 0.2, 'len_doc'], ['huashan', 10, -76, -2.9, 'xuong_doc'], ['mcot', -1.1, -32.3, 1.3, 'mep_vach'], ['mcot', 26, -56, -1.4, 'lung_vach'], ['mcot', 8, -41, 0.7, 'khe'], ['mcung', 0, -101.6, 1.3, 'cot_cong'], ['mcung', -33, -20, 1.9, 'lung_vach'], ['mhoang', 28, -4, -2.2, 'lung_vach'], ['mhoang', -8, -45, 2.36, 'nam_co_thu'], ['mcung', 0, -55.5, 1.4, 'vom_thanh'], ['mcung', 0, -53, 0, 'qua_vom'], ['mtuyet', 0, -100, -1.3, 'vom_thanh'], ['mtuyet', 0, -97, 0.1, 'qua_vom'], ['msa', 0, 46.5, 1.2, 'vom_thanh'], ['mlo', 2, 40.5, -1.4, 'vom_thanh'], ['temple', 0, 98.4, 0.79, 'cong_ra']];
async function anh() {
  const only = process.argv[3]?.split(',');
  await Promise.all([['temple', 'huashan'], ['mcot', 'mcung', 'mhoang', 'mtuyet', 'msa', 'mlo']].map(async (list) => {
    const x = await start({ settings: { quality: 'medium', picked: true } }); for (const c of list) { if (only && !only.includes(c)) continue; await enter(x.page, c); for (const [, px, pz, yaw, n] of SPOTS.filter((s) => s[0] === c)) { const d = await x.page.evaluate(([px, pz, yaw]) => { L.put(px, pz, yaw); for (let i = 0; i < 90; i++) L.step(() => { L.g.cam.yaw = yaw; }); return +L.boom().toFixed(2); }, [px, pz, yaw]); await shot(x.page, `${c}_${n}`); console.log(`  ảnh gn_${c}_${n}.png, camera cách ${d} m`); } await x.page.evaluate(() => { delete __game.engine.tick; __game.toTitle(); }); await state(x.page, 'title'); } await done(x);
  }));
}
const parts = { chay, che, khoa, theo, chuot, cham, anh };
if (only && !parts[only]) throw new Error(`không có phần ${only}`);
if (only) await parts[only](); else { await chay(); await che(); await khoa(); await Promise.all([theo(), chuot()]); await cham(); }
r.end(logs);
process.exit();
