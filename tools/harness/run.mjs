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
  [['biky', 'biky.mjs', 'kiem'], ['biky', 'biky.mjs', 'the'], ['biky', 'biky.mjs', 'phap'], ['biky', 'biky.mjs', 'linh']],
  [['arms', 'arms.mjs'], ['arms', 'coche.mjs'], ['auto', 'auto.mjs'], ['bando', 'bando.mjs']],
  [['chieuq', 'chieuq.mjs']],
  [['phoban', 'phoban.mjs']],
  [['phoban', 'phoban.mjs', 'hanhtrinh']],
  [['hanhtrinh', 'hanhtrinh.mjs', 'nguoi'], ['hanhtrinh', 'hanhtrinh.mjs', 'chinh'], ['hanhtrinh', 'hanhtrinh.mjs', 'moi'], ['hanhtrinh', 'hanhtrinh.mjs', 'bando'], ['hanhtrinh', 'hanhtrinh.mjs', 'man']],
  [['bang', 'bang.mjs']],
  [['mobile', 'mobile.mjs', 'choi'], ['mobile', 'mobile.mjs', 'safari']],
  [['mobile', 'mobile.mjs', 'bocuc']],
  [['daotu', 'daotu.mjs'], ['so', 'so.mjs'], ['cave', 'cave.mjs', 'mot'], ['feel', 'feel.mjs'], ['camera', 'camera.mjs'], ['gocnhin', 'gocnhin.mjs']],
  // Cần npm run pk đang chạy nên chỉ chạy khi gọi đích danh
  ...(only.includes('pk') ? [[['pk', 'pk.mjs', 'danh'], ['pk', 'pk.mjs', 'mang']], [['pk', 'pkarms.mjs']], [['pk', 'pktrung.mjs']], [['pk', 'pkarms.mjs', 'q']], [['pk', 'pkarms.mjs', 'ne']], [['pk', 'chieuq.mjs', 'doi']], [['pk', 'vodai.mjs']], [['pk', 'vando.mjs']]] : []),
  ...(only.includes('town') ? [[['town', 'town.mjs', 'gap'], ['town', 'town.mjs', 'noi'], ['town', 'town.mjs', 'ru'], ['town', 'town.mjs', 'dau']]] : []),
  ...(only.includes('nha') ? [[['nha', 'nha.mjs']]] : []),
  ...(only.includes('quanhe') ? [[['quanhe', 'quanhe.mjs', 'tong'], ['quanhe', 'quanhe.mjs', 'doi'], ['quanhe', 'quanhe.mjs', 'man']]] : []),
  ...(only.includes('hang') ? [[['hang', 'hang.mjs', 'dau'], ['hang', 'hang.mjs', 'bo'], ['hang', 'hang.mjs', 'google'], ['hang', 'hang.mjs', 'man']], [['hang', 'hang.mjs', 'yeu']]] : []),
  ...(only.includes('cho') ? [[['cho', 'cho.mjs', 'ngoc'], ['cho', 'cho.mjs', 'man']], [['cho', 'cho.mjs', 'cho']], [['cho', 'cho.mjs', 'chien']]] : []),
  ...(only.includes('cave') ? [[['cave', 'cave.mjs', 'doi'], ['cave', 'cave.mjs', 'moi']]] : []),
  [['play', 'play.mjs', '0.1'], ['play', 'play.mjs', '0.35']],
  [['fps', 'fps.mjs']],
  [['fps', 'fps.mjs', 'retina']],
];
let ok = true;
for (const s of stages) ok = (await Promise.all(s.filter(([n]) => want(n)).map(([, f, ...a]) => run(f, ...a)))).every(Boolean) && ok;
await server?.close();
console.log(ok ? 'Harness: tất cả đạt' : 'Harness: CÓ BÀI HỎNG');
process.exit(ok ? 0 : 1);
