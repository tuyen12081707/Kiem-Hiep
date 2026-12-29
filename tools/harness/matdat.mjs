/** Chân có đúng mặt đất không, có vật nào lấn vào lối đi không. Dựng từng khu thật rồi so độ cao đứng với tam giác được vẽ.
 * node tools/harness/matdat.mjs [khu,khu] [may|dt] : mặc định mọi khu, cả bản máy tính lẫn điện thoại. JSON=<tệp>: ghi số liệu. */
import { writeFileSync } from 'node:fs';
import { open, report } from './browser.mjs';
const only = process.argv[2] && !['may', 'dt'].includes(process.argv[2]) ? process.argv[2].split(',') : null, kind = process.argv.slice(2).find((v) => ['may', 'dt'].includes(v)), r = report('mặt đất'), rows = [], logs = [];
const cm = (v) => `${(v * 100).toFixed(1)}`;
await Promise.all([['may', false], ['dt', true]].filter(([k]) => !kind || k === kind).map(async ([k, touch]) => {
  const x = await open({ path: 'tools/harness/matdat.html', width: 900, height: 500, touch }); await x.page.waitForFunction(() => window.matdat?.ready, null, { timeout: 60000 });
  const ids = await x.page.evaluate(() => matdat.ids);
  await x.page.evaluate(() => { matdat.build('truc'); });
  for (const id of ids.filter((i) => !only || only.includes(i))) rows.push({ kind: k, ...(await x.page.evaluate((i) => matdat.measure(i), id)) });
  logs.push(...x.logs); await x.browser.close();
}));
rows.sort((a, b) => a.kind.localeCompare(b.kind) * -1);
for (const q of rows) {
  const big = q.hits.filter((h) => h.deep > 0.1);
  r.check(q.sinkPct < 0.3 && q.hoverPct < 0.3 && q.deep < q.points * 0.0005 && !q.holes && !big.length && !q.hung.length, `${q.kind} ${q.id}`, `${q.points} điểm, dựng ${q.ms} ms, ${Math.round(q.tris / 1000)}k tam giác, hỏi độ cao ${q.ask} µs/1000; lún quá 6 cm ${q.sinkPct.toFixed(2)}% (nhất ${cm(q.sink)} cm ở ${q.sinkAt}), hụt quá 8 cm ${q.hoverPct.toFixed(2)}% (nhất ${cm(q.hover)} cm ở ${q.hoverAt}), 99% lệch dưới ${cm(q.p99)} cm, thủng ${q.holes}, nhảy bậc ${cm(q.jump)} cm/0,1 m ở ${q.jumpAt}; ${JSON.stringify(q.by)}; xuyên vật ${big.length} chỗ${big.slice(0, 12).map((h) => ` [${h.what} ${h.x.toFixed(1)},${h.z.toFixed(1)} sâu ${h.deep.toFixed(2)}]`).join('')}${q.hung.map((h) => `; ${h.what} ở ${h.x.toFixed(0)},${h.z.toFixed(0)} treo cách đất ${h.gap.toFixed(1)} m`).join('')}`);
}
if (process.env.JSON) writeFileSync(process.env.JSON, JSON.stringify(rows, null, 1));
r.end(logs);
