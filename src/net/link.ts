import type { Database, DatabaseReference } from 'firebase/database';
import { packMail, packState, parseMail, parseState, PK, type NetMail, type NetState } from './wire';

export interface Peer { slot: string; name: string; look: string }
export interface LinkEvents { join(p: Peer): void; leave(slot: string): void; state(slot: string, s: NetState): void; mail(from: string, m: NetMail): void; lost(): void }
/** Lỗi có câu giải thích để hiện thẳng cho người chơi. */
export class LinkError extends Error { override name = 'LinkError'; }

interface Config { apiKey: string; projectId: string; databaseURL: string; appId?: string }
/** Khóa web của Firebase là thông tin công khai, quyền truy cập do database.rules.json quyết định. Để trống nghĩa là chưa mở máy chủ. */
const LIVE: Config | null = { apiKey: 'AIzaSyAe69zroKdN1vJj6PuT1w9NbHsviN81n_w', projectId: 'kiem-hiep-vo-dai', databaseURL: 'https://kiem-hiep-vo-dai-default-rtdb.asia-southeast1.firebasedatabase.app', appId: '1:784802763984:web:6b30193096e8db30be7ad5' };
/** Bản dev trỏ vào máy chủ giả lập chạy tại chỗ: npm run pk. */
const LOCAL: Config = { apiKey: 'demo', projectId: 'demo-kiem-hiep', databaseURL: 'http://127.0.0.1:9010/?ns=demo-kiem-hiep-default-rtdb' };
/** Bản dev mở với ?mayChuThat thì đấu trên máy chủ thật, để thử trước khi deploy. */
const EMULATED = import.meta.env.DEV && !new URLSearchParams(location.search).has('mayChuThat');
export const pkReady = (): boolean => import.meta.env.DEV || LIVE !== null;

type Rt = typeof import('firebase/database');
interface Session { rt: Rt; base: Database; uid: string; close(): Promise<void> }
/** Mỗi lần vào võ đài mở một phiên mới, rời thì xóa hẳn: lệnh còn tồn khi rớt mạng không thể gửi nhầm sang trận sau. */
let session: Promise<Session> | null = null, users = 0, leaving: Promise<void> = Promise.resolve();
async function openSession(): Promise<Session> {
  const [{ initializeApp, deleteApp }, au, rt] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/database')]);
  const cfg = EMULATED ? LOCAL : LIVE;
  if (!cfg) throw new LinkError('Võ đài chưa mở cửa.');
  // Tên cố định để lần sau dùng lại đúng tài khoản ẩn danh cũ
  const app = initializeApp(cfg, 'vodai'), close = (): Promise<void> => deleteApp(app).catch(() => {});
  try {
    // Chỉ cần đăng nhập ẩn danh: không dùng getAuth để khỏi kéo theo khung đăng nhập bằng cửa sổ bật lên
    const auth = au.initializeAuth(app, { persistence: [au.indexedDBLocalPersistence, au.browserLocalPersistence, au.inMemoryPersistence] }), base = rt.getDatabase(app);
    if (EMULATED) { au.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); rt.connectDatabaseEmulator(base, '127.0.0.1', 9010); }
    await auth.authStateReady();
    return { rt, base, uid: (auth.currentUser ?? (await au.signInAnonymously(auth)).user).uid, close };
  } catch (e) { await close(); throw e; }
}
function connect(): Promise<Session> {
  session ??= openSession().catch((e: unknown) => { session = null; throw e; });
  return session;
}
async function release(): Promise<void> {
  if (--users > 0 || !session) return;
  const s = session;
  session = null;
  await (await s).close();
}

/** Một chỗ trong phòng tỷ thí. Mỗi người chỉ ghi được trạng thái của mình và thư gửi cho người khác, luật ở database.rules.json. */
export class Link {
  private readonly off: (() => void)[] = [];
  private closed = false;
  private online = true;
  private letters = 0;
  private constructor(private readonly rt: Rt, private readonly base: Database, private readonly root: DatabaseReference, readonly room: string, readonly slot: string, private readonly stamp: string) {}

