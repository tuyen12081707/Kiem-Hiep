import * as THREE from 'three';
import { ELEMENTS } from '../core/balance';
import { damp } from '../core/math';
import type { StrikeSpec } from '../core/types';
import type { CharacterRig } from '../entities/CharacterRig';
import type { RemoteFoe } from '../entities/RemoteFoe';
import { FORMS, type FormId } from '../fx/Forms';
import { SHOWS, type ShowId } from '../fx/Showpiece';
import type { Link, Peer } from '../net/link';
import { FLAG, type NetEvent } from '../net/wire';
import type { GameContext } from './context';

const BOARD_POS = new THREE.Vector3(), BOARD_TIP = new THREE.Vector3(), JADE = new THREE.Color(0.35, 1, 0.75);
const GHOST: StrikeSpec = { id: 'net', kind: 'normal', damage: 0, posture: 0, knockback: 0, hitStop: 0, ranged: true };
/** Tia đánh xa truyền qua mạng bằng số thứ tự. */
const BOLTS = ['arrow', 'orb', 'knife'] as const as readonly ('arrow' | 'orb' | 'knife')[];
/** Không nối mạng: không có ai để gửi, không có ai để nghe. */
export const ALONE = { room: '', slot: '0', uid: '', listen: () => {}, send: () => {}, call: () => {}, say: () => Promise.resolve(false), absent: () => Promise.resolve([]), leave: () => Promise.resolve() } as unknown as Link;
export interface Pace { sendEvery: number; idleEvery: number; delay: number; stale: number }

/** Phần chung của võ đài và Tiên Thành: gửi dáng của mình đi, diễn lại dáng và hiệu ứng của người khác. */
export abstract class Mirror {
  readonly foes = new Map<string, RemoteFoe>();
  protected depth = 0;
  protected readonly waiting = new Map<string, { p: Peer; at: number }>();
  private seq = 0;
  private events: { e: NetEvent; sends: number }[] = [];
  private sendT = 0;
  private lastSent = '';
  private idleT = 0;
  private readonly built = new Map<string, number>();
  private readonly undo: (() => void)[] = [];
  constructor(protected readonly ctx: GameContext, readonly link: Link, readonly name: string, protected readonly pace: Pace) { this.record(); }
  protected abstract join(p: Peer): void;
  protected score(): { kills: number; deaths: number } { return { kills: 0, deaths: 0 }; }
  /** Dấu riêng của từng nơi gắn thêm vào flags. */
  protected marks(): number { return 0; }
  /** Dựng nhân vật khá nặng: đợi người ta ngồi yên, mỗi nhịp một người, và cùng một chỗ thì cách nhau vài giây. Kẻ vào ra liên tục không làm giật máy người khác. */
  protected admit(): void {
    const now = performance.now();
    for (const [slot, w] of this.waiting) if (now - w.at > 350 && now - (this.built.get(slot) ?? -1e9) > 4000) { this.waiting.delete(slot); this.built.set(slot, now); this.join(w.p); return; }
  }

