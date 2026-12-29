import type { Database, DatabaseReference } from 'firebase/database';
import { parseBout, type BoutMeta } from '../core/bout';
import { CAVE, parseFoes, parseMeta, type CaveMeta } from '../core/cave';
import { packCall, parseCall, TOWN, type Call } from './town';
import { packMail, packState, parseMail, parseState, PK, type NetMail, type NetState } from './wire';

export interface Peer { slot: string; name: string; look: string; uid: string; card: string }
export interface LinkEvents { join(p: Peer): void; leave(slot: string): void; state(slot: string, s: NetState): void; mail?(from: string, m: NetMail): void; call?(from: string, c: Call): void; say?(slot: string, text: string): void; /** Bí Cảnh: thư thô, gói quái và thẻ phòng của trưởng đội. */ raw?(from: string, m: string): void; foes?(raw: string): void; meta?(m: CaveMeta | null): void; /** Võ đài: thẻ thể lệ. ok là false khi máy chủ chưa có luật cho thẻ này. */ bout?(m: BoutMeta | null, ok: boolean): void; /** Người trong phòng vừa đổi nhân vật. */ dress?(slot: string, look: string): void; lost(): void }
/** Hai nơi gặp nhau dùng chung cách giữ chỗ: võ đài và Tiên Thành. root trùng với nhánh trong database.rules.json. */
export interface Place { root: 'pk' | 'town' | 'cave'; slots: number; publicRooms: number; prefix: string; packet: number; full: string; packed: string }
export const ARENA: Place = { root: 'pk', slots: PK.slots, publicRooms: PK.publicRooms, prefix: 'chung', packet: PK.packet, full: 'Phòng này đã đủ người.', packed: 'Các võ đài đều kín chỗ, thử lại sau ít phút.' };
export const CITY: Place = { root: 'town', slots: TOWN.slots, publicRooms: TOWN.publicRooms, prefix: 'thanh', packet: TOWN.packet, full: 'Khu này của Tiên Thành đã đủ người.', packed: 'Tiên Thành đang kín người, thử lại sau ít phút.' };
export const CAVERN: Place = { root: 'cave', slots: CAVE.slots, publicRooms: 0, prefix: '-', packet: TOWN.packet, full: 'Đội này đã đủ ba người.', packed: 'Không tìm được đội.' };
/** Phòng chung săn Thiên Yêu, chia theo tầm cảnh giới. */
export const raidPlace = (tier: number): Place => ({ ...CAVERN, publicRooms: 40, prefix: `yq${tier}x`, packed: 'Các đội đều đã đủ người.' });
/** Lỗi có câu giải thích để hiện thẳng cho người chơi. */
export class LinkError extends Error { override name = 'LinkError'; }

interface Config { apiKey: string; projectId: string; databaseURL: string; appId?: string }
/** Khóa web của Firebase là thông tin công khai, quyền truy cập do database.rules.json quyết định. Để trống nghĩa là chưa mở máy chủ. */
const LIVE: Config | null = { apiKey: 'AIzaSyAe69zroKdN1vJj6PuT1w9NbHsviN81n_w', projectId: 'kiem-hiep-vo-dai', databaseURL: 'https://kiem-hiep-vo-dai-default-rtdb.asia-southeast1.firebasedatabase.app', appId: '1:784802763984:web:6b30193096e8db30be7ad5' };
/** Bản dev trỏ vào máy chủ giả lập chạy tại chỗ: npm run pk. */
export const LOCAL: Config = { apiKey: 'demo', projectId: 'demo-kiem-hiep', databaseURL: 'http://127.0.0.1:9010/?ns=demo-kiem-hiep-default-rtdb' };
/** Bản dev mở với ?mayChuThat thì đấu trên máy chủ thật, để thử trước khi deploy. */
export const EMULATED = import.meta.env.DEV && !new URLSearchParams(location.search).has('mayChuThat');
/** Cùng dự án, thêm tên miền của cửa sổ đăng nhập Google. */
export const GOOGLE = LIVE && { ...LIVE, authDomain: `${LIVE.projectId}.firebaseapp.com` };
export const pkReady = (): boolean => import.meta.env.DEV || LIVE !== null;

