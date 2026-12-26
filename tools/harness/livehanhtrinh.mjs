/** Bản đã deploy: Tiếp Tục vào màn 4, và nhận việc của Trần Lão Tiều. HARNESS_URL là địa chỉ trang. Chơi ngoại tuyến nên không để lại sổ thử. */
import { IMMORTAL, open, OUT, report, SAVE } from './browser.mjs';
const r = report('Hành trình trên trang thật'), logs = [], base = { path: 'kiem', roots: { els: ['kim'], odd: null }, talents: [], pills: 0, seed: 7, name: 'Thử Hành Trình' };
const see = (p, re, t = 40000) => p.waitForFunction((s) => new RegExp(s).test(document.body.innerText), re, { timeout: t, polling: 100 }).then(() => true, () => false);
await Promise.all([async () => {
  const x = await open({ save: { ...IMMORTAL, ...base, loops: 1 } }), p = x.page; r.check(await see(p, 'Màn 4: Hắc Phong Trại'), 'Tiếp Tục ghi màn 4'); await p.click('.menu >> text=/^Tiếp Tục/'); r.check(await see(p, 'Hắc Phong Trại, trận 1'), 'vào được màn 4'); await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}/live_man4.png` }); logs.push(...x.logs); await x.browser.close();
}, async () => {
  const x = await open({ save: { ...SAVE, ...base, realm: 0, cleared: [], skills: ['combo'] } }), p = x.page; await see(p, 'Tiếp Tục'); await p.click('.menu >> text=/^Tiếp Tục/'); r.check(await see(p, 'Trần Lão Tiều'), 'Trần Lão Tiều có mặt'); await p.waitForTimeout(1200);
  // Lái theo bảng tên trên đầu: lệch trái thì sang trái, lệch phải thì sang phải
  const look = () => p.evaluate(() => { const t = document.querySelector('.soul.npc'), m = /translate\(([\d.-]+)px/.exec(t?.style.transform ?? ''); return { near: /Nói chuyện/.test(document.querySelector('.hud')?.innerText ?? ''), dx: m && !t.classList.contains('hidden') ? Number(m[1]) - innerWidth / 2 : 0 }; });
  let q = await look(); for (let i = 0; i < 40 && !q.near; i++) { const side = q.dx < -50 ? 'KeyA' : q.dx > 50 ? 'KeyD' : null; if (side) await p.keyboard.down(side); await p.keyboard.down('KeyW'); await p.waitForTimeout(120); await p.keyboard.up('KeyW'); if (side) await p.keyboard.up(side); q = await look(); }
  await p.keyboard.press('KeyF'); r.check(await see(p, 'Nhận lời', 5000), 'nói chuyện được'); if (await see(p, 'Nhận lời', 100)) await p.click('text=Nhận lời'); r.check(await see(p, 'Củi ướt máu', 3000), 'nhận được việc'); await p.screenshot({ path: `${OUT}/live_npc.png` }); logs.push(...x.logs); await x.browser.close();
}].map((f) => f()));
r.end(logs); process.exit();