  // ───────────── Ghi lại động tác và hiệu ứng của mình ─────────────
  protected emit(kind: string, ...args: (number | string)[]): void { if (this.events.length < 90) this.events.push({ e: [++this.seq, performance.now(), kind, ...args], sends: 0 }); }
  /** Bọc các hàm phát động tác và hiệu ứng: mọi chiêu hiện có đều tự truyền đi, không phải sửa từng chiêu. */
  private wrap<T extends object, K extends keyof T>(o: T, k: K, note: ((...a: never[]) => void) | null, undo: (() => void)[]): void {
    const f = o[k] as unknown as (...a: unknown[]) => unknown;
    (o as Record<PropertyKey, unknown>)[k] = (...a: unknown[]) => { if (note && this.depth === 0) (note as (...a: unknown[]) => void)(...a); this.depth++; try { return f.apply(o, a); } finally { this.depth--; } };
    undo.push(() => { delete (o as Record<PropertyKey, unknown>)[k]; });
  }
  private worn: CharacterRig | null = null;
  private readonly undoRig: (() => void)[] = [];
  /** Đổi nhân vật, hoặc mẫu tải xong muộn, là người chơi có thân mới: phải bọc lại, nếu không người khác thôi thấy động tác của mình. */
  private wearRig(): void {
    const { rig } = this.ctx.player;
    if (rig === this.worn) return;
    if (this.worn) this.ctx.vfx.prepareGhosts(rig); // thân cũ đã hủy, tàn ảnh dựng sẵn cũng mất theo
    this.worn = rig;
    for (const f of this.undoRig.splice(0)) f();
    this.wrap(rig, 'play', (c: string, w: number, a: number, r: number, b = 0.07) => this.emit('p', c, w, a, r, b), this.undoRig);
    this.wrap(rig, 'playFor', (c: string, d: number, hold = false, b = 0.07) => this.emit('f', c, d, hold ? 1 : 0, b), this.undoRig);
    this.wrap(rig, 'stop', (b = 0.16) => this.emit('s', b), this.undoRig);
    this.wrap(rig, 'update', null, this.undoRig);
  }
  private record(): void {
    const { player, spells, vfx, projectiles } = this.ctx, rgb = (c: THREE.Color): number[] => [c.r, c.g, c.b], xyz = (p: THREE.Vector3): number[] => [p.x, p.y, p.z];
    const wrap = <T extends object, K extends keyof T>(o: T, k: K, note: ((...a: never[]) => void) | null): void => this.wrap(o, k, note, this.undo);
    this.wearRig();
    wrap(player, 'startAttack', (d: { id: string }, speed = 1) => this.emit('a', d.id, speed));
    // Hiệu ứng: không tăng depth vòng ngoài vì hàm này không gọi lẫn nhau
    wrap(spells, 'bolt', (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color) => this.emit('B', ...xyz(a), ...xyz(b), ...rgb(c)));
    wrap(spells, 'pillar', (x: number, y: number, z: number, r: number, h: number, c: THREE.Color, d = 0.6) => this.emit('P', x, y, z, r, h, d, ...rgb(c)));
    wrap(spells, 'sigil', (p: THREE.Vector3, yaw: number, r: number, c: THREE.Color, d: number) => this.emit('G', ...xyz(p), yaw, r, d, ...rgb(c)));
    wrap(spells, 'rune', (x: number, z: number, r: number, c: THREE.Color, d = 0) => { if (d > 0) this.emit('R', x, z, r, d, ...rgb(c)); });
    wrap(spells, 'bigHand', (x: number, y: number, z: number, yaw: number, s: number, h: number, c: THREE.Color, d: number) => this.emit('H', x, y, z, yaw, s, h, d, ...rgb(c)));
    wrap(spells, 'launch', (_i: number, from: THREE.Vector3 | null, to: THREE.Vector3, d: number, c: THREE.Color, _f: unknown, delay = 0, scale = 1) => { if (from) this.emit('L', ...xyz(from), ...xyz(to), d, delay, scale, ...rgb(c)); });
    wrap(spells, 'show', (id: ShowId, x: number, z: number, yaw: number) => this.emit('V', SHOWS.indexOf(id), x, z, yaw));
    const form = (id: FormId, a: THREE.Vector3, b: THREE.Vector3, size: number, dur: number, c: THREE.Color): void => this.emit('F', ...xyz(a), ...xyz(b), size, dur, FORMS.indexOf(id), ...rgb(c));
    wrap(spells.forms, 'show', form); wrap(spells.forms, 'tell', form);
    wrap(vfx, 'ring', (x: number, y: number, z: number, r: number, c: THREE.Color, d = 0.5) => this.emit('W', x, y, z, r, d, ...rgb(c)));
    wrap(projectiles, 'fire', (o: { type: string; src: unknown; from: THREE.Vector3; yaw: number; pitch?: number; speed: number; life: number; radius: number; color: THREE.Color }) => { if (o.src !== player) return; if (o.type === 'crescent') this.emit('S', ...xyz(o.from), o.yaw, o.speed, o.life, o.radius, ...rgb(o.color)); else this.emit('A', ...xyz(o.from), o.yaw, o.pitch ?? 0, o.speed, o.life, o.radius, (BOLTS as readonly string[]).indexOf(o.type), ...rgb(o.color)); });
  }
  /** Bóng kiếm và lá phù tự đuổi: gửi đường bay gần đúng để đối thủ kịp thấy. */
  trace(from: THREE.Vector3, to: THREE.Vector3, dur: number, delay: number, c: THREE.Color): void { this.emit('L', from.x, from.y, from.z, to.x, to.y, to.z, dur, delay, 0.85, c.r, c.g, c.b); }

