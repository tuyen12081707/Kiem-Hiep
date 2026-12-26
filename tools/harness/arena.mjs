/** Sân tập: vào game từ bản lưu, tự bước mô phỏng, bấm phím thật. Trả về hàm chụp ảnh. Trong trang có `T`. */
import { OUT, state } from './browser.mjs';

export async function arena(page) {
  await state(page, 'title');
  await page.click('text=Tiếp Tục');
  await state(page, 'playing');
  await page.waitForTimeout(6500); // đợi biển tên khu vực tan để ảnh chụp thấy rõ chiêu
  await page.evaluate(() => {
    const g = __game, E = g.engine, cv = E.renderer.domElement;
    E.tick = (now) => { E.last = now; E.render(1 / 60); };
    const kd = (c) => (c === 'LMB' ? cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })) : window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })));
    const ku = (c) => (c === 'LMB' ? window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })) : window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })));
    const step = (n = 1) => { for (let i = 0; i < n; i++) { E.advance(1 / 60); g.frame(1 / 60, 1); } };
    const until = (f, max = 120) => { for (let i = 0; i < max; i++) { if (f()) return i; step(); } return -1; };
    const tap = (c) => { kd(c); ku(c); };
    const used = [];
    g.events.on('skill', (s) => used.push(s.name));
    const HELD = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
    /** Dựng lại sân tập: người chơi giữa bãi trùm đã dọn (phẳng, trống; đổi bằng `T.at`), bù nhìn cách `dist` mét phía trước. */
    const reset = (dist = 3, n = 1) => {
      HELD.forEach(ku);
      for (const e of [...g.enemies]) { e.clearWarnings(); e.dispose(); }
      g.enemies.length = 0;
      g.projectiles.clear(); g.skills.reset(); g.input.clear();
      const p = g.player, [x, z] = window.T.at;
      p.cancelAttack(); p.state = 'free'; p.stateT = 0; p.invuln = 0; p.dodgeCd = 0; p.vy = 0; p.sinceDodge = 9;
      p.velocity.set(0, 0);
      p.place(x, z, 0);
      p.hp = p.maxHp; p.mp = p.maxMp;
      g.cam.snap(p.pos.x, p.pos.y, p.pos.z, 0);
      const foes = [];
      for (let i = 0; i < n; i++) { const e = g.spawnEnemy('ironPalm', x + (i - (n - 1) / 2) * 1.8, z + dist); e.place(x + (i - (n - 1) / 2) * 1.8, z + dist, Math.PI); e.alerted = true; e.update = () => {}; foes.push(e); }
      step(30);
      p.mp = p.maxMp;
      used.length = 0;
      return foes;
    };
    /** Đặt thần thông vào ô 1 rồi bấm. Phím khác (KeyR, KeyH...) thì bấm thẳng. */
    const art = (id) => { if (/^(Key|Digit)/.test(id)) { tap(id); return; } g.player.carried = [id, null, null, null]; tap('Digit1'); };
    window.T = { at: [0, 80], g, kd, ku, tap, art, step, until, reset, used };
  });
  return async (name) => { await page.waitForTimeout(60); await page.screenshot({ path: `${OUT}/${name}.png` }); };
}
