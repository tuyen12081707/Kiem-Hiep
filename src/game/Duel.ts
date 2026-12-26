import { SITES } from '../core/sites';
import * as THREE from 'three';
import { carryList, COMBAT, ELEMENT_INFO, ELEMENTS } from '../core/balance';
import { cleanName, newBuild } from '../core/build';
import { TAU } from '../core/math';
import { DUEL, type Verdict } from '../core/rank';
import type { Element, SkillId, StrikeSpec } from '../core/types';
import type { HitOutcome } from '../core/types';
import { newProgress, type Progress } from '../engine/SaveStore';
import { parseAvatar } from '../entities/Avatar';
import { RemoteFoe } from '../entities/RemoteFoe';
import type { Link, Peer } from '../net/link';
import { KINDS, OUTCOMES, PK, type NetHit, type NetMail } from '../net/wire';
import { Mirror } from './Mirror';
import type { GameContext } from './context';

/** Chiêu dùng được khi tỷ thí: chỉ những chiêu mà đối thủ cũng nhìn thấy để còn né. */
const SKILLS: SkillId[] = ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder', 'palm'];
export const DUEL_AREA = 'huashan' as const;
const CENTER = { ...(({ x, z }) => ({ x, z }))(SITES.hoa.main[SITES.hoa.main.length - 1]), r: 9.5 };
const WHITE = new THREE.Color(1, 0.95, 0.85), BLOOD = new THREE.Color(0.9, 0.08, 0.05);

/** Nhân vật mang vào võ đài: giữ đường tu, linh căn, dung mạo; cảnh giới và tu luyện ngang nhau. */
export function duelProgress(save: Progress | null, name: string): Progress {
  const p = save ?? { ...newProgress(), ...newBuild(), path: 'kiem' as const };
  return { ...newProgress(), avatar: p.avatar, path: p.path, roots: p.roots, name, talents: [], pills: 0, stones: 0, realm: PK.realm, upgrades: { congLuc: PK.upgrades, noiLuc: PK.upgrades, hoiKhi: PK.upgrades, thePhach: PK.upgrades }, skills: [...SKILLS], carried: carryList(SKILLS) };
}
/** Trận tính điểm: hạ đủ số lần thì xong, bỏ đi là thua. */
export interface Bout { m: string; foe: string }
export interface Rank { name: string; kills: number; deaths: number; me: boolean }

/** Trận tỷ thí qua mạng: gửi trạng thái của mình, dựng người khác, và phân xử đòn đánh trúng mình. */
export class Duel extends Mirror {
  /** Đang áp đòn từ mạng, CombatSystem được phép phân xử đòn của người khác. */
  applying = false;
  kills = 0; deaths = 0;
  onLost: () => void = () => {};
  /** Trận tính điểm vừa ngã ngũ. */ onVerdict: (v: Verdict) => void = () => {};
  verdict: Verdict | null = null;
  clock = 0;
  private met = false;
  private respawnT = 0;
  private slowT = 0;
  private inbox: { from: string; m: NetMail; at: number }[] = [];
  private readonly rate = new Map<string, number>();
  private readonly taken = new Map<string, number>();
  /** Đòn mình đã gửi mà chưa có hồi âm, và đòn mình chém trúng có thể bị dội lại. Thư trả lời không ứng với đòn nào thì là thư giả. */
  private readonly owed = new Map<string, number[]>();
  private readonly struck = new Map<string, number[]>();
  private readonly tmp = new THREE.Vector3();
  constructor(ctx: GameContext, link: Link, name: string, readonly bout: Bout | null = null) { super(ctx, link, name, PK); }
  private rule(v: Verdict): void { if (!this.bout || this.verdict) return; this.verdict = v; this.onVerdict(v); }
  /** Mình rời đài giữa chừng: chưa gặp ai thì không tính, gặp rồi thì là thua. */
  forfeit(): void { this.rule(this.met ? 'broke' : 'none'); }
  private referee(dt: number): void {
    if (!this.bout || this.verdict) return;
    this.clock += dt;
    if (this.foes.size && !this.met) { this.met = true; this.clock = 0; }
    if (!this.met) { if (this.clock > DUEL.noShow) this.rule('none'); return; }
    if (this.deaths >= DUEL.goal) this.rule('l'); else if (this.kills >= DUEL.goal) this.rule('w'); else if (!this.foes.size) this.rule('left');
    else if (this.clock >= DUEL.limit) this.rule(this.kills > this.deaths ? 'w' : this.kills < this.deaths ? 'l' : 'd');
  }

  start(): void {
    this.link.listen({
      join: (p) => { this.drop(p.slot); this.waiting.set(p.slot, { p, at: performance.now() }); }, leave: (s) => { this.waiting.delete(s); this.drop(s); }, state: (s, v) => this.foes.get(s)?.hear(v),
      mail: (from, m) => { if (this.inbox.length < 200) this.inbox.push({ from, m, at: performance.now() }); }, lost: () => this.onLost(),
    });
    this.spawn();
  }
  protected join(p: Peer): void {
    let look: unknown = null;
    try { look = JSON.parse(p.look); } catch { /* dung mạo hỏng thì dùng mặc định */ }
    const foe = new RemoteFoe(this.ctx, p.slot, cleanName(p.name) || 'Vô Danh', parseAvatar(look), (f, e) => this.replay(f, e));
    this.foes.set(p.slot, foe);
    this.ctx.enemies.push(foe);
    this.ctx.events.emit('notice', { text: `${foe.name} bước vào võ đài`, tone: 'info' });
  }
  protected drop(slot: string): void {
    const f = this.foes.get(slot);
    if (!f) return;
    this.foes.delete(slot);
    f.alive = false;
    f.gone = true; // Game dọn khỏi danh sách địch ở nhịp sau
    this.ctx.events.emit('notice', { text: `${f.name} đã rời đi`, tone: 'info' });
  }
  ranks(): Rank[] { return [{ name: this.name, kills: this.kills, deaths: this.deaths, me: true }, ...[...this.foes.values()].map((f) => ({ name: f.name, kills: f.kills, deaths: f.deaths, me: false }))].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths); }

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
    if (!player.alive || this.verdict || foe.distTo(player.pos) > PK.reach) return;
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
  get stride(): number { return this.slowT > 0 ? 0.65 : 1; }
  protected override score(): { kills: number; deaths: number } { return { kills: this.kills, deaths: this.deaths }; }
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
    this.referee(dt);
    this.admit();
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
}
