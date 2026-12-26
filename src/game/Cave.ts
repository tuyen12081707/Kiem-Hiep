import * as THREE from 'three';
import { CAVE, CAVES, GRIT, caveFights, cavePower, HIT, MOB, packFoes, packHits, parseFoes, parseHits, type CaveId, type CaveMeta, type CaveRule, type MobEvent, type MobHit, type Pack } from '../core/cave';
import { ELEMENT_INFO, ENEMIES } from '../core/balance';
import type { EnemyKind } from '../core/types';
import type { Actor } from '../entities/Actor';
import { parseAvatar } from '../entities/Avatar';
import type { Enemy } from '../entities/EnemyFactory';
import { RemoteFoe } from '../entities/RemoteFoe';
import type { Link, Peer } from '../net/link';
import { parseCard, peerName, type Card } from '../net/town';
import type { GameContext } from './context';
import type { Encounters } from './Encounters';
import { ALONE, Mirror } from './Mirror';

export interface Mate { slot: string; name: string; card: Card; foe: RemoteFoe }
export interface CaveHooks { /** Bắt đầu một lượt: dọn cảnh rồi dựng lại quân. */ reset(): void; ended(won: boolean): void; lost(why: string): void; change(): void }
const KINDS = Object.keys(ENEMIES) as EnemyKind[];
/** Quái gần thì đáng đánh hơn, kẻ vừa đánh nó thì càng đáng đánh. */
const GRUDGE = 4;

/**
 * Bí Cảnh cho một tới ba người. Máy trưởng đội giữ quái: đi đâu, nhắm ai, còn bao nhiêu máu.
 * Máy khác vung lại đúng đòn đó và tự phân xử lên chính mình, nên né và gạt vẫn chuẩn theo mắt nhìn dù mạng trễ.
 */
export class Cave extends Mirror {
  readonly mates = new Map<string, Mate>();
  readonly solo: boolean;
  phase: 'play' | 'won' | 'lost' = 'play';
  /** Còn bao lâu nữa thì đứng dậy, giây. */
  downT = 0;
  clock = 0;
  private endT = 0;
  private leader: string;
  private nextId = 1;
  private readonly byId = new Map<number, Enemy>();
  private readonly scaled = new Set<Enemy>();
  private readonly think = new Map<Enemy, number>();
  private readonly grudge = new Map<Enemy, Actor>();
  private mobEvents: { e: MobEvent; sends: number }[] = [];
  private mobSeq = 0;
  private heardSeq = -1;
  private readonly hits = new Map<number, MobHit>();
  private inbox: { from: string; l: MobHit[] }[] = [];
  private foesT = 0;
  private hitT = 0;
  private lastFoes = '';
  private lastPack: Pack | null = null;
  private news: Pack | null = null;
  private heardAt = performance.now();
  private warned = false;
  private gone = false;
  private readonly known = new Set<number>();

  constructor(ctx: GameContext, link: Link | null, name: string, public meta: CaveMeta, private readonly fightsNow: Encounters, private readonly hooks: CaveHooks) {
    super(ctx, link ?? ALONE, name, CAVE);
    this.solo = link === null;
    this.leader = meta.h;
  }
  get def(): (typeof CAVES)[CaveId] { return CAVES[this.meta.c]; }
  get power(): number { return cavePower(this.meta.g); }
  get rule(): CaveRule { return this.def.rule ?? {}; }

