/** Mở game trong Chromium không giao diện, gom lỗi console, và các hàm dùng chung cho mọi bài kiểm tra. */
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

export const OUT = process.env.HARNESS_OUT ?? 'artifacts/harness';
export const BASE = process.env.HARNESS_URL ?? 'http://localhost:5199/';
mkdirSync(OUT, { recursive: true });

export async function open({ path = '', width = 1280, height = 720, save = null, init = null, dpr = 1, touch = false, safari = false, settings = null, online = false } = {}) {
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  const browser = safari ? await webkit.launch() : await chromium.launch({ channel: 'chromium', headless: true, args });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch }), logs = [];
  // .lp là trang kết nối dự phòng của Firebase, tự kêu về 'unload' khi mạng vừa đứt
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/favicon|\/\.lp\?dframe/.test(m.location().url ?? '')) logs.push(`${m.type()}: ${m.text().slice(0, 600)}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.stack}`));
  if (save) await page.addInitScript((s) => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('than-kiem-luc.save', s); } }, typeof save === 'string' ? save : JSON.stringify(save));
  if (settings) await page.addInitScript((s) => { if (!sessionStorage.set) { sessionStorage.set = '1'; localStorage.setItem('than-kiem-luc.settings', s); } }, JSON.stringify(settings));
  // Bài thử sửa thẳng số liệu nhân vật nên chơi ngoại tuyến, trừ khi cần thử sổ trên máy chủ
  if (!online) await page.addInitScript(() => localStorage.setItem('than-kiem-luc.mot-minh', '1'));
  if (init) await page.addInitScript(init);
  await page.goto(BASE + path);
  return { browser, page, logs };
}
export const state = (page, s, timeout = 40000) => page.waitForFunction((x) => window.__game?.state === x, s, { timeout });
export const SAVE = {
  version: 1, area: 'bamboo', stones: 50, realm: 1, upgrades: { congLuc: 1, noiLuc: 2, hoiKhi: 1, thePhach: 1 },
  skills: ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder'], cleared: ['bamboo:0', 'bamboo:1', 'bamboo:2'], finished: false, kills: 0, parries: 0, deaths: 0, playTime: 0,
};
/** Đã đắc đạo: đủ mười cảnh giới và mọi thần thông. */
export const IMMORTAL = { ...SAVE, realm: 9, upgrades: { congLuc: 5, noiLuc: 5, hoiKhi: 5, thePhach: 5 }, skills: ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder', 'array'] };
/** Bộ ghi kết quả: check() từng điều kiện, end() in bảng và đặt mã thoát. */
export function report(name) {
  const rows = [];
  return {
    check(ok, label, info = '') { rows.push({ ok: !!ok, label, info }); },
    end(logs = []) {
      const uniq = [...new Set(logs)];
      rows.push({ ok: uniq.length === 0, label: 'console sạch', info: uniq.slice(0, 5).join('\n') });
      for (const r of rows) console.log(`${r.ok ? '  đạt ' : '  HỎNG'} ${name}: ${r.label}${r.info ? ` (${r.info})` : ''}`);
      process.exitCode = rows.every((r) => r.ok) ? 0 : 1;
    },
  };
}
