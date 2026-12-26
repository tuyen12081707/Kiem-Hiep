/** Chụp chân dung các nhân vật ra src/assets/heroes. Chạy lại sau khi đổi HERO_LOOKS hoặc trinkets: node tools/harness/portraits.mjs (cần npm run dev). */
import { writeFileSync } from 'node:fs';
import { open } from './browser.mjs';
const { browser, page } = await open({ path: 'tools/harness/studio.html', width: 400, height: 500 });
await page.waitForFunction(() => window.studio?.ready);
await page.evaluate(async () => { const { HERO_LOOKS } = await import('/src/entities/rigStyles.ts'); await studio.load([...new Set(Object.values(HERO_LOOKS).map((l) => l.model))]); });
const list = await page.evaluate(async () => (await import('/src/core/heroes.ts')).HEROES.map((h) => h.id));
let total = 0; const shots = []; // ghi một lượt ở cuối: ghi giữa chừng thì Vite nạp lại trang
for (const [i, id] of list.entries()) {
  const url = await page.evaluate(async (i) => {
    const { HERO_LOOKS } = await import('/src/entities/rigStyles.ts'), { HEROES } = await import('/src/core/heroes.ts'), look = HERO_LOOKS[HEROES[i].id];
    const mix = (c, k, b) => Math.round(((c >> 16) & 255) * k + b[0]) << 16 | Math.round(((c >> 8) & 255) * k + b[1]) << 8 | Math.round((c & 255) * k + b[2]);
    studio.clear(); studio.backdrop(mix(look.accent, 0.22, [18, 24, 32])); studio.hero({ ...studio.defaultAvatar('m'), hero: i }, 0, 0.32); studio.pose(0, null);
    const y = studio.model(look.model).headY * (look.scale ?? 1);
    studio.shot(0, y + 0.03, 2.35, 0, y - 0.045, 0, 22);
    const c = document.createElement('canvas'); c.width = 176; c.height = 220; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(document.querySelector('canvas'), 0, 0, 176, 220);
    return c.toDataURL('image/webp', 0.82);
  }, i);
  const b = Buffer.from(url.split(',')[1], 'base64'); total += b.length; shots.push([id, b]);
}
for (const [id, b] of shots) writeFileSync(new URL(`../../src/assets/heroes/${id}.webp`, import.meta.url), b);
console.log(list.length, 'chân dung,', Math.round(total / 1024), 'KB');
await browser.close();
