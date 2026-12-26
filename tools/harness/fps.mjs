/** Nhịp khung hình và độ trễ phím khi đánh thật (không tua), chất lượng cao, 1080p. Chạy một mình vì các bài khác sẽ giành GPU. */
import { IMMORTAL, open, report, state } from './browser.mjs';

// Mặc định màn 1080p; `node fps.mjs retina` đo màn MacBook mật độ điểm ảnh gấp đôi
// `node fps.mjs mtien` đo một màn hành trình. NV=12: đo bằng nhân vật số 12 (mỗi binh khí một bộ hiệu ứng)
const arg = process.argv[2] ?? '', retina = arg === 'retina', story = /^m[a-z]+$/.test(arg) ? arg : '', r = report(retina ? 'mượt retina' : `mượt 1080p${story && ` ${story}`}`), all = 'mtrai msong mtuyet mcot msa mlo mloi mcung mhoang mtien'.split(' ');
const { browser, page, logs } = await open({ save: story ? { ...IMMORTAL, path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Đo Nhịp', loops: 1, trips: Object.fromEntries(all.map((k) => [k, 1])) } : { ...IMMORTAL, ...(process.env.NV ? { avatar: { hero: Number(process.env.NV), outfit: 0 } } : {}) }, ...(retina ? { width: 1710, height: 1112, dpr: 2 } : { width: 1920, height: 1080 }) });
await state(page, 'title');
if (story) await page.evaluate((c) => __game.stage(c), story); else await page.click('text=Tiếp Tục');
await state(page, 'playing');
await page.waitForTimeout(1500);
const m = await page.evaluate(async () => {
  const g = __game, p = g.player, cv = g.engine.renderer.domElement, dt = [], lat = [];
  const key = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })), tap = (c) => { key('keydown', c); key('keyup', c); };
  const raf = () => new Promise(requestAnimationFrame);
  for (const [k, x, z] of [['bandit', -2, 4], ['bandit', 2, 4], ['assassin', 0, 7]]) { const e = g.spawnEnemy(k, p.pos.x + x, p.pos.z + z); e.place(p.pos.x + x, p.pos.z + z, Math.PI); e.maxHp = e.hp = 99999; }
  for (let i = 0; i < 30; i++) await raf();
  let last = await raf(), n = 0, acts = [], programs = g.engine.renderer.info.programs.length;
  const slow = [], start = last;
  g.events.on('skill', (s) => acts.push(s.name));
  const seen = (q) => { const now = g.engine.renderer.info.programs.length; if (q - last > 40) slow.push(`${((q - start) / 1000).toFixed(1)}s ${Math.round(q - last)}ms nấc ${g.engine.loadStep}${now !== programs ? ` +${now - programs} shader` : ''} ${acts.slice(-1)[0] ?? ''}`); programs = now; };
  const end = last + 14000;
  while (last < end) {
    p.hp = p.maxHp; p.mp = p.maxMp;
    if (n % 25 === 0) cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    if (n % 140 === 60) { key('keydown', 'KeyS'); tap('KeyQ'); }
    if (n % 140 === 64) key('keyup', 'KeyS');
    if (n % 280 === 100) tap('KeyR');
    if (n % 95 === 40) tap('KeyE');
    if (n % 25 === 20) window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
    // Lần lượt mọi thần thông để bắt chỗ giật do dựng hiệu ứng lần đầu
    if (n % 95 === 80) { const p = __game.player, l = ['talisman', 'thunder', 'array', 'dharma', 'palm', 'domain'].filter((id) => p.skills.has(id)); if (l.length) { p.carried = [l[Math.floor(n / 95) % l.length], null, null, null]; tap('Digit1'); } }
    if (n === 700) { key('keydown', 'KeyS'); tap('KeyR'); key('keyup', 'KeyS'); }
    if (n % 40 === 15 && p.grounded && p.hurtT <= 0 && p.brokenT <= 0 && p.state !== 'cast' && p.attack?.phase !== 'active') {
      const t = performance.now(); tap('Space');
      for (let i = 0; i < 12 && !(p.vy > 1); i++) { const q = await raf(); seen(q); dt.push(q - last); last = q; n++; }
      if (p.vy > 1) lat.push(performance.now() - t);
    }
    const t = await raf(); seen(t); dt.push(t - last); last = t; n++;
  }
  const s = dt.sort((a, b) => a - b), l = lat.sort((a, b) => a - b), q = (a, k) => +(a[Math.floor((a.length - 1) * k)] ?? -1).toFixed(1);
  return { slow, px: +(g.engine.renderer.domElement.width * g.engine.renderer.domElement.height / 1e6).toFixed(1), step: g.engine.loadStep, fps: Math.round(1000 * s.length / s.reduce((a, b) => a + b, 0)), p95: q(s, 0.95), p99: q(s, 0.99), worst: q(s, 1), latency: { n: l.length, p50: q(l, 0.5), worst: q(l, 1) } };
});
r.check(m.fps >= 55 && m.p95 <= 20, 'giữ khoảng 60 khung hình mỗi giây', `${m.fps} fps, p95 ${m.p95}ms, p99 ${m.p99}ms, tệ nhất ${m.worst}ms, nấc hạ tải ${m.step}, ${m.px} triệu điểm ảnh${m.slow.length ? `; khung giật: ${m.slow.join(' | ')}` : ''}`);
r.check(m.latency.n >= 3 && m.latency.p50 <= 34, 'phím nhảy có tác dụng trong 2 khung hình', `giữa ${m.latency.p50}ms, tệ nhất ${m.latency.worst}ms, ${m.latency.n} lần đo`);
r.end(logs);
await browser.close();
