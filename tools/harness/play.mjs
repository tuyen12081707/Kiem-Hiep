/** Bot chơi trọn game từ màn hình chính tới Victory bằng phím và chuột DOM. Dùng: node play.mjs [tỉ lệ mắc lỗi] */
import { readFileSync } from 'node:fs';
import { open, OUT, report, state } from './browser.mjs';

const miss = Number(process.argv[2] ?? 0.2), r = report(`bot ${miss} ${process.argv[3] ?? ''}`), { browser, page, logs } = await open();
await page.addScriptTag({ content: readFileSync(new URL('./bot.js', import.meta.url), 'utf8') });
await state(page, 'title');
await page.evaluate((m) => { window.__st = __bot({ speed: 9, miss: m }); }, miss);
await page.click('text=Bắt Đầu Hành Tẩu');
const path = process.argv[3] ?? 'Kiếm Tu';
await page.waitForSelector('.cast, .path');
if (await page.locator('.cast').count()) await page.click('text=Chọn đường tu');
await page.click(`.path >> text=${path}`);
await page.click('text=Nhập giang hồ');
const t0 = Date.now();
let why = 'quá giờ';
while (Date.now() - t0 < 150000) {
  await page.waitForTimeout(700);
  if (await page.evaluate(() => __game.state === 'victory')) { why = ''; break; }
  if (await page.evaluate(() => __st.t - (__st.lastMark || 0) > 240)) { why = 'kẹt 240 giây'; break; }
}
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/bot_${miss}.png` });
const s = await page.evaluate(() => ({ state: __game.state, t: Math.round(__st.t), deaths: __st.deaths, skills: __st.skills, stuck: __st.stuck ?? 0, under: __st.under ?? 0, boundary: __st.boundary, pos: __st.pos, stones: __game.player.stones, realm: __game.player.realm }));
r.check(s.state === 'victory', 'chơi tới Victory', `${why}${why ? ', ' : ''}${s.t} giây trong game, chết ${s.deaths.length}, kẹt ${s.stuck}${why ? `, ${JSON.stringify(s.pos)}` : ''}`);
r.check(s.under <= 0.06 && s.boundary <= 0.05, 'không lọt đất, không vượt biên', `lún ${s.under}, biên ${s.boundary.toFixed(3)}`);
r.check(Object.keys(s.skills).length >= 7, 'dùng được nhiều chiêu trong trận thật', JSON.stringify(s.skills));
r.end(logs);
await browser.close();
