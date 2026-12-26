import { googleTeller } from './google';
import { LIMIT, Realm } from './realm';

/** Bản chạy trên Cloudflare: một Durable Object giữ mọi sổ tu sĩ, nên mọi việc đi qua đúng một hàng. */
interface Env { REALM: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }; ORIGINS?: string }
interface DurableState { storage: { get<T>(k: string): Promise<T | undefined>; put(k: string, v: unknown): Promise<void>; delete(k: string): Promise<boolean> } }

export class RealmRoom {
  private readonly realm: Realm;
  constructor(state: DurableState) { this.realm = new Realm(state.storage, Date.now, googleTeller('kiem-hiep-vo-dai')); }
  async fetch(r: Request): Promise<Response> { const a = await this.realm.handle(new URL(r.url).pathname, await r.text(), r.headers.get('x-who') ?? ''); return Response.json(a.body, { status: a.status }); }
}
export default {
  async fetch(r: Request, env: Env): Promise<Response> {
    const from = r.headers.get('origin') ?? '', allow = (env.ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), cors = { 'access-control-allow-origin': allow.includes(from) ? from : allow[0] ?? '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400', vary: 'origin' };
    if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (r.method !== 'POST') return Response.json({ why: 'Chỉ nhận POST' }, { status: 405, headers: cors });
    if (Number(r.headers.get('content-length') ?? 0) > LIMIT.body) return Response.json({ why: 'Gói quá lớn' }, { status: 413, headers: cors });
    const inner = await env.REALM.get(env.REALM.idFromName('coi-tu-tien')).fetch(new Request(r.url, { method: 'POST', body: await r.text(), headers: { 'x-who': r.headers.get('cf-connecting-ip') ?? '' } }));
    return new Response(inner.body, { status: inner.status, headers: { ...cors, 'content-type': 'application/json' } });
  },
};