  /** Song Tu Cảnh: 1 là đang kề vai, -1 là xa nhau, 0 là nơi khác hoặc người kia chưa tới. */
  bond: -1 | 0 | 1 = 0;
  private tie(): void {
    const b = this.rule.bond, was = this.bond, { player, vfx } = this.ctx, mates = [...this.foes.values()].filter((f) => f.alive);
    this.bond = !b || !mates.length || !player.alive ? 0 : mates.some((f) => f.distTo(player.pos) < b.near + (was === 1 ? 1 : 0)) ? 1 : -1;
    if (this.bond === 1 && was !== 1) vfx.ring(player.pos.x, player.pos.y, player.pos.z, 2.4, new THREE.Color(this.def.css), 0.6);
  }
  /** Kề vai thì mạnh hơn, xa nhau thì nội lực ngừng hồi. */
  get zeal(): number { return (this.bond > 0 ? 1 + (this.rule.bond?.power ?? 0) : 1) * (1 + GRIT.power * this.grit); }
  /** Tầng khổ luyện của mình ở nơi này: đánh đau hơn, chịu đòn khỏe hơn. */
  get grit(): number { return this.def.raid || this.def.war ? 0 : this.ctx.player.hold.grit[this.meta.c] ?? 0; }
  get guard(): number { return 1 - GRIT.guard * this.grit; }
  /** Đã đi được mấy phần, 0 tới 1. Đánh dở Boss thì tính theo máu đã mất. */
  get along(): number { const s = this.fightsNow.states(), b = this.fightsNow.boss; return s.length ? Math.min(1, (s.filter((v) => v === 2).length + (b && b.maxHp > 0 ? Math.max(0, 1 - b.hp / b.maxHp) : 0)) / s.length) : 0; }
  get breath(): number { return this.bond < 0 ? 0 : this.rule.regen ?? 1; }

  // ───────────── Thiên tai riêng của từng nơi ─────────────
  private calamityT = 3;
  private traps: { t: number; x: number; z: number; r: number; damage: number; c: THREE.Color; look: 'bolt' | 'shard' | 'fire' }[] = [];
  /** Vòng cảnh báo rồi nổ. Mỗi máy tự tính cho người chơi của mình, bước ra khỏi vòng là thoát. */
  private trap(x: number, z: number, r: number, damage: number, c: THREE.Color, look: 'bolt' | 'shard' | 'fire', wait: number): void {
    this.ctx.vfx.warnCircle(x, this.ctx.collision.heightAt(x, z), z, r, c, wait);
    this.traps.push({ t: wait, x, z, r, damage, c, look });
  }
  private calamity(dt: number): void {
    const { ctx } = this, { player } = ctx, h = this.rule.hazard;
    if (h && this.phase === 'play' && player.alive && ctx.enemies.some((e) => e.alive && e.alerted) && (this.calamityT -= dt) <= 0) {
      this.calamityT = h.every;
      const look = this.rule.element === 'thuy' ? 'shard' : this.rule.element === 'hoa' ? 'fire' : 'bolt';
      for (let i = 0; i < h.count; i++) {
        const a = Math.random() * Math.PI * 2, d = i ? 2.5 + Math.random() * 3 : 0;
        this.trap(player.pos.x + Math.sin(a) * d, player.pos.z + Math.cos(a) * d, h.radius, h.damage, new THREE.Color(h.css), look, 1.05 + i * 0.16);
      }
    }
    for (let i = this.traps.length - 1; i >= 0; i--) if ((this.traps[i].t -= dt) <= 0) this.blow(this.traps.splice(i, 1)[0]);
  }
  private blow(t: { x: number; z: number; r: number; damage: number; c: THREE.Color; look: string }): void {
    const { player, spells, vfx, collision, engine, cam, events } = this.ctx, y = collision.heightAt(t.x, t.z), at = new THREE.Vector3(t.x, y, t.z);
    if (t.look === 'bolt') { spells.bolt(new THREE.Vector3(t.x + 2, y + 14, t.z - 2), at, t.c, 0.3, 0.36); this.ctx.sound('thunder', at, 0.5); }
    else if (t.look === 'shard') { spells.shard(t.x, t.z, t.r * 1.2, t.c, 0.8); this.ctx.sound('swordFall', at, 0.6); }
    else { spells.pillar(t.x, y, t.z, t.r * 0.45, 4, t.c, 0.5); this.ctx.sound('hitHeavy', at, 0.6); }
    vfx.ring(t.x, y, t.z, t.r * 1.15, t.c, 0.4); vfx.sparks(at.setY(y + 0.4), t.c, 16, 7);
    if (!player.alive || player.invuln > 0 || player.pos.y + player.liftY - y > 1.5 || Math.hypot(player.pos.x - t.x, player.pos.z - t.z) > t.r + 0.2) return;
    // Thiên tai làm đau chứ không kết liễu
    const amount = Math.min(Math.round(player.maxHp * t.damage), Math.max(0, Math.ceil(player.hp) - 1));
    player.hp -= amount;
    player.onHurt(player.pos, amount, false);
    engine.hurtFlash(0.5); cam.shake(0.35);
    events.emit('damage', { pos: player.center(), amount, multiplier: 1, toPlayer: true, outcome: 'hit', critical: false });
  }
  /** Một kẻ địch vừa ngã. */
  fell(e: Enemy): void { if (this.rule.burst && !e.def.boss) this.trap(e.pos.x, e.pos.z, 2.6, 0.16, new THREE.Color(ELEMENT_INFO[e.element].color), 'fire', 1); }
  /** Máy này chỉ nghe theo trưởng đội. */
  get guest(): boolean { return !this.solo && this.leader !== this.link.slot; }
  get leaderName(): string { return this.guest ? this.mates.get(this.leader)?.name ?? 'trưởng đội' : this.name; }
  get party(): Actor[] { return [this.ctx.player, ...this.foes.values()]; }

