import * as THREE from 'three';
import { COMBAT, ELEMENT_INFO, ELEMENTS } from '../core/balance';
import { cleanName, newBuild } from '../core/build';
import { TAU } from '../core/math';
import type { Element, SkillId, StrikeSpec } from '../core/types';
import type { HitOutcome } from '../core/types';
import { newProgress, type Progress } from '../engine/SaveStore';
import { parseAvatar } from '../entities/Avatar';
import { RemoteFoe } from '../entities/RemoteFoe';
import { Link, type Peer } from '../net/link';
import { SHOWS, type ShowId } from '../fx/Showpiece';
import { FLAG, KINDS, OUTCOMES, PK, type NetEvent, type NetHit, type NetMail } from '../net/wire';
import type { GameContext } from './context';

/** Chiêu dùng được khi tỷ thí: chỉ những chiêu mà đối thủ cũng nhìn thấy để còn né. */
const SKILLS: SkillId[] = ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder', 'palm'];
export const DUEL_AREA = 'huashan' as const;
const CENTER = { x: 0, z: 12, r: 9.5 };
const WHITE = new THREE.Color(1, 0.95, 0.85), BLOOD = new THREE.Color(0.9, 0.08, 0.05);

/** Nhân vật mang vào võ đài: giữ đường tu, linh căn, dung mạo; cảnh giới và tu luyện ngang nhau. */
export function duelProgress(save: Progress | null, name: string): Progress {
  const p = save ?? { ...newProgress(), ...newBuild(), path: 'kiem' as const };
  return { ...newProgress(), avatar: p.avatar, path: p.path, roots: p.roots, name, talents: [], pills: 0, stones: 0, realm: PK.realm, upgrades: { congLuc: PK.upgrades, noiLuc: PK.upgrades, hoiKhi: PK.upgrades, thePhach: PK.upgrades }, skills: [...SKILLS] };
}
export interface Rank { name: string; kills: number; deaths: number; me: boolean }

/** Trận tỷ thí qua mạng: gửi trạng thái của mình, dựng người khác, và phân xử đòn đánh trúng mình. */
export class Duel {
  readonly foes = new Map<string, RemoteFoe>();
  /** Đang áp đòn từ mạng, CombatSystem được phép phân xử đòn của người khác. */
  applying = false;
  kills = 0; deaths = 0;
  onLost: () => void = () => {};
  private seq = 0;
  private events: { e: NetEvent; sends: number }[] = [];
  private depth = 0;
  private sendT = 0;
  private lastSent = '';
  private idleT = 0;
  private respawnT = 0;
  private slowT = 0;
  private inbox: { from: string; m: NetMail; at: number }[] = [];
  private readonly rate = new Map<string, number>();
  private readonly taken = new Map<string, number>();
  /** Đòn mình đã gửi mà chưa có hồi âm, và đòn mình chém trúng có thể bị dội lại. Thư trả lời không ứng với đòn nào thì là thư giả. */
  private readonly owed = new Map<string, number[]>();
  private readonly struck = new Map<string, number[]>();
  private readonly waiting = new Map<string, { p: Peer; at: number }>();
  private readonly built = new Map<string, number>();
  private readonly undo: (() => void)[] = [];
  private readonly tmp = new THREE.Vector3();
  constructor(private readonly ctx: GameContext, readonly link: Link, readonly name: string) { this.record(); }