  /** room rỗng: tự tìm phòng chung đang có người mà còn chỗ. */
  static async join(room: string, name: string, look: string): Promise<Link> {
    await leaving;
    const s = await timeout(connect());
    users++;
    // Không vào được cũng phải nhả kết nối, vì số kết nối của máy chủ có hạn
    try { return await Link.seat(s, room, name, look); } catch (e) { await (leaving = release()); throw e; }
  }
  private static async seat({ rt, base, uid }: Session, room: string, name: string, look: string): Promise<Link> {
    type Seats = Record<string, { uid: string; t?: number }> | null;
    // Chỗ lâu không được làm mới là của người đã rớt mạng: coi như trống
    let skew = 0;
    const seats = async (code: string): Promise<Seats> => { const v = (await timeout(rt.get(rt.ref(base, `pk/${code}/slots`)))).val() as Seats; skew = await clock(rt, base); return v; };
    const dead = (q: { t?: number }): boolean => typeof q.t !== 'number' || q.t < Date.now() + skew - PK.seatLost;
    const take = async (code: string, used: Seats): Promise<Link | null> => {
      const root = rt.ref(base, `pk/${code}`);
      for (let i = 0; i < PK.slots; i++) {
        const old = used?.[i], stamp = Array.from(crypto.getRandomValues(new Uint8Array(6)), (q) => q.toString(16).padStart(2, '0')).join(''), me = rt.child(root, `slots/${i}`), state = rt.child(root, `state/${i}`), box = rt.child(root, `mail/${i}`);
        if (old && !dead(old)) continue;
        try {
          if (old) await timeout(rt.remove(me));
          // Gửi liền một lượt trên cùng kết nối: ngồi vào và dặn máy chủ dọn hộ khi rớt mạng, không có khe hở ở giữa.
          // Luật từ chối nếu người khác vừa ngồi vào, khi đó thử chỗ kế tiếp
          await timeout(Promise.all([rt.set(me, { uid, s: stamp, name, look, t: rt.serverTimestamp() }), rt.onDisconnect(state).remove(), rt.onDisconnect(box).remove(), rt.onDisconnect(me).remove(), rt.remove(state), rt.remove(box)]));
        } catch (e) {
          if (e instanceof LinkError) throw e;
          // Hai thẻ cùng trình duyệt chung tài khoản: phải rút lời dặn, kẻo lúc mình rời lại dọn mất chỗ của thẻ kia
          await timeout(Promise.all([state, box, me].map((q) => rt.onDisconnect(q).cancel()))).catch(() => {});
          continue;
        }
        return new Link(rt, base, root, code, String(i), stamp);
      }
      return null;
    };
    if (room) { const l = await take(room, await seats(room)); if (!l) throw new LinkError('Phòng này đã đủ người.'); return l; }
    let empty = '';
    for (let i = 1; i <= PK.publicRooms; i++) {
      const code = `chung${i}`, used = await seats(code), n = Object.values(used ?? {}).filter((q) => !dead(q)).length;
      if (n === 0) { empty ||= code; break; }
      if (n < PK.slots) { const l = await take(code, used); if (l) return l; }
    }
    const l = empty ? await take(empty, await seats(empty)) : null;
    if (!l) throw new LinkError('Các võ đài đều kín chỗ, thử lại sau ít phút.');
    return l;
  }

  listen(on: LinkEvents): void {
    const { rt, root, slot } = this, child = (p: string): DatabaseReference => rt.child(root, p);
    const peer = (s: { key: string | null; val(): unknown }): void => { const v = s.val() as { name?: unknown; look?: unknown } | null; if (s.key && s.key !== slot && typeof v?.name === 'string' && typeof v.look === 'string') on.join({ slot: s.key, name: v.name, look: v.look }); };
    const got = (s: { key: string | null; val(): unknown }): void => { if (!s.key || s.key === slot) return; const v = parseState(s.val()); if (v) on.state(s.key, v); };
    // Dấu giờ chứng tỏ còn ngồi đây
    const beat = setInterval(() => { rt.set(child(`slots/${slot}/t`), rt.serverTimestamp()).catch(() => {}); }, PK.seatBeat);
    this.off.push(
      () => clearInterval(beat),
      rt.onChildAdded(child('slots'), peer), rt.onChildRemoved(child('slots'), (s) => { if (s.key && s.key !== slot) on.leave(s.key); }),
      // Chỗ của mình mất hoặc đã sang tay người khác thì coi như rớt, kể cả khi chuyện đó xảy ra lúc còn đang tải
      rt.onValue(child(`slots/${slot}/s`), (s) => { if (s.val() !== this.stamp && !this.closed) on.lost(); }),
      rt.onChildAdded(child('state'), got), rt.onChildChanged(child('state'), got),
      rt.onChildAdded(child(`mail/${slot}`), (s) => { const v = s.val() as { f?: unknown; m?: unknown } | null, m = parseMail(v?.m); void rt.remove(s.ref).catch(() => {}); if (m && typeof v?.f === 'string') on.mail(v.f, m); }),
      rt.onValue(rt.ref(this.base, '.info/connected'), (s) => { this.online = s.val() === true; if (s.val() === false && !this.closed) on.lost(); }),
    );
  }
  send(s: NetState): void { if (!this.closed) this.rt.set(this.rt.child(this.root, `state/${this.slot}`), packState(s)).catch(() => {}); }
  /** Mã thư xoay vòng 100 ô: người nhận đọc xong là xóa, nên hộp thư không thể phình vô hạn. */
  mail(to: string, m: NetMail): void { if (!this.closed) { const id = this.slot + String(this.letters++ % 100).padStart(2, '0'); this.rt.set(this.rt.child(this.root, `mail/${to}/${id}`), { f: this.slot, m: packMail(m) }).catch(() => {}); } }
  leave(): Promise<void> {
    if (!this.closed) { this.closed = true; for (const f of this.off) f(); leaving = this.depart(); }
    return leaving;
  }
  private async depart(): Promise<void> {
    const { rt, root, slot } = this;
    // Mất mạng thì thôi: máy chủ tự dọn chỗ ngồi khi thấy kết nối đứt (onDisconnect)
    if (this.online) try { await timeout(Promise.all([rt.remove(rt.child(root, `state/${slot}`)), rt.remove(rt.child(root, `mail/${slot}`))]).then(() => rt.remove(rt.child(root, `slots/${slot}`))), 1500); } catch { /* như trên */ }
    await release();
  }
}
/** Độ lệch giữa đồng hồ máy chủ và máy này, ms. Chỉ có sau khi đã nối được. */
function clock(rt: Rt, base: Database): Promise<number> { return timeout(new Promise((ok) => { rt.onValue(rt.ref(base, '.info/serverTimeOffset'), (s) => ok(Number(s.val()) || 0), { onlyOnce: true }); })); }
function timeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new LinkError('Không nối được máy chủ. Kiểm tra mạng rồi thử lại.')), ms))]);
}