  // ───────────── Quái ─────────────
  /** Dựng quân cho lượt này. Mọi máy dựng cùng thứ tự nên số hiệu trùng nhau. */
  muster(): void {
    this.phase = 'play'; this.downT = this.endT = this.clock = 0; this.nextId = 1; this.heardSeq = -1; this.lastFoes = ''; this.lastPack = this.news = null;
    for (const m of [this.byId, this.think, this.grudge, this.hits] as Map<unknown, unknown>[]) m.clear();
    this.calamityT = 3; this.traps = [];
    this.scaled.clear(); this.known.clear(); this.mobEvents = []; this.inbox = [];
    this.ctx.world.area.portal && (this.ctx.world.area.portal.active = false);
  }
  fights(): ReturnType<typeof caveFights> { return caveFights(this.meta.c); }
  /** Gọi cho mọi kẻ địch vừa sinh ra. */
  enlist(e: Enemy, id = this.nextId): void { e.netId = id; this.nextId = Math.max(this.nextId, id + 1); this.byId.set(id, e); }

  prey(e: Enemy): Actor {
    const { player } = this.ctx;
    if (!this.foes.size) return player;
    if (this.guest) return e.aim?.alive ? e.aim : player;
    const now = performance.now();
    if (e.aim?.alive && now < (this.think.get(e) ?? 0)) return e.aim;
    this.think.set(e, now + 1800 + Math.random() * 900);
    const list = this.party.filter((p) => p.alive), mad = this.grudge.get(e), far = (p: Actor): number => e.distTo(p.pos) - (p === mad ? GRUDGE : 0);
    e.aim = list.length ? list.reduce((a, b) => (far(b) < far(a) ? b : a)) : player;
    this.grudge.delete(e);
    return e.aim;
  }
  private slotOf(a: Actor | null): number { return !a || a === this.ctx.player ? Number(this.link.slot) : Number((a as RemoteFoe).slot); }
  private actorOf(slot: number): Actor { return String(slot) === this.link.slot ? this.ctx.player : this.foes.get(String(slot)) ?? this.ctx.player; }
  /** Trưởng đội: ghi việc quái vừa làm để đồng đội diễn lại. */
  note(e: Enemy, kind: 'a' | 'h', arg: string | number): void { if (this.solo || this.guest || this.mobEvents.length > 50) return; this.mobEvents.push({ e: [++this.mobSeq, e.netId, kind, arg, this.slotOf(e.aim)], sends: 0 }); }

  // ───────────── Thành viên đánh trúng quái ─────────────
  private tally(e: Enemy, dmg: number, posture: number, flag: number): void {
    const h = this.hits.get(e.netId) ?? [e.netId, 0, 0, 0];
    h[1] += dmg; h[2] += posture; h[3] |= flag;
    this.hits.set(e.netId, h);
  }
  /** Điểm góp lên Thiên Yêu: hạ trọn một con đúng tầm một người là 100. */ points = 0;
  count(e: Enemy, dmg: number): void { if ((this.def.raid || this.def.war) && e.def.boss && this.phase === 'play') this.points += (Math.min(dmg, e.hp) / e.maxHp) * (1 + CAVE.hpPerMate * this.foes.size) * 100; }
  hit(e: Enemy, dmg: number): number { this.count(e, dmg); this.tally(e, dmg, 0, dmg > e.maxHp * 0.06 ? HIT.heavy : 0); e.hp = Math.max(1, e.hp - dmg); return dmg; }
  press(e: Enemy, posture: number): void { this.tally(e, 0, posture, 0); }
  finish(e: Enemy): void { this.tally(e, 0, 0, HIT.exec); }
  private take(from: string, l: MobHit[]): void {
    const foe = this.foes.get(from), { combat } = this.ctx;
    if (!foe) return;
    for (const [id, dmg, posture, flags] of l) {
      const e = this.byId.get(id);
      if (!e?.alive) continue;
      e.alert();
      this.grudge.set(e, foe);
      if (dmg > 0) combat.hurt(e, dmg, foe);
      if (!e.alive) continue;
      if (flags & HIT.exec && e.brokenT > 0) e.recoverFromBroken();
      else if (posture > 0 && e.addPosture(posture)) e.onBroken();
      else if (dmg > 0) e.onHurt(foe.pos, dmg, (flags & HIT.heavy) > 0);
    }
  }

