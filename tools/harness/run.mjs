/**
 * Chạy toàn bộ harness: npm run harness [tên bài...]
 * Các bài độc lập chạy song song; bài đo khung hình chạy một mình cuối cùng để không bị giành GPU.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const only = process.argv.slice(2), here = fileURLToPath(new URL('.', import.meta.url));
let server = null;
if (!process.env.HARNESS_URL) {
  server = await createServer({ server: { port: 5310 }, logLevel: 'error' });
  await server.listen();
  process.env.HARNESS_URL = server.resolvedUrls.local[0];
}
const run = (file, ...args) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, [here + file, ...args], { env: process.env });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log(`${out.trimEnd()}\n${code === 0 ? 'ĐẠT ' : 'HỎNG'} ${file} ${args.join(' ')} ${((Date.now() - t) / 1000).toFixed(0)}s\n`); done(code === 0); });
});
const want = (n) => only.length === 0 || only.includes(n);
const stages = [
  [['characters', 'characters.mjs'], ['combat', 'combat.mjs'], ['avatar', 'avatar.mjs']],
  [['face', 'face.mjs']],
  [['arts', 'arts.mjs', 'chieu'], ['arts', 'arts.mjs', 'bidong']],
  [['mobile', 'mobile.mjs', 'choi'], ['mobile', 'mobile.mjs', 'safari']],
  [['mobile', 'mobile.mjs', 'bocuc']],
  [['daotu', 'daotu.mjs']],
  // Cần npm run pk đang chạy nên chỉ chạy khi gọi đích danh
  ...(only.includes('pk') ? [[['pk', 'pk.mjs', 'danh'], ['pk', 'pk.mjs', 'mang']]] : []),
  [['play', 'play.mjs', '0.1'], ['play', 'play.mjs', '0.35']],
  [['fps', 'fps.mjs']],
  [['fps', 'fps.mjs', 'retina']],
];
let ok = true;
for (const s of stages) ok = (await Promise.all(s.filter(([n]) => want(n)).map(([, f, ...a]) => run(f, ...a)))).every(Boolean) && ok;
await server?.close();
console.log(ok ? 'Harness: tất cả đạt' : 'Harness: CÓ BÀI HỎNG');
process.exit(ok ? 0 : 1);