  start(): void {
    this.link.listen({
      join: (p) => { this.drop(p.slot); this.waiting.set(p.slot, { p, at: performance.now() }); }, leave: (s) => { this.waiting.delete(s); this.drop(s); }, state: (s, v) => this.foes.get(s)?.hear(v),
      mail: (from, m) => { if (this.inbox.length < 200) this.inbox.push({ from, m, at: performance.now() }); }, lost: () => this.onLost(),
    });
    this.spawn();
  }
  /** Dựng nhân vật khá nặng: đợi người ta ngồi yên, mỗi nhịp một người, và cùng một chỗ thì cách nhau vài giây. Kẻ vào ra liên tục không làm giật máy người khác. */
  private admit(): void {
    const now = performance.now();
    for (const [slot, w] of this.waiting) if (now - w.at > 350 && now - (this.built.get(slot) ?? -1e9) > 4000) { this.waiting.delete(slot); this.built.set(slot, now); this.join(w.p); return; }
  }
  private join(p: Peer): void {
    let look: unknown = null;
    try { look = JSON.parse(p.look); } catch { /* dung mạo hỏng thì dùng mặc định */ }
    const foe = new RemoteFoe(this.ctx, p.slot, cleanName(p.name) || 'Vô Danh', parseAvatar(look), (f, e) => this.replay(f, e));
    this.foes.set(p.slot, foe);
    this.ctx.enemies.push(foe);
    this.ctx.events.emit('notice', { text: `${foe.name} bước vào võ đài`, tone: 'info' });
  }
  private drop(slot: string): void {
    const f = this.foes.get(slot);
    if (!f) return;
    this.foes.delete(slot);
    f.alive = false;
    f.gone = true; // Game dọn khỏi danh sách địch ở nhịp sau
    this.ctx.events.emit('notice', { text: `${f.name} đã rời đi`, tone: 'info' });
  }
  ranks(): Rank[] { return [{ name: this.name, kills: this.kills, deaths: this.deaths, me: true }, ...[...this.foes.values()].map((f) => ({ name: f.name, kills: f.kills, deaths: f.deaths, me: false }))].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths); }

  // ───────────── Ghi lại động tác và hiệu ứng của mình ─────────────
  private emit(kind: string, ...args: (number | string)[]): void { if (this.events.length < 90) this.events.push({ e: [++this.seq, performance.now(), kind, ...args], sends: 0 }); }
  /** Bọc các hàm phát động tác và hiệu ứng: mọi chiêu hiện có đều tự truyền đi, không phải sửa từng chiêu. */
  private record(): void {
    const { player, spells, vfx, projectiles } = this.ctx, rgb = (c: THREE.Color): number[] => [c.r, c.g, c.b], xyz = (p: THREE.Vector3): number[] => [p.x, p.y, p.z];
    const wrap = <T extends object, K extends keyof T>(o: T, k: K, note: ((...a: never[]) => void) | null): void => {
      const f = o[k] as unknown as (...a: unknown[]) => unknown;
      (o as Record<PropertyKey, unknown>)[k] = (...a: unknown[]) => { if (note && this.depth === 0) (note as (...a: unknown[]) => void)(...a); this.depth++; try { return f.apply(o, a); } finally { this.depth--; } };
      this.undo.push(() => { delete (o as Record<PropertyKey, unknown>)[k]; });
    };
    const rig = player.rig;
    wrap(player, 'startAttack', (d: { id: string }, speed = 1) => this.emit('a', d.id, speed));
    wrap(rig, 'play', (c: string, w: number, a: number, r: number, b = 0.07) => this.emit('p', c, w, a, r, b));
    wrap(rig, 'playFor', (c: string, d: number, hold = false, b = 0.07) => this.emit('f', c, d, hold ? 1 : 0, b));
    wrap(rig, 'stop', (b = 0.16) => this.emit('s', b));
    wrap(rig, 'update', null);
    // Hiệu ứng: không tăng depth vòng ngoài vì hàm này không gọi lẫn nhau
    wrap(spells, 'bolt', (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color) => this.emit('B', ...xyz(a), ...xyz(b), ...rgb(c)));
    wrap(spells, 'pillar', (x: number, y: number, z: number, r: number, h: number, c: THREE.Color, d = 0.6) => this.emit('P', x, y, z, r, h, d, ...rgb(c)));
    wrap(spells, 'sigil', (p: THREE.Vector3, yaw: number, r: number, c: THREE.Color, d: number) => this.emit('G', ...xyz(p), yaw, r, d, ...rgb(c)));
    wrap(spells, 'rune', (x: number, z: number, r: number, c: THREE.Color, d = 0) => { if (d > 0) this.emit('R', x, z, r, d, ...rgb(c)); });
    wrap(spells, 'bigHand', (x: number, y: number, z: number, yaw: number, s: number, h: number, c: THREE.Color, d: number) => this.emit('H', x, y, z, yaw, s, h, d, ...rgb(c)));
    wrap(spells, 'launch', (_i: number, from: THREE.Vector3 | null, to: THREE.Vector3, d: number, c: THREE.Color, _f: unknown, delay = 0, scale = 1) => { if (from) this.emit('L', ...xyz(from), ...xyz(to), d, delay, scale, ...rgb(c)); });
    wrap(spells, 'show', (id: ShowId, x: number, z: number, yaw: number) => this.emit('V', SHOWS.indexOf(id), x, z, yaw));
    wrap(vfx, 'ring', (x: number, y: number, z: number, r: number, c: THREE.Color, d = 0.5) => this.emit('W', x, y, z, r, d, ...rgb(c)));
    wrap(projectiles, 'fire', (o: { type: string; src: unknown; from: THREE.Vector3; yaw: number; speed: number; life: number; radius: number; color: THREE.Color }) => { if (o.src === player && o.type === 'crescent') this.emit('S', ...xyz(o.from), o.yaw, o.speed, o.life, o.radius, ...rgb(o.color)); });
  }
  /** Bóng kiếm và lá phù tự đuổi: gửi đường bay gần đúng để đối thủ kịp thấy. */
  trace(from: THREE.Vector3, to: THREE.Vector3, dur: number, delay: number, c: THREE.Color): void { this.emit('L', from.x, from.y, from.z, to.x, to.y, to.z, dur, delay, 0.85, c.r, c.g, c.b); }

  /** Diễn lại hiệu ứng của người khác. Con số lạ bị chặn ở đây để không ai làm treo máy người khác. */
  private replay(foe: RemoteFoe, e: NetEvent): void {
    const [, , kind, ...raw] = e, v = raw.map((q) => (typeof q === 'number' ? Math.max(-200, Math.min(200, q)) : 0)), { spells, vfx, projectiles } = this.ctx;
    const col = (i: number): THREE.Color => new THREE.Color(...[0, 1, 2].map((k) => Math.max(0, Math.min(2.5, v[i + k] ?? 0))) as [number, number, number]), p = (i: number): THREE.Vector3 => new THREE.Vector3(v[i] ?? 0, v[i + 1] ?? 0, v[i + 2] ?? 0), n = (i: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v[i] ?? 0));
    if (p(0).distanceTo(foe.pos) > 45 && kind !== 'R' && kind !== 'V') return;
    this.depth++;
    if (kind === 'B') { spells.bolt(p(0), p(3), col(6)); this.ctx.sound('thunder', p(3), 0.5); }
    else if (kind === 'P') spells.pillar(v[0], v[1], v[2], n(3, 0.05, 6), n(4, 0.1, 14), col(6), n(5, 0.05, 2));
    else if (kind === 'G') spells.sigil(p(0), v[3], n(4, 0.1, 3), col(6), n(5, 0.05, 2));
    else if (kind === 'R') spells.rune(v[0], v[1], n(2, 0.1, 8), col(4), n(3, 0.1, 3));
    else if (kind === 'H') spells.bigHand(v[0], v[1], v[2], v[3], n(4, 0.5, 6), n(5, 1, 8), col(7), n(6, 0.2, 2));
    else if (kind === 'L') spells.launch(-1, p(0), p(3), n(6, 0.05, 2), col(9), null, n(7, 0, 2), n(8, 0.1, 6));
    else if (kind === 'V') { const id = SHOWS[v[0]]; if (id) spells.show(id, v[1], v[2], v[3]); }
    else if (kind === 'W') vfx.ring(v[0], v[1], v[2], n(3, 0.1, 10), col(5), n(4, 0.05, 2));
    else if (kind === 'S') { projectiles.fire({ type: 'crescent', src: foe, from: p(0), yaw: v[3], speed: n(4, 1, 40), life: n(5, 0.05, 2), radius: n(6, 0.1, 3), spec: GHOST, mul: 0, color: col(7) }); this.ctx.sound('wave', foe.pos); }
    this.depth--;
  }

  // ───────────── Ra đòn ─────────────
  /** Đòn của mình chạm người khác trên màn hình mình: gửi đi và hiện phản hồi nhẹ, con số chờ máy kia trả lời. */
  attack(foe: RemoteFoe, spec: StrikeSpec, mul: number, point: THREE.Vector3, element: Element): HitOutcome {
    const { player, vfx, engine, cam, skills } = this.ctx, edge = player.strikeBonus(element);
    this.note(this.owed, foe.slot);
    this.note(this.struck, foe.slot);
    this.link.mail(foe.slot, { k: 'h', t: performance.now(), kind: KINDS.indexOf(spec.kind), attack: player.attackPower, mul: mul * edge.mul, posture: spec.posture, knock: spec.knockback, ranged: spec.ranged ? 1 : 0, element: ELEMENTS.indexOf(element), crit: edge.crit ? 1 : 0, chill: !spec.ranged && player.build.roots.odd === 'bang' ? 1 : 0 });
    this.depth++;
    vfx.sparks(point, new THREE.Color(ELEMENT_INFO[element].color), 10, 5, 0.055);
    vfx.impact(point, WHITE, 1, engine.camera, 0.14);
    this.depth--;
    this.ctx.sound('hit', point, 0.7);
    engine.hitStop(Math.min(0.05, spec.hitStop));
    cam.shake(0.12);
    if (edge.crit && !spec.ranged) skills.arts.onCrit();
    return 'hit';
  }
  private note(map: Map<string, number[]>, slot: string): void { const l = map.get(slot) ?? []; if (l.length > 60) l.shift(); l.push(performance.now()); map.set(slot, l); }
  private claim(map: Map<string, number[]>, slot: string, within: number): boolean { const l = map.get(slot); while (l?.length && performance.now() - l[0] > within) l.shift(); return l?.shift() !== undefined; }
  raw(foe: RemoteFoe, k: 'x' | 'r', amount: number): void {
    this.note(this.owed, foe.slot);
    if (k === 'x') this.note(this.struck, foe.slot);
    this.link.mail(foe.slot, { k, t: performance.now(), amount });
  }

  // ───────────── Nhận đòn ─────────────
  private receive(foe: RemoteFoe, m: NetMail): void {
    const { player, combat, events, engine } = this.ctx;
    if (m.k === 'o') { if (this.claim(this.owed, foe.slot, 4000)) this.result(foe, OUTCOMES[m.outcome], m.damage, m.crit === 1, m.dead === 1); return; }
    if (!player.alive || foe.distTo(player.pos) > PK.reach) return;
    if (m.k === 'r' && (player.invuln > 0 || !this.claim(this.struck, foe.slot, 2500))) return;
    const before = player.hp + player.shield;
    let out: HitOutcome = 'hit';
    if (m.k === 'h') out = this.strike(foe, m);
    else {
      // Phá Thế chỉ hợp lệ khi mình thật sự đang vỡ thế
      if (m.k === 'x' && (player.brokenT <= 0 || player.invuln > 0)) return;
      const amount = Math.round(Math.min(m.amount, player.maxHp * (m.k === 'x' ? PK.maxHit : PK.maxReflect)));
      combat.hurt(player, amount, foe);
      events.emit('damage', { pos: player.center(), amount, multiplier: 1, toPlayer: true, outcome: 'hit', critical: m.k === 'x' });
      if (m.k === 'x') { player.brokenT = 0; player.invuln = 0.8; engine.hurtFlash(0.9); this.ctx.sound('execute'); }
    }
    this.taken.set(foe.slot, (this.taken.get(foe.slot) ?? 0) + Math.max(0, before - player.hp - player.shield));
    const dead = !player.alive;
    if (dead) events.emit('notice', { text: `${foe.name} đã hạ bạn`, tone: 'warn' });
    this.link.mail(foe.slot, { k: 'o', t: performance.now(), outcome: OUTCOMES.indexOf(out), damage: Math.max(0, before - player.hp - player.shield), crit: m.k === 'x' || (m.k === 'h' && m.crit === 1) ? 1 : 0, dead: dead ? 1 : 0 });
  }
  private strike(foe: RemoteFoe, m: NetHit): HitOutcome {
    const { player, combat } = this.ctx, spec: StrikeSpec = { id: 'net', kind: KINDS[m.kind], damage: m.mul, posture: m.posture, knockback: m.knock, hitStop: 0.05, ranged: m.ranged === 1 };
    foe.attackPower = m.attack;
    this.applying = true;
    // Chặn trần để một gói tin lạ không thể kết liễu ngay
    const cap = Math.max(0, Math.min(player.maxHp * PK.maxHit, player.maxHp * PK.burst - (this.taken.get(foe.slot) ?? 0))) / Math.max(1, m.attack), out = combat.strike(foe, player, spec, Math.min(m.mul * PK.damage, cap), player.center(this.tmp), ELEMENTS[m.element]);
    this.applying = false;
    if (m.chill && out === 'hit') this.slowT = 1.2;
    return out;
  }
  private result(foe: RemoteFoe, out: HitOutcome, damage: number, crit: boolean, dead: boolean): void {
    const { player, events, vfx, engine } = this.ctx, c = foe.center();
    events.emit('damage', { pos: c, amount: Math.round(damage), multiplier: 1, toPlayer: false, outcome: out === 'parry' ? 'block' : out, critical: crit });
    if (out === 'parry') {
      this.depth++; vfx.sparks(c, WHITE, 20, 6, 0.06); this.depth--;
      this.ctx.sound('parry', c);
      events.emit('notice', { text: `${foe.name} gạt được đòn!`, tone: 'warn' });
      if (player.alive && player.addPosture(COMBAT.parryPosture)) player.onBroken();
    } else if (out === 'hit' || out === 'guardBreak') {
      foe.rig.flash.value.copy(BLOOD).multiplyScalar(0.3);
      if (player.alive) { player.gainMp(player.mpOnHit); player.hp = Math.min(player.maxHp, player.hp + damage * player.mods.leech); }
    }
    if (dead) { this.kills++; events.emit('notice', { text: `Hạ gục ${foe.name}!`, tone: 'gold' }); this.ctx.sound('gong', undefined, 0.6); engine.hitStop(0.08); }
  }

  // ───────────── Mỗi nhịp ─────────────
  /** Tốc độ còn lại khi vừa trúng đòn hàn băng. */
  get pace(): number { return this.slowT > 0 ? 0.65 : 1; }
  died(): void { this.deaths++; this.respawnT = PK.respawn; }
  private spawn(): void {
    const { player, cam } = this.ctx;
    // Chỗ xa người khác nhất trong tám hướng quanh võ đài
    let best = 0, far = -1;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = CENTER.x + Math.sin(a) * CENTER.r, z = CENTER.z + Math.cos(a) * CENTER.r, d = Math.min(99, ...[...this.foes.values()].filter((f) => f.alive).map((f) => Math.hypot(f.pos.x - x, f.pos.z - z))) + Math.random(); if (d > far) { far = d; best = a; } }
    const yaw = best + Math.PI;
    player.revive();
    player.hp = player.maxHp; player.mp = player.maxMp; player.shield = player.maxShield;
    player.invuln = PK.guard;
    player.place(CENTER.x + Math.sin(best) * CENTER.r, CENTER.z + Math.cos(best) * CENTER.r, yaw);
    player.interpolate(1, 0);
    cam.snap(player.pos.x, player.pos.y, player.pos.z, yaw);
  }
  /** Gọi mỗi nhịp mô phỏng, trước khi người chơi cử động. */
  update(dt: number): void {
    this.slowT = Math.max(0, this.slowT - dt);
    if (this.waiting.size) this.admit();
    if (this.respawnT > 0 && (this.respawnT -= dt) <= 0) this.spawn();
    for (const [k, v] of this.taken) this.taken.set(k, Math.max(0, v - dt * PK.burstRegen * this.ctx.player.maxHp));
    for (const [k, v] of this.rate) this.rate.set(k, Math.max(0, v - dt * PK.hitsPerSecond));
    this.inbox = this.inbox.filter(({ from, m, at }) => {
      const foe = this.foes.get(from);
      if (!foe) return performance.now() - at < 1000;
      // Đòn đánh chờ tới đúng lúc màn hình mình thấy kiếm chạm người, nhờ vậy gạt theo mắt nhìn là trúng
      if (m.k === 'h' && !foe.due(m.t) && performance.now() - at < 400) return true;
      const n = this.rate.get(from) ?? 0;
      if (n < PK.hitsPerSecond) { this.rate.set(from, n + 1); this.receive(foe, m); }
      return false;
    });
  }
  /** Gọi mỗi khung hình. */
  flush(dt: number): void {
    this.sendT += dt * 1000;
    this.idleT += dt * 1000;
    if (this.sendT < PK.sendEvery) return;
    const { player: p } = this.ctx, now = performance.now();
    const flags = (p.grounded ? FLAG.grounded : 0) | (p.guarding ? FLAG.guard : 0) | (p.alive ? FLAG.alive : 0) | (p.brokenT > 0 ? FLAG.broken : 0) | (p.loco.combat ? FLAG.combat : 0);
    const body = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, speed: p.loco.speed, dirX: p.loco.dirX, dirZ: p.loco.dirZ, vy: p.vy, flags, hp: p.hp, maxHp: p.maxHp, posture: p.posture, maxPosture: p.maxPosture, element: ELEMENTS.indexOf(p.element), kills: this.kills, deaths: this.deaths };
    const key = JSON.stringify(Object.values(body).map((v) => Math.round(v * 20)));
    // Đứng yên thì gửi thưa để đỡ tốn băng thông
    if (key === this.lastSent && !this.events.length && this.idleT < PK.idleEvery) return;
    this.lastSent = key; this.sendT = 0; this.idleT = 0;
    this.link.send({ t: now, ...body, events: this.events.map((q) => q.e) });
    // Mỗi việc gửi kèm hai lần, lỡ một gói vẫn không mất động tác
    for (const q of this.events) q.sends++;
    this.events = this.events.filter((q) => q.sends < 2);
  }
  async stop(): Promise<void> { for (const f of this.undo) f(); this.undo.length = 0; this.foes.clear(); await this.link.leave(); }
}
const GHOST: StrikeSpec = { id: 'net', kind: 'normal', damage: 0, posture: 0, knockback: 0, hitStop: 0, ranged: true };