  // ───────────── Gói quái ─────────────
  private pack(): Pack {
    const mobs: Pack['mobs'] = [], idle: number[] = [];
    for (const [id, e] of this.byId) {
      if (!e.alive) continue;
      if (!e.alerted) { idle.push(id); continue; }
      mobs.push({ id, kind: KINDS.indexOf(e.kind), x: e.pos.x, z: e.pos.z, yaw: e.yaw, hp: Math.ceil(e.hp), max: e.maxHp, posture: e.posture / e.maxPosture, flags: MOB.alert | (e.brokenT > 0 ? MOB.broken : 0) | (e.hiding ? MOB.stealth : 0), aim: this.slotOf(e.aim) });
    }
    return { t: this.clock * 1000, run: this.meta.n, end: this.phase === 'won' ? 1 : this.phase === 'lost' ? 2 : 0, fights: this.fightsNow.states(), idle, mobs, events: this.mobEvents.map((q) => q.e) };
  }
  private hear(p: Pack): void {
    if (!this.guest || p.run !== this.meta.n) return;
    this.heardAt = performance.now(); this.warned = false;
    // Vừa vào mà lượt này đã xong: không nhận thắng thua của trận mình không đánh, chờ lượt sau
    if (!this.lastPack && !this.news && p.end) return;
    if (!this.lastPack) this.heardSeq = Math.max(this.heardSeq, ...p.events.map((e) => e[0]), 0);
    this.news = p;
  }
  /** Áp gói mới nhất của trưởng đội, mỗi nhịp dựng thêm nhiều nhất một con để không giật. */
  private apply(p: Pack): void {
    const { ctx } = this;
    this.clock = Math.max(this.clock, p.t / 1000);
    this.fightsNow.sync(p.fights);
    let built = false;
    const here = new Set([...p.idle, ...p.mobs.map((m) => m.id)]);
    for (const m of p.mobs) {
      let e = this.byId.get(m.id);
      if (!e) {
        const kind = KINDS[m.kind];
        if (!kind || built || this.known.has(m.id)) continue;
        built = true;
        this.nextId = m.id;
        e = ctx.spawnEnemy(kind, m.x, m.z);
      }
      this.known.add(m.id);
      if (!e.alive) continue;
      e.alert();
      e.maxHp = m.max; e.hp = Math.max(1, Math.min(m.hp, m.max) - (this.hits.get(m.id)?.[1] ?? 0)); e.posture = e.maxPosture * m.posture;
      e.aim = this.actorOf(m.aim);
      e.goal = { x: m.x, z: m.z, yaw: m.yaw };
      if (m.flags & MOB.broken) { if (e.brokenT <= 0) e.onBroken(); } else if (e.brokenT > 0 && e.brokenT < 2.4) e.brokenT = 0;
      e.setStealth((m.flags & MOB.stealth) > 0);
    }
    for (const ev of p.events) {
      if (ev[0] <= this.heardSeq) continue;
      this.heardSeq = ev[0];
      const e = this.byId.get(ev[1]);
      if (!e?.alive) continue;
      e.aim = this.actorOf(ev[4]);
      if (ev[2] === 'a') e.mimic(String(ev[3])); else e.flinchNow(ev[3] === 1);
    }
    for (const [id, e] of this.byId) {
      if (here.has(id)) continue;
      this.byId.delete(id);
      if (!e.alive) continue;
      // Đã thấy nó đánh nhau thì là vừa chết; chưa từng thấy thì đã bị dọn từ trước khi mình vào
      if (this.known.has(id)) { e.hp = 0; e.alive = false; e.attack = null; e.onDeath(); } else { e.alive = false; e.gone = true; }
    }
    if (p.end && this.phase === 'play') this.conclude(p.end === 1);
  }