  /** Diễn lại hiệu ứng của người khác. Con số lạ bị chặn ở đây để không ai làm treo máy người khác. */
  protected replay(foe: RemoteFoe, e: NetEvent): void {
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
    else if (kind === 'F') { const id = FORMS[v[8]]; if (id) spells.forms.show(id, p(0), p(3), n(6, 0.1, 7), n(7, 0.05, 3), col(9), foe); }
    else if (kind === 'W') vfx.ring(v[0], v[1], v[2], n(3, 0.1, 10), col(5), n(4, 0.05, 2));
    else if (kind === 'S') { projectiles.fire({ type: 'crescent', src: foe, from: p(0), yaw: v[3], speed: n(4, 1, 40), life: n(5, 0.05, 2), radius: n(6, 0.1, 3), spec: GHOST, mul: 0, color: col(7) }); this.ctx.sound('wave', foe.pos); }
    else if (kind === 'A') { const type = BOLTS[v[8]]; if (type) { projectiles.fire({ type, src: foe, from: p(0), yaw: v[3], pitch: n(4, -1.5, 1.5), speed: n(5, 1, 40), life: n(6, 0.05, 2), radius: n(7, 0.1, 1.2), spec: GHOST, mul: 0, color: col(9) }); if (type === 'arrow') this.ctx.sound('bow', foe.pos, 0.6); } }
    this.depth--;
  }

  /** Gọi mỗi khung hình. */
  flush(dt: number): void {
    this.wearRig();
    this.sendT += dt * 1000;
    this.idleT += dt * 1000;
    if (this.sendT < this.pace.sendEvery) return;
    const { player: p } = this.ctx, now = performance.now();
    const flags = (p.grounded ? FLAG.grounded : 0) | (p.guarding ? FLAG.guard : 0) | (p.alive ? FLAG.alive : 0) | (p.brokenT > 0 ? FLAG.broken : 0) | (p.loco.combat ? FLAG.combat : 0) | (p.state === 'levitate' ? FLAG.zen : p.state === 'meditate' ? FLAG.sit : p.state === 'fly' ? FLAG.fly : 0) | this.marks();
    const body = { x: p.pos.x, y: p.pos.y + p.rig.lift, z: p.pos.z, yaw: p.yaw, speed: p.loco.speed, dirX: p.loco.dirX, dirZ: p.loco.dirZ, vy: p.vy, flags, hp: p.hp, maxHp: p.maxHp, posture: p.posture, maxPosture: p.maxPosture, element: ELEMENTS.indexOf(p.element), ...this.score() };
    const key = JSON.stringify(Object.values(body).map((v) => Math.round(v * 20)));
    // Đứng yên thì gửi thưa để đỡ tốn băng thông
    if (key === this.lastSent && !this.events.length && this.idleT < this.pace.idleEvery) return;
    this.lastSent = key; this.sendT = 0; this.idleT = 0;
    this.link.send({ t: now, ...body, events: this.events.map((q) => q.e) });
    // Mỗi việc gửi kèm hai lần, lỡ một gói vẫn không mất động tác
    for (const q of this.events) q.sends++;
    this.events = this.events.filter((q) => q.sends < 2);
  }
  // ───────────── Người khác đi lại quanh mình (thành và bí cảnh) ─────────────
  private readonly boards = new Map<string, number>();
  protected unboard(slot: string): void { const b = this.boards.get(slot); if (b !== undefined) { this.ctx.spells.drop(b); this.boards.delete(slot); } }
  protected stepFoes(dt: number): void {
    for (const f of this.foes.values()) {
      f.savePrev(); f.update(dt);
      const want = f.flags & FLAG.zen ? 'levitate' : f.flags & FLAG.sit ? 'meditate' : f.flags & FLAG.fly ? 'ride' : null, clip = f.rig.current;
      // Người vào sau không nhận được động tác cũ, nên dáng giữ lâu lấy theo cờ
      if (want && clip !== want) f.rig.playFor(want, 1.4, true, 0.3);
      else if (!want && (clip === 'levitate' || clip === 'meditate' || clip === 'ride')) f.rig.stop(0.3);
      f.poseRig(dt);
    }
  }
  protected renderFoes(alpha: number, dt: number): void {
    for (const [slot, f] of this.foes) {
      f.interpolate(alpha, dt);
      let b = this.boards.get(slot);
      if (f.flags & FLAG.fly && f.alive) {
        if (b === undefined) this.boards.set(slot, b = this.ctx.spells.take(JADE));
        const yaw = f.rig.root.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw), p = f.renderPos;
        this.ctx.spells.pose(b, BOARD_POS.set(p.x + s * 1.75, p.y - 0.045, p.z + c * 1.75), BOARD_TIP.set(s, -0.02, c), 1.9);
      } else this.unboard(slot);
      f.rig.bank = damp(f.rig.bank, 0, 6, dt);
    }
  }
  async stop(): Promise<void> { for (const s of [...this.boards.keys()]) this.unboard(s); for (const f of [...this.undoRig.splice(0), ...this.undo.splice(0)]) f(); this.foes.clear(); await this.link.leave(); }
}
