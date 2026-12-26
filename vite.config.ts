import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

/** Bản dev tự mang theo máy chủ sổ tu sĩ ở /so/*, dữ liệu nằm trong node_modules/.cache. Cùng mã với bản chạy trên Cloudflare (server/worker.ts). */
function realm(): Plugin {
  return {
    name: 'so-tu-si', apply: 'serve',
    configureServer(server) {
      const dir = 'node_modules/.cache/so-tu-si', file = `${dir}/so.json`;
      let data: Record<string, unknown> = {}, room: Promise<{ handle(p: string, b: string, w: string): Promise<{ status: number; body: unknown }> }> | null = null, timer: NodeJS.Timeout | null = null, skew = 0;
      try { data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>; } catch { /* lần đầu chưa có */ }
      const keep = (): void => { timer ??= setTimeout(() => { timer = null; mkdirSync(dir, { recursive: true }); writeFileSync(file, JSON.stringify(data)); }, 500); };
      const store = { get: async (k: string) => structuredClone(data[k]), put: async (k: string, v: unknown) => { data[k] = structuredClone(v); keep(); }, delete: async (k: string) => { delete data[k]; keep(); } };
      server.middlewares.use('/so', (req: IncomingMessage, res: ServerResponse) => {
        let body = '';
        req.on('data', (c: Buffer) => { if (body.length < 200_000) body += c.toString(); });
        req.on('end', () => {
          // Chỉ để kiểm thử: cho cây trong một động phủ chín ngay, khỏi đợi mười phút
          if (req.url === '/__chin') { const u = data[`u:${body}`] as { hero: { plots: ({ at: number } | null)[]; veinAt: number } } | undefined; for (const q of u?.hero.plots ?? []) if (q) q.at -= 2e8; if (u) u.hero.veinAt -= 5 * 3600_000; res.end('{}'); return; }
          // Cho hai người đủ thân mật để kết đạo lữ, khỏi đi bí cảnh hai ngày. Nội dung: mã1|mã2
          if (req.url === '/__than') { data[`p:${body.split('|').sort().join('|')}`] = { n: 60, day: 0, d: 0, pend: null, room: '' }; keep(); res.end('{}'); return; }
          // Đặt điểm đấu trường để các bài thử chạy song song không ghép lẫn nhau. Nội dung: mã|điểm
          if (req.url === '/__diem') { const [id, n] = body.split('|'), u = data[`u:${id}`] as { hero: { rank: { elo: number; peak: number } } } | undefined; if (u) u.hero.rank.elo = u.hero.rank.peak = Number(n); res.end('{}'); return; }
          // Đặt sẵn đồ, nguyên liệu cho một sổ thử, vì sổ mới không nhận đồ khai từ máy khách. Nội dung: mã|{phần sổ cần đổi}
          if (req.url === '/__do') { const k = body.indexOf('|'), u = data[`u:${body.slice(0, k)}`] as { hero: object } | undefined; if (u) Object.assign(u.hero, JSON.parse(body.slice(k + 1))); res.end('{}'); return; }
          // Vặn giờ máy chủ, khỏi đợi Thiên Yêu tới ba tiếng. Nội dung: số mili giây lệch
          if (req.url === '/__gio') { skew = Number(body) || 0; res.end('{}'); return; }
          room ??= Promise.all([server.ssrLoadModule('/server/realm.ts'), server.ssrLoadModule('/server/google.ts')]).then(([m, g]) => new (m.Realm as new (...a: unknown[]) => never)(store, () => Date.now() + skew, (g.emulatorTeller as (p: string) => unknown)('demo-kiem-hiep')));
          void room.then((r) => r.handle((req.url ?? '/').split('?')[0], body, '')).then((a) => { res.statusCode = a.status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(a.body)); }, (e: unknown) => { res.statusCode = 500; res.end(String(e)); });
        });
      });
    },
  };
}
// Bản rút gọn xóa hết chú thích giấy phép, nên gom giấy phép của thư viện vào một tệp đi kèm bản build
export default defineConfig({ plugins: [realm()], build: { license: { fileName: 'licenses/npm.md' } } });