  // ───────────── Đội ─────────────
  start(): void {
    this.link.listen({
      join: (p) => { this.leave(p.slot); this.waiting.set(p.slot, { p, at: performance.now() }); }, leave: (s) => { this.waiting.delete(s); this.leave(s); this.succeed(s); },
      state: (s, v) => this.foes.get(s)?.hear(v), lost: () => this.hooks.lost('Mất kết nối với bí cảnh'),
      raw: (from, m) => { if (!this.guest && this.inbox.length < 60) this.inbox.push({ from, l: parseHits(m) }); },
      foes: (raw) => { const p = parseFoes(raw); if (p) this.hear(p); },
      meta: (m) => { if (!m || this.gone) return; const again = m.n !== this.meta.n; this.meta = m; if (m.h !== this.leader) this.crown(m.h); if (again) this.hooks.reset(); },
    });
  }
  private crown(slot: string): void {
    const was = this.guest;
    this.leader = slot;
    this.heardAt = performance.now();
    if (was && !this.guest) {
      // Lên thay: quái tự nghĩ trở lại từ đúng chỗ đang đứng
      for (const e of this.byId.values()) { e.goal = null; this.scaled.add(e); }
      this.hits.clear();
      this.lastFoes = '';
      this.mobSeq = Math.max(this.mobSeq, this.heardSeq + 100);
      this.ctx.events.emit('notice', { text: 'Bạn lên làm trưởng đội', tone: 'info' });
    }
    this.hooks.change();
  }
  /** Trưởng đội rời đi: người ngồi chỗ nhỏ nhất còn lại lên thay. */
  private succeed(left: string): void {
    if (this.solo || this.gone || left !== this.leader) return;
    const rest = [this.link.slot, ...this.foes.keys(), ...this.waiting.keys()].sort();
    if (rest[0] !== this.link.slot) { this.leader = rest[0]; return; }
    this.crown(this.link.slot);
    this.meta = { ...this.meta, h: this.link.slot };
    void this.link.lead(this.meta).catch(() => {});
  }
  /** Tab bị ẩn thì trình duyệt cho chạy rất chậm, giao quái cho người khác giữ. */
  yield(): void {
    const next = [...this.foes.keys()].sort()[0];
    if (this.solo || this.guest || !next) return;
    this.meta = { ...this.meta, h: next };
    this.leader = next;
    this.heardSeq = this.mobSeq; this.lastPack = null; this.heardAt = performance.now();
    void this.link.lead(this.meta).catch(() => {});
  }
  /** Trưởng đội cho cả đội đi lại từ đầu. */
  again(): void {
    if (this.guest) return;
    this.meta = { ...this.meta, n: this.meta.n + 1 };
    if (!this.solo) void this.link.lead(this.meta).catch(() => {});
    this.hooks.reset();
  }
  protected join(p: Peer): void {
    let look: unknown = null;
    try { look = JSON.parse(p.look); } catch { /* dung mạo hỏng thì dùng mặc định */ }
    const name = peerName(p.name), foe = new RemoteFoe(this.ctx, p.slot, name, parseAvatar(look), (f, e) => this.replay(f, e), CAVE);
    this.foes.set(p.slot, foe);
    this.mates.set(p.slot, { slot: p.slot, name, card: parseCard(p.card), foe });
    this.ctx.events.emit('notice', { text: `${name} vào bí cảnh`, tone: 'info' });
    this.hooks.change();
  }
  private leave(slot: string): void {
    const m = this.mates.get(slot);
    if (!m) return;
    this.unboard(slot);
    this.foes.delete(slot); this.mates.delete(slot);
    for (const e of this.byId.values()) if (e.aim === m.foe) e.aim = null;
    m.foe.dispose();
    this.ctx.events.emit('notice', { text: `${m.name} đã rời bí cảnh`, tone: 'info' });
    this.hooks.change();
  }