type Rt = typeof import('firebase/database');
interface Session { rt: Rt; base: Database; uid: string; close(): Promise<void> }
/** Mỗi lần vào võ đài mở một phiên mới, rời thì xóa hẳn: lệnh còn tồn khi rớt mạng không thể gửi nhầm sang trận sau. */
let session: Promise<Session> | null = null, users = 0, leaving: Promise<void> = Promise.resolve();
async function openSession(): Promise<Session> {
  const [{ initializeApp, deleteApp }, au, rt] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/database')]);
  const cfg = EMULATED ? LOCAL : LIVE;
  if (!cfg) throw new LinkError('Máy chủ chưa mở cửa.');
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
  /** Cộng vào performance.now() thì ra giờ máy chủ. Không dựa vào đồng hồ của máy vì có máy chạy lệch cả chục phút. */
  private lag = Date.now() - performance.now();
  private constructor(private readonly rt: Rt, private readonly base: Database, private readonly root: DatabaseReference, private readonly place: Place, readonly room: string, readonly slot: string, readonly uid: string, private readonly stamp: string) {}

  /** room rỗng: tự tìm phòng chung đang có người mà còn chỗ. */
  static async join(room: string, name: string, look: string, place: Place = ARENA, card = ''): Promise<Link> {
    await leaving;
    const s = await timeout(connect());
    users++;
    // Không vào được cũng phải nhả kết nối, vì số kết nối của máy chủ có hạn
    try { return await Link.seat(s, room, name, look, place, card); } catch (e) { await (leaving = release()); throw e; }
  }
  /** Báo xấu theo mã sổ, khi không ngồi chung phòng: mở kết nối một lát rồi đóng. */
  static async accuse(who: string, why: number, name: string, say: string): Promise<boolean> {
    await leaving;
    try { const s = await timeout(connect()); users++; try { await timeout(s.rt.set(s.rt.ref(s.base, `report/${who}/${s.uid}`), { why, name: name.slice(0, 18), say: say.slice(0, 400), t: s.rt.serverTimestamp() }), 6000); } finally { await (leaving = release()); } return true; } catch { return false; }
  }
  private static async seat({ rt, base, uid }: Session, room: string, name: string, look: string, place: Place, card: string): Promise<Link> {
    type Seats = Record<string, { uid: string; t?: number }> | null;
    // Chỗ lâu không được làm mới là của người đã rớt mạng: coi như trống
    let skew = 0;
    const seats = async (code: string): Promise<Seats> => { const v = (await timeout(rt.get(rt.ref(base, `${place.root}/${code}/slots`)))).val() as Seats; skew = await clock(rt, base); return v; };
    const dead = (q: { t?: number }): boolean => typeof q.t !== 'number' || q.t < Date.now() + skew - PK.seatLost;
    const take = async (code: string, used: Seats): Promise<Link | null> => {
      const root = rt.ref(base, `${place.root}/${code}`);
      for (let i = 0; i < place.slots; i++) {
        const old = used?.[i], stamp = Array.from(crypto.getRandomValues(new Uint8Array(6)), (q) => q.toString(16).padStart(2, '0')).join(''), me = rt.child(root, `slots/${i}`), state = rt.child(root, `state/${i}`), box = rt.child(root, `mail/${i}`), say = rt.child(root, `say/${i}`), town = place === CITY, carded = place !== ARENA;
        if (old && !dead(old)) continue;
        try {
          if (old) await timeout(rt.remove(me));
          // Gửi liền một lượt trên cùng kết nối: ngồi vào và dặn máy chủ dọn hộ khi rớt mạng, không có khe hở ở giữa.
          // Luật từ chối nếu người khác vừa ngồi vào, khi đó thử chỗ kế tiếp
          await timeout(Promise.all([rt.set(me, { uid, s: stamp, name, look, ...(carded ? { card } : {}), t: rt.serverTimestamp() }), rt.onDisconnect(state).remove(), rt.onDisconnect(box).remove(), rt.onDisconnect(me).remove(), rt.remove(state), rt.remove(box), ...(town ? [rt.onDisconnect(say).remove(), rt.remove(say)] : [])]));
        } catch (e) {
          if (e instanceof LinkError) throw e;
          // Hai thẻ cùng trình duyệt chung tài khoản: phải rút lời dặn, kẻo lúc mình rời lại dọn mất chỗ của thẻ kia
          await timeout(Promise.all([state, box, me, ...(town ? [say] : [])].map((q) => rt.onDisconnect(q).cancel()))).catch(() => {});
          continue;
        }
        return new Link(rt, base, root, place, code, String(i), uid, stamp);
      }
      return null;
    };
    if (room) { const l = await take(room, await seats(room)); if (!l) throw new LinkError(place.full); return l; }
    let empty = '';
    for (let i = 1; i <= place.publicRooms; i++) {
      const code = `${place.prefix}${i}`, used = await seats(code), n = Object.values(used ?? {}).filter((q) => !dead(q)).length;
      if (n === 0) { empty ||= code; break; }
      if (n < place.slots) { const l = await take(code, used); if (l) return l; }
    }
    const l = empty ? await take(empty, await seats(empty)) : null;
    if (!l) throw new LinkError(place.packed);
    return l;
  }

  now(): number { return performance.now() + this.lag; }
  listen(on: LinkEvents): void {
    const { rt, root, slot } = this, child = (p: string): DatabaseReference => rt.child(root, p);
    const peer = (s: { key: string | null; val(): unknown }): void => { const v = s.val() as { name?: unknown; look?: unknown; uid?: unknown; card?: unknown } | null; if (s.key && s.key !== slot && typeof v?.name === 'string' && typeof v.look === 'string') on.join({ slot: s.key, name: v.name, look: v.look, uid: typeof v.uid === 'string' ? v.uid : '', card: typeof v.card === 'string' ? v.card : '' }); };
    const got = (s: { key: string | null; val(): unknown }): void => { if (!s.key || s.key === slot) return; const v = parseState(s.val()); if (v) on.state(s.key, v); };
    const said = (s: { key: string | null; val(): unknown }): void => { const v = s.val() as { m?: unknown } | null; if (s.key && s.key !== slot && typeof v?.m === 'string') on.say?.(s.key, v.m); };
    // Dấu giờ chứng tỏ còn ngồi đây
    const beat = setInterval(() => { rt.set(child(`slots/${slot}/t`), rt.serverTimestamp()).catch(() => {}); }, PK.seatBeat);
    this.off.push(
      () => clearInterval(beat),
      rt.onChildAdded(child('slots'), peer), rt.onChildRemoved(child('slots'), (s) => { if (s.key && s.key !== slot) on.leave(s.key); }),
      // Chỗ của mình mất hoặc đã sang tay người khác thì coi như rớt, kể cả khi chuyện đó xảy ra lúc còn đang tải
      rt.onValue(child(`slots/${slot}/s`), (s) => { if (s.val() !== this.stamp && !this.closed) on.lost(); }),
      rt.onChildAdded(child('state'), got), rt.onChildChanged(child('state'), got),
      rt.onValue(rt.ref(this.base, '.info/serverTimeOffset'), (s) => { this.lag = Date.now() + (Number(s.val()) || 0) - performance.now(); }),
      // Dấu giờ đổi mỗi hai mươi giây cũng báo về đây, nên bên nhận phải tự xem dung mạo có đổi thật không
      ...(on.dress ? [rt.onChildChanged(child('slots'), (s) => { const v = s.val() as { look?: unknown } | null; if (s.key && s.key !== slot && typeof v?.look === 'string') on.dress?.(s.key, v.look); })] : []),
      ...(on.bout ? [rt.onValue(child('meta'), (s) => on.bout?.(parseBout(s.val()), true), () => on.bout?.(null, false))] : []),
      rt.onChildAdded(child(`mail/${slot}`), (s) => { const v = s.val() as { f?: unknown; m?: unknown } | null, m = this.place === ARENA ? parseMail(v?.m) : null, c = this.place === CITY ? parseCall(v?.m) : null; void rt.remove(s.ref).catch(() => {}); if (typeof v?.f !== 'string') return; if (m) on.mail?.(v.f, m); if (c) on.call?.(v.f, c); if (this.place.root === 'cave' && typeof v.m === 'string') on.raw?.(v.f, v.m); }),
      ...(this.place.root === 'cave' ? [rt.onValue(child('meta'), (s) => on.meta?.(parseMeta(s.val()))), rt.onValue(child('foes'), (s) => { const v: unknown = s.val(); if (typeof v === 'string') on.foes?.(v); })] : []),
      ...(this.place === CITY ? [rt.onChildAdded(child('say'), said), rt.onChildChanged(child('say'), said)] : []),
      rt.onValue(rt.ref(this.base, '.info/connected'), (s) => { this.online = s.val() === true; if (s.val() === false && !this.closed) on.lost(); }),
    );
  }
  send(s: NetState): void { if (!this.closed) this.rt.set(this.rt.child(this.root, `state/${this.slot}`), packState(s, this.place.packet)).catch(() => {}); }
  /** Mã thư xoay vòng 100 ô: người nhận đọc xong là xóa, nên hộp thư không thể phình vô hạn. */
  mail(to: string, m: NetMail): void { this.post(to, packMail(m)); }
  call(to: string, c: Call): void { this.post(to, packCall(c)); }
  raw(to: string, m: string): void { this.post(to, m); }
  // ───────────── Võ đài ─────────────
  /** Ghi thẻ thể lệ. Luật chỉ nhận của chủ phòng, hoặc của người đang ngồi khi chủ phòng đã đi. */
  async postBout(m: BoutMeta): Promise<boolean> { if (this.closed) return false; try { await timeout(this.rt.set(this.rt.child(this.root, 'meta'), m), 6000); return true; } catch { return false; } }
  /** Người cuối cùng rời phòng thì xóa thẻ. */
  async dropBout(): Promise<void> { await this.rt.remove(this.rt.child(this.root, 'meta')).catch(() => {}); }
  /** Đổi dung mạo ngay tại chỗ đang ngồi. */
  dress(look: string): void { if (!this.closed) this.rt.update(this.rt.child(this.root, `slots/${this.slot}`), { look, t: this.rt.serverTimestamp() }).catch(() => {}); }
  // ───────────── Bí Cảnh ─────────────
  /** Những chỗ đang có người khác ngồi, không tính người đã rớt mạng từ lâu. */
  async others(): Promise<string[]> { const v = (await timeout(this.rt.get(this.rt.child(this.root, 'slots')))).val() as Record<string, { t?: number }> | null, skew = await clock(this.rt, this.base); return Object.entries(v ?? {}).filter(([k, q]) => k !== this.slot && typeof q.t === 'number' && q.t > Date.now() + skew - PK.seatLost).map(([k]) => k); }
  /**
   * Phòng của đạo lữ dùng lại mãi một mã, nên có thể còn thẻ phòng và gói quái của lần trước.
   * Có người dẫn thật thì theo; không thì người ngồi chỗ nhỏ dẫn. Hai máy cùng giành thì luật chỉ cho một máy ghi, máy kia đọc lại.
   */
  async pairUp(want: CaveMeta): Promise<CaveMeta | null> {
    for (let i = 0; i < 24; i++) {
      const m = await this.readMeta(), mates = await this.others();
      if (m && mates.includes(m.h)) return m;
      if (m?.h === this.slot || !mates.some((s) => s < this.slot) || i > 18) try { const mine = { ...want, h: this.slot }; await this.lead(mine); await timeout(this.rt.remove(this.rt.child(this.root, 'foes'))); return mine; } catch { /* người kia vừa dẫn trước, đọc lại */ }
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return null;
  }
  /** Trưởng đội đang đánh tới đâu, null nếu chưa có gói quái nào. */
  async readFoes(): Promise<{ t: number; end: number } | null> { return parseFoes((await timeout(this.rt.get(this.rt.child(this.root, 'foes')))).val()); }
  async readMeta(): Promise<CaveMeta | null> { return parseMeta((await timeout(this.rt.get(this.rt.child(this.root, 'meta')))).val()); }
  /** Nhận hoặc giao việc giữ quái. Rớt mạng thì máy chủ dọn hộ để người khác lên thay. */
  async lead(m: CaveMeta): Promise<void> {
    const { rt } = this, meta = rt.child(this.root, 'meta'), foes = rt.child(this.root, 'foes');
    if (this.closed) return;
    if (m.h === this.slot) await timeout(Promise.all([rt.set(meta, m), rt.onDisconnect(foes).remove(), rt.onDisconnect(meta).remove()]));
    else await timeout(Promise.all([rt.onDisconnect(foes).cancel(), rt.onDisconnect(meta).cancel(), rt.set(meta, m)]));
  }
  foes(raw: string): void { if (!this.closed) this.rt.set(this.rt.child(this.root, 'foes'), raw).catch(() => {}); }
  /** Người cuối cùng rời đội thì xóa phòng. */
  async closeRoom(): Promise<void> { await Promise.all(['foes', 'meta'].map((k) => this.rt.remove(this.rt.child(this.root, k)))).catch(() => {}); }
  private post(to: string, m: string): void { if (!this.closed) { const id = this.slot + String(this.letters++ % 100).padStart(2, '0'); this.rt.set(this.rt.child(this.root, `mail/${to}/${id}`), { f: this.slot, m }).catch(() => {}); } }
  /** Trả về false nếu máy chủ không nhận (nói quá nhanh hoặc rớt mạng). */
  async say(text: string): Promise<boolean> { if (this.closed) return false; try { await timeout(this.rt.set(this.rt.child(this.root, `say/${this.slot}`), { m: text, t: this.rt.serverTimestamp() }), 5000); return true; } catch { return false; } }
  /** Để lại thẻ tu sĩ: lúc mình vắng mặt, người khác vẫn thấy mình ngồi thiền trong thành. */
  async leaveCard(name: string, look: string, card: string): Promise<void> { await this.rt.set(this.rt.ref(this.base, `cards/${this.uid}`), { name, look, card, t: this.rt.serverTimestamp() }).catch(() => {}); }
  /** Những người ghé thành gần đây nhất. */
  async absent(n: number): Promise<Omit<Peer, 'slot'>[]> {
    const { rt } = this;
    try {
      const q = await timeout(rt.get(rt.query(rt.ref(this.base, 'cards'), rt.orderByChild('t'), rt.limitToLast(Math.min(12, n))))), out: Omit<Peer, 'slot'>[] = [];
      q.forEach((s) => { const v = s.val() as Record<string, unknown>; if (s.key && s.key !== this.uid && typeof v.name === 'string' && typeof v.look === 'string') out.unshift({ uid: s.key, name: v.name, look: v.look, card: String(v.card ?? '') }); });
      return out;
    } catch { return []; }
  }
  /** Rút thẻ khỏi thành: không ngồi lại khi vắng mặt nữa. */
  async takeCard(): Promise<void> { await this.rt.remove(this.rt.ref(this.base, `cards/${this.uid}`)).catch(() => {}); }
  async report(who: string, why: number, name: string, say: string): Promise<boolean> { try { await timeout(this.rt.set(this.rt.ref(this.base, `report/${who}/${this.uid}`), { why, name, say: say.slice(0, 400), t: this.rt.serverTimestamp() }), 6000); return true; } catch { return false; } }
  leave(): Promise<void> {
    if (!this.closed) { this.closed = true; for (const f of this.off) f(); leaving = this.depart(); }
    return leaving;
  }
  private async depart(): Promise<void> {
    const { rt, root, slot } = this;
    // Mất mạng thì thôi: máy chủ tự dọn chỗ ngồi khi thấy kết nối đứt (onDisconnect)
    if (this.online) try { await timeout(Promise.all([rt.remove(rt.child(root, `state/${slot}`)), rt.remove(rt.child(root, `mail/${slot}`)), ...(this.place === CITY ? [rt.remove(rt.child(root, `say/${slot}`))] : [])]).then(() => rt.remove(rt.child(root, `slots/${slot}`))), 1500); } catch { /* như trên */ }
    await release();
  }
}
/** Độ lệch giữa đồng hồ máy chủ và máy này, ms. Chỉ có sau khi đã nối được. */
function clock(rt: Rt, base: Database): Promise<number> { return timeout(new Promise((ok) => { rt.onValue(rt.ref(base, '.info/serverTimeOffset'), (s) => ok(Number(s.val()) || 0), { onlyOnce: true }); })); }
function timeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new LinkError('Không nối được máy chủ. Kiểm tra mạng rồi thử lại.')), ms))]);
}
