import * as THREE from 'three';
import { wrapAngle } from '../core/math';
import { CALL_RULES, callRoom, type Rule } from '../core/bout';
import { TOUCH } from '../engine/device';
import { parseAvatar } from '../entities/Avatar';
import { folkStyle } from '../entities/rigStyles';
import { RemoteFoe } from '../entities/RemoteFoe';
import type { Link, Peer } from '../net/link';
import { npcNamed } from '../core/npcs';
import { cleanChat, ELDERS, parseCard, peerName, TOWN, type Card } from '../net/town';
import { FLAG } from '../net/wire';
import { MATS } from '../world/areas/WildLands';
import type { GameContext } from './context';
import { Mirror } from './Mirror';

/** live: đang ở đây. away: người chơi vắng mặt, để lại thân ngồi thiền. elder: trưởng lão của thành, nhân vật của game. */
export interface Soul { id: string; kind: 'live' | 'away' | 'elder'; uid: string; name: string; title: string; card: Card; line: string; /** Nhân vật người ấy chọn, null là nhân vật của game. */ hero: number | null; foe: RemoteFoe }
export interface TownEvents { say(soul: Soul | null, text: string): void; invited(soul: Soul, room: string): void; answer(soul: Soul, yes: boolean, room: string): void; change(): void }

const parse = (raw: string): unknown => { try { return JSON.parse(raw); } catch { return null; } };
const HEAD = new THREE.Vector3();

