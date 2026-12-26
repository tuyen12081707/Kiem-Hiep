import * as THREE from 'three';
import { CROPS, canWater, FARM, MATS, PETS, ripeAt, ROOMS, stealable, type PetId } from '../core/items';
import { veinReady } from '../core/hero';
import type { Home, Ledger } from '../net/realm';
import { BEDS, HUT_AT, SPRING_AT, VEIN_AT, type HomeArea } from '../world/areas/Homestead';
import type { GameContext } from './context';

export type Spot = { kind: 'bed'; i: number } | { kind: 'vein' } | { kind: 'spring' } | { kind: 'hut' };
/** Việc làm được ở chỗ đang đứng: text có {tên cây} đã thay sẵn, act rỗng là chỉ để xem. */
export interface Offer { text: string; act: (() => void) | null }
const span = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60_000)); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60 ? `${m % 60} phút` : ''}`.trim(); };

/** Động phủ đang đứng trong đó: của mình thì chăm được, của người khác thì xem và hái trộm có giới hạn. */
export class Estate {
  private t = 0;
  private freshT = 0;
  private busy = false;
  private readonly p = new THREE.Vector3();
  /** host null là nhà mình. */
  constructor(private readonly ctx: GameContext, private readonly area: HomeArea, public host: Home | null, private readonly ledger: Ledger, private readonly open: () => void) { this.paint(); area.guard(host?.pet && host.pets[host.pet] ? (host.pet as PetId) : null); }
  get title(): string { return this.host ? `Động phủ của ${this.host.name || 'Vô Danh'}` : 'Động phủ của bạn'; }
  private get now(): number { return this.host ? this.ledger.now() : this.ctx.player.clock(); }
  paint(): void { const h = this.host ?? this.ctx.player.hold; this.area.show({ rooms: h.rooms, plots: h.plots, pet: null }, this.now); }
  update(dt: number): void {
    if ((this.t -= dt) <= 0) { this.t = 1; this.paint(); }
    if (this.host && (this.freshT += dt) > 25) { this.freshT = 0; const who = this.host.id; void this.ledger.visit(who).then((h) => { if (typeof h !== 'string' && this.host?.id === who) this.host = h; }); }
  }
  near(): Spot | null {
    const { player } = this.ctx, d = (o: { x: number; z: number }): number => player.distTo(this.p.set(o.x, 0, o.z));
    let i = -1, best = 1.9;
    BEDS.slice(0, FARM.start + (this.host ?? player.hold).rooms.field).forEach((b, k) => { const q = d(b); if (q < best) { best = q; i = k; } });
    return i >= 0 ? { kind: 'bed', i } : d(VEIN_AT) < 2.6 ? { kind: 'vein' } : d(SPRING_AT) < SPRING_AT.r + 1.3 ? { kind: 'spring' } : d(HUT_AT) < 2.8 ? { kind: 'hut' } : null;
  }
  private tend(a: Parameters<GameContext['player']['do']>[0], ok: (r: ReturnType<GameContext['player']['do']>) => string): void {
    const { player, events, vfx, sound } = this.ctx, r = player.do(a);
    if (!r.ok) { events.emit('notice', { text: r.why ?? 'Chưa làm được', tone: 'warn' }); return; }
    sound.call(this.ctx, 'pickup');
    vfx.aura(player.pos, new THREE.Color(0.35, 1, 0.75), 14, 0.9, true);
    events.emit('notice', { text: ok(r), tone: 'info' });
    this.paint();
  }
  offer(s: Spot): Offer {
    const { player } = this.ctx, host = this.host, now = this.now, mine = host === null, rooms = (host ?? player.hold).rooms;
    if (s.kind === 'hut') return mine ? { text: 'Chăm sóc động phủ', act: this.open } : { text: this.title, act: null };
    if (s.kind === 'spring') return { text: rooms.spring ? `Linh Tuyền tầng ${rooms.spring}: ngồi thiền nhanh hơn ${rooms.spring * 15}%` : mine ? 'Khai mở Linh Tuyền' : 'Linh Tuyền chưa khai mở', act: mine && rooms.spring < ROOMS.spring.max ? this.open : null };
    if (s.kind === 'vein') {
      if (!mine) return { text: rooms.vein ? `Linh Mạch tầng ${rooms.vein}` : 'Linh Mạch chưa khai mở', act: null };
      const n = veinReady(player.hero(), now);
      return !rooms.vein ? { text: 'Khai mở Linh Mạch', act: this.open } : n ? { text: `Thu ${n} Linh Thạch`, act: () => this.tend({ t: 'vein' }, (r) => `Linh Mạch cho ${r.stones} Linh Thạch`) } : { text: 'Linh Mạch đang kết tinh', act: null };
    }
    const p = (host ?? player.hold).plots[s.i] ?? null;
    if (!p) return mine ? { text: 'Gieo hạt', act: this.open } : { text: 'Đất trống', act: null };
    const name = MATS[p.crop].name, wait = ripeAt(p) - now;
    if (wait > 0) return mine && canWater(p, now) ? { text: `Tưới ${name}`, act: () => this.tend({ t: 'water', i: s.i }, () => `${name} lớn nhanh hơn, còn ${span(ripeAt(player.hold.plots[s.i] ?? p) - this.now)}`) } : { text: `${name} còn ${span(wait)} nữa thì chín`, act: null };
    if (mine) return { text: `Thu ${CROPS[p.crop].yield - p.lost} ${name}`, act: () => this.tend({ t: 'reap', i: s.i }, (r) => `Thu được ${Object.values(r.mats ?? {})[0] ?? 0} ${name}`) };
    return stealable(p) > 0 ? { text: `Hái trộm ${name}`, act: () => void this.pluck(s.i, name) } : { text: `${name} đã chín, phần còn lại để cho chủ`, act: null };
  }
  private async pluck(i: number, name: string): Promise<void> {
    const h = this.host, { events, spells, cam, player, sound } = this.ctx;
    if (!h || this.busy) return;
    this.busy = true;
    const r = await this.ledger.steal(h.id, i);
    this.busy = false;
    if (this.host?.id !== h.id) return;
    if (typeof r === 'string') { events.emit('notice', { text: r || 'Chưa hái được', tone: 'warn' }); return; }
    if (r.caught) {
      this.area.chase(player.pos.clone());
      spells.bolt(player.center(new THREE.Vector3()).setY(player.pos.y + 4), player.center(new THREE.Vector3()), new THREE.Color(h.pet ? PETS[h.pet as PetId].css : '#ffffff'), 0.2, 0.5);
      cam.shake(0.4);
      sound.call(this.ctx, 'hurt');
      events.emit('notice', { text: `${h.pet ? PETS[h.pet as PetId].name : 'Linh thú'} trông vườn đã đuổi bạn đi, mất một lượt hái`, tone: 'warn' });
      return;
    }
    if (r.home) this.host = r.home;
    this.paint();
    sound.call(this.ctx, 'pickup');
    events.emit('notice', { text: `Hái trộm được 1 ${name}. Chủ nhà sẽ biết là bạn`, tone: 'gold' });
  }
}
