import * as THREE from 'three';
import { TOWER } from '../core/balance';
import { floorOf, floorPower, spawnSpot, startFloor, type Floor } from '../core/tower';
import type { Enemy } from '../entities/EnemyFactory';
import type { GameContext } from './context';

export interface TowerHooks { onFloor(f: Floor, boss: Enemy | null): void; onCleared(f: Floor): void }
const CRIMSON = new THREE.Color(1.1, 0.12, 0.06);

/** Vạn Ma Tháp: gọi địch từng tầng trên võ đài, nghỉ giữa hai tầng. Không đụng tới tiến trình cốt truyện. */
export class Tower {
  floor: Floor;
  private phase: 'rest' | 'summon' | 'fight' = 'rest';
  private wait: number = TOWER.firstRest;
  private foes: Enemy[] = [];
  private toward = 0;
  /** Tầng cao nhất vượt được trong lượt này, 0 nếu chưa vượt tầng nào. */
  reached = 0;
  constructor(private readonly ctx: GameContext, best: number, private readonly hooks: TowerHooks) { this.floor = floorOf(startFloor(best)); }

  get power(): number { return floorPower(this.floor.n); }
  get resting(): boolean { return this.phase === 'rest'; }
  get secondsLeft(): number { return Math.ceil(this.wait); }
  get left(): number { return this.floor.foes.length - this.foes.filter((e) => !e.alive).length; }
  get boss(): Enemy | null { return this.phase === 'rest' ? null : this.foes.find((e) => e.def.boss && e.alive) ?? null; }
  /** Bỏ qua phần nghỉ còn lại. */
  skipRest(): void { if (this.resting) this.wait = 0; }

  /** Chỉ gọi khi đang chơi: mở bảng tu luyện hay tạm dừng thì giờ nghỉ đứng lại. */
  update(dt: number): void {
    this.wait -= dt;
    if (this.phase === 'rest') {
      if (this.wait > 0) return;
      const { player } = this.ctx;
      this.toward = Math.atan2(player.pos.x - TOWER.arena.x, player.pos.z - TOWER.arena.z);
      this.foes = [];
      this.phase = 'summon';
      this.wait = 0;
    }
    if (this.phase === 'summon') {
      // Dựng nhân vật khá nặng nên mỗi nhịp chỉ gọi một tên
      if (this.wait > 0) return;
      this.summon();
      this.wait = TOWER.stagger;
      if (this.foes.length === 1) this.hooks.onFloor(this.floor, this.boss);
      if (this.foes.length === this.floor.foes.length) this.phase = 'fight';
      return;
    }
    if (this.foes.some((e) => e.alive)) return;
    const done = this.floor;
    this.reached = done.n;
    this.floor = floorOf(done.n + 1);
    this.phase = 'rest';
    this.wait = TOWER.rest;
    this.hooks.onCleared(done);
  }
  private summon(): void {
    const { foes } = this.floor, i = this.foes.length, s = spawnSpot(i, foes.length, this.toward), e = this.ctx.spawnEnemy(foes[i], s.x, s.z);
    e.alert();
    this.foes.push(e);
    this.ctx.vfx.ring(e.pos.x, e.pos.y, e.pos.z, e.def.boss ? 5 : 2.2, CRIMSON, 0.6);
    this.ctx.vfx.aura(e.pos, CRIMSON, 20, 1, true);
    this.ctx.sound('summon', e.pos, 0.6);
  }
}