const BLOCK_KEY = 'than-kiem-luc.chan';
/** Danh sách chặn chỉ nằm trên máy này. */
export const blocked = {
  list(): { uid: string; name: string }[] { try { const v: unknown = JSON.parse(localStorage.getItem(BLOCK_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((q): q is { uid: string; name: string } => typeof q?.uid === 'string' && typeof q?.name === 'string').slice(-100) : []; } catch { return []; } },
  has(uid: string): boolean { return uid !== '' && this.list().some((q) => q.uid === uid); },
  set(uid: string, name: string, on: boolean): void { const l = this.list().filter((q) => q.uid !== uid); if (on) l.push({ uid, name }); try { localStorage.setItem(BLOCK_KEY, JSON.stringify(l.slice(-100))); } catch { /* trình duyệt chặn bộ nhớ */ } },
};

/** Tiên Thành: thấy nhau đi lại, xem thẻ, nói chuyện, rủ tỷ thí. Không ai gây sát thương cho ai. */
export class Town extends Mirror {
  readonly souls = new Map<string, Soul>();
  onLost: () => void = () => {};
  private readonly peers = new Map<string, Peer>();
  private readonly lastSay = new Map<string, number>();
  /** Lời mời mình đã gửi: chỗ → mã phòng. Câu trả lời không ứng với lời mời nào thì bỏ. */
  private readonly asked = new Map<string, { room: string; at: number }>();
  private readonly invites = new Map<string, number>();
  private seats: (string | null)[] = MATS.map(() => null);
  private said = -1e9;
  private slow = 0;
  constructor(ctx: GameContext, link: Link, name: string, private readonly on: TownEvents, /** Tên chỗ này trong lời báo. */ private readonly where = 'thành') { super(ctx, link, name, TOWN); }

  /** Dựng những người ngồi thiền trước khi vào, để lúc chơi không bị khựng. */
  async prepare(): Promise<void> {
    const max = TOUCH ? TOWN.sittersTouch : TOWN.sitters, away = await this.link.absent(max + TOWN.slots);
    // Người giao việc luôn có mặt, rồi mới tới thân ngồi thiền của người chơi vắng mặt
    const seat = (l: typeof ELDERS): void => { for (const e of l) if (this.sitting < Math.min(max, MATS.length)) this.sit({ kind: 'elder', uid: '', name: e.name, title: e.title, card: e.card, line: e.line }, e.look, e.id); };
    seat(ELDERS.filter((e) => npcNamed(e.name)));
    for (const p of away.filter((q) => !blocked.has(q.uid)).slice(0, max - this.sitting)) this.sit({ kind: 'away', uid: p.uid, name: peerName(p.name), title: 'Đang bế quan', card: parseCard(p.card), line: '' }, p.look);
    seat(ELDERS.filter((e) => !npcNamed(e.name)));
  }
  private get sitting(): number { return this.seats.filter((s) => s !== null).length; }
  private sit(q: Omit<Soul, 'id' | 'foe' | 'hero'>, look: string, folk = ''): void {
    // Ngồi từ giữa ra hai bên
    const k = [2, 3, 1, 4, 0, 5].find((i) => this.seats[i] === null);
    if (k === undefined) return;
    const m = MATS[k], id = `ngoi${k}`, av = parseAvatar(parse(look)), foe = new RemoteFoe(this.ctx, id, q.name, folkStyle(folk) ?? av, () => {}, TOWN);
    foe.place(m.x, m.z, m.yaw);
    foe.pos.y += 0.055; foe.prev.copy(foe.pos);
    foe.rig.setVisible(true);
    foe.rig.playFor('meditate', 1.4, true, 0);
    foe.poseRig(1.4); foe.interpolate(1, 0.016);
    this.seats[k] = id;
    this.souls.set(id, { ...q, id, foe, hero: folk ? null : av.hero });
  }
  private rise(id: string): void {
    const s = this.souls.get(id);
    if (!s) return;
    this.souls.delete(id);
    const k = this.seats.indexOf(id);
    if (k >= 0) this.seats[k] = null;
    s.foe.dispose();
    this.on.change();
  }

  start(): void {
    this.link.listen({
      join: (p) => { this.drop(p.slot); this.waiting.set(p.slot, { p, at: performance.now() }); }, leave: (s) => { this.waiting.delete(s); this.drop(s, true); },
      state: (s, v) => this.foes.get(s)?.hear(v), lost: () => this.onLost(),
      say: (slot, raw) => {
        const s = this.souls.get(slot), now = performance.now(), text = cleanChat(raw);
        // Nói dồn dập hơn luật cho phép nghĩa là máy bên kia đã bị sửa
        if (!s || !text || blocked.has(s.uid) || now - (this.lastSay.get(slot) ?? -1e9) < TOWN.chatEvery * 0.5) return;
        this.lastSay.set(slot, now);
        this.on.say(s, text);
      },
      call: (from, c) => {
        const s = this.souls.get(from), now = performance.now();
        if (!s || blocked.has(s.uid)) return;
        if (c.k === 'i') { if (now - (this.invites.get(from) ?? -1e9) < 5000) return; this.invites.set(from, now); this.on.invited(s, c.room); return; }
        const a = this.asked.get(from);
        if (!a || a.room !== c.room || now - a.at > TOWN.inviteLife + 5000) return;
        this.asked.delete(from);
        this.on.answer(s, c.k === 'y', c.room);
      },
    });
  }
  protected join(p: Peer): void {
    const name = peerName(p.name);
    for (const s of [...this.souls.values()]) if (s.kind === 'away' && s.uid === p.uid) this.rise(s.id);
    const av = parseAvatar(parse(p.look)), foe = new RemoteFoe(this.ctx, p.slot, name, av, (f, e) => this.replay(f, e), TOWN);
    this.foes.set(p.slot, foe);
    this.peers.set(p.slot, p);
    this.souls.set(p.slot, { id: p.slot, kind: 'live', uid: p.uid, name, title: `Đang ở trong ${this.where}`, card: parseCard(p.card), line: '', hero: av.hero, foe });
    this.ctx.events.emit('notice', { text: `${name} vừa vào ${this.where}`, tone: 'info' });
    this.on.change();
  }
  protected drop(slot: string, stay = false): void {
    const s = this.souls.get(slot), p = this.peers.get(slot);
    if (!s) return;
    this.unboard(slot);
    this.foes.delete(slot); this.souls.delete(slot); this.peers.delete(slot); this.asked.delete(slot);
    s.foe.dispose();
    this.ctx.events.emit('notice', { text: `${s.name} đã rời ${this.where}`, tone: 'info' });
    // Còn thẻ trong thành thì ngồi xuống thiền, như lúc ai đó vừa ghé
    if (stay && this.where === 'thành' && p && !blocked.has(p.uid)) void this.link.absent(TOWN.slots).then((l) => { if (!this.gone && l.some((q) => q.uid === p.uid) && ![...this.souls.values()].some((q) => q.uid === p.uid)) this.sit({ kind: 'away', uid: p.uid, name: s.name, title: 'Đang bế quan', card: s.card, line: '' }, p.look); this.on.change(); });
    this.on.change();
  }
  private gone = false;

  // ───────────── Nói chuyện, mời ─────────────
  /** Trả về câu giải thích nếu không gửi được. */
  async say(raw: string): Promise<string | null> {
    const text = cleanChat(raw), now = performance.now();
    if (!text) return null;
    if (now - this.said < TOWN.chatEvery) return 'Nói chậm lại một chút, đạo hữu.';
    this.said = now;
    if (!(await this.link.say(text))) return 'Lời chưa gửi được, thử lại sau.';
    this.on.say(null, text);
    return null;
  }
  invite(s: Soul, cave = false, law: Rule = CALL_RULES[0]): void {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join(''), room = cave ? `bc${id}` : callRoom(id, law);
    this.asked.set(s.id, { room, at: performance.now() });
    this.link.call(s.id, { k: 'i', room });
  }
  answer(s: Soul, yes: boolean, room: string): void { this.link.call(s.id, { k: yes ? 'y' : 'n', room }); }
  get people(): number { return this.foes.size + 1; }
  /** Người trong tầm nói chuyện, ưu tiên người đang ở trước mặt. */
  near(range = 3.2): Soul | null {
    const p = this.ctx.player;
    let best: Soul | null = null, score = Infinity;
    for (const s of this.souls.values()) {
      const d = s.foe.distTo(p.pos), k = d + Math.abs(wrapAngle(p.yawTo(s.foe.pos) - p.yaw)) * 0.9;
      if (d < range && k < score && s.foe.rig.root.visible) { score = k; best = s; }
    }
    return best;
  }
  /** Điểm ngay trên đầu, để treo tên và lời nói. */
  static head(s: Soul, out = HEAD): THREE.Vector3 { return out.copy(s.foe.renderPos).setY(s.foe.renderPos.y + s.foe.liftY + (s.kind !== 'live' || s.foe.flags & (FLAG.zen | FLAG.sit) ? 1.25 : 2.05)); }

  // ───────────── Mỗi nhịp ─────────────
  update(dt: number): void {
    this.admit();
    this.stepFoes(dt);
    // Người ngồi thiền gần như bất động: tính một phần ba số nhịp là đủ
    if (++this.slow % 3 === 0) for (const s of this.souls.values()) if (s.kind !== 'live') s.foe.poseRig(dt * 3);
  }
  render(alpha: number, dt: number): void {
    this.renderFoes(alpha, dt);
    for (const s of this.souls.values()) if (s.kind !== 'live') s.foe.interpolate(1, dt);
  }
  override async stop(): Promise<void> {
    this.gone = true;
    for (const s of this.souls.values()) s.foe.dispose();
    this.souls.clear();
    await super.stop();
  }
}