  // ───────────── Mỗi nhịp ─────────────
  died(): void { this.downT = CAVE.down; }
  /** Có đồng đội đang đứng cạnh để đỡ mình dậy. */
  get helped(): boolean { const { player } = this.ctx; return !player.alive && [...this.foes.values()].some((f) => f.alive && f.distTo(player.pos) < CAVE.helpRange); }
  private conclude(won: boolean): void { this.phase = won ? 'won' : 'lost'; this.endT = won ? 2.6 : 2; }
  update(dt: number): void {
    const { player } = this.ctx;
    this.admit();
    this.stepFoes(dt);
    this.calamity(dt);
    this.tie();
    if (this.phase === 'play' || this.phase === 'won') {
      if (!player.alive && this.downT > 0 && (this.foes.size || this.phase === 'won') && [...this.foes.values()].some((f) => f.alive) && (this.downT -= dt * (this.helped ? CAVE.help : 1)) <= 0) this.rise();
    }
    if (this.phase === 'play') this.clock += dt;
    if (this.rule.limit && this.phase === 'play' && this.clock >= this.rule.limit && (!this.guest || this.clock > this.rule.limit + 3)) this.conclude(false);
    if (this.endT > 0 && (this.endT -= dt) <= 0) { if (this.phase === 'won' && !player.alive) this.rise(); this.hooks.ended(this.phase === 'won'); }
    if (this.guest) {
      if (this.news) { const p = this.news; this.news = null; this.apply(p); this.lastPack = p; }
      const quiet = performance.now() - this.heardAt;
      if (quiet > CAVE.silent / 2 && !this.warned) { this.warned = true; this.ctx.events.emit('notice', { text: 'Đang chờ trưởng đội…', tone: 'warn' }); }
      if ((this.hitT -= dt) <= 0 && this.hits.size) { this.hitT = 0.09; this.report(); }
      return;
    }
    for (const { from, l } of this.inbox.splice(0)) this.take(from, l);
    // Đông người thì quái dày máu hơn, tính một lần lúc nó nhập trận
    for (const e of this.ctx.enemies) if (e.alerted && e.alive && !this.scaled.has(e)) { this.scaled.add(e); const k = 1 + CAVE.hpPerMate * this.foes.size; e.maxHp = Math.round(e.maxHp * k); e.hp = Math.round(e.hp * k); }
    if (this.phase === 'play') {
      if (this.fightsNow.remaining === 0) this.conclude(true);
      else if (!this.party.some((p) => p.alive)) this.conclude(false);
    }
  }
  private report(): void {
    const l = [...this.hits.values()].slice(0, 7);
    for (const h of l) this.hits.delete(h[0]);
    this.link.raw(this.leader, packHits(l));
  }
  private rise(): void {
    const { player, cam } = this.ctx, near = [...this.foes.values()].find((f) => f.alive);
    this.downT = 0;
    player.revive();
    player.hp = Math.round(player.maxHp * CAVE.reviveHp);
    player.invuln = 2;
    if (near && near.distTo(player.pos) > 14) { player.place(near.pos.x, near.pos.z, near.yaw); player.interpolate(1, 0); cam.snap(player.pos.x, player.pos.y, player.pos.z, near.yaw); }
  }
  render(alpha: number, dt: number): void { this.renderFoes(alpha, dt); }
  override flush(dt: number): void {
    if (this.solo) return;
    super.flush(dt);
    if (this.guest || !(this.foes.size || this.waiting.size)) return;
    const busy = this.ctx.enemies.some((e) => e.alive && e.alerted) || this.mobEvents.length > 0;
    if ((this.foesT += dt * 1000) < (busy ? CAVE.foesEvery : CAVE.foesIdle)) return;
    this.foesT = 0;
    const raw = packFoes(this.pack());
    if (raw === this.lastFoes) return;
    this.lastFoes = raw;
    this.link.foes(raw);
    for (const q of this.mobEvents) q.sends++;
    this.mobEvents = this.mobEvents.filter((q) => q.sends < 2);
  }
  override async stop(): Promise<void> {
    this.gone = true;
    const last = !this.solo && !this.foes.size && !this.waiting.size;
    for (const s of [...this.mates.keys()]) this.leave(s);
    if (last && !this.guest) await this.link.closeRoom();
    await super.stop();
  }
}
