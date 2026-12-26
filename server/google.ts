/** Kiểm tra vé đăng nhập Google do Firebase Authentication cấp. Chỉ trả về mã tài khoản, không đọc hay giữ email, tên, ảnh. */
export type Teller = (token: string, now: number) => Promise<string | null>;
interface Claims { aud?: unknown; iss?: unknown; exp?: unknown; iat?: unknown; sub?: unknown; firebase?: { sign_in_provider?: unknown; identities?: Record<string, unknown> } }
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const read = (s: string): Record<string, unknown> | null => { try { const v: unknown = JSON.parse(new TextDecoder().decode(bytes(s))); return v && typeof v === 'object' ? (v as Record<string, unknown>) : null; } catch { return null; } };
/** Vé đúng dự án, còn hạn, và đăng nhập bằng Google chứ không phải ẩn danh. */
function person(c: Claims | null, project: string, now: number): string | null {
  const s = now / 1000, g = c?.firebase?.identities?.['google.com'];
  if (!c || c.aud !== project || c.iss !== `https://securetoken.google.com/${project}` || typeof c.exp !== 'number' || c.exp < s || typeof c.iat !== 'number' || c.iat > s + 300 || typeof c.sub !== 'string' || !c.sub) return null;
  return c.firebase?.sign_in_provider === 'google.com' && Array.isArray(g) && typeof g[0] === 'string' && g[0] ? g[0] : null;
}
export function googleTeller(project: string, fetcher: typeof fetch = (...a) => fetch(...a)): Teller {
  let keys: (JsonWebKey & { kid?: string })[] = [], until = 0, asked = 0;
  return async (token, now) => {
    const [head, body, sign, more] = token.split('.');
    if (!sign || more !== undefined) return null;
    const h = read(head);
    if (h?.alg !== 'RS256' || typeof h.kid !== 'string') return null;
    // Khóa của Google đổi vài ngày một lần. Gặp mã khóa lạ thì hỏi lại, nhưng không quá một lần mỗi phút
    if ((now > until || !keys.some((k) => k.kid === h.kid)) && now - asked > 60_000) { asked = now; const r = await fetcher(KEYS); if (r.ok) { keys = ((await r.json()) as { keys: typeof keys }).keys; until = now + 6 * 3600_000; } }
    const jwk = keys.find((k) => k.kid === h.kid);
    if (!jwk) return null;
    try {
      const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(sign), new TextEncoder().encode(`${head}.${body}`))) ? person(read(body), project, now) : null;
    } catch { return null; }
  };
}
/** CHỈ cho bản dev: máy giả lập của Firebase cấp vé không chữ ký. worker.ts không bao giờ được dùng hàm này. */
export const emulatorTeller = (project: string): Teller => async (token, now) => person(read(token.split('.')[1] ?? ''), project, now);
