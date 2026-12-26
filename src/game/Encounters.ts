import * as THREE from 'three';
import { fxMaterial } from '../engine/materials';
import type { Enemy } from '../entities/EnemyFactory';
import type { Encounter } from '../world/Area';
import type { BoxCollider } from '../world/Collision';
import type { GameContext } from './context';

interface Live { def: Encounter; enemies: Enemy[]; engaged: boolean; done: boolean; born: boolean }

/** Quản lý các trận trong khu vực: đặt quân, kích hoạt, kết giới Boss, ghi nhận đã dọn sạch. */
export class Encounters {
  private list: Live[] = [];
  private gate: { mesh: THREE.Mesh; box: BoxCollider } | null = null;
  private readonly gateMat = fxMaterial(/* glsl */ `uniform vec3 uCol; void main(){ float n=fbm2(vec2(vUv.x*7.,vUv.y*2.-uTime*.7)); float r=smoothstep(.45,.75,n);
    float e=pow(max(1.-vUv.y,0.),1.3); gl_FragColor=vec4(uCol*(r*1.6+.22)*e+uCol*2.*smoothstep(.05,0.,vUv.y),1.); }`, { uCol: { value: new THREE.Color(0.95, 0.09, 0.05) } });
  onCleared: (e: Encounter) => void = () => {};
  onEngaged: (e: Encounter) => void = () => {};
  constructor(private readonly ctx: GameContext) {}

  /** cleared: id các trận không cần dựng lại. */
  setup(defs: Encounter[], cleared: ReadonlySet<string>): void {
    this.openGate();
    this.list = defs.map((def) => {
      const done = cleared.has(def.id);
      return { def, done, engaged: false, born: !def.after, enemies: done || def.after ? [] : this.muster(def) };
    });
  }
  private muster(def: Encounter): Enemy[] { return def.spawns.map((s) => { const e = this.ctx.spawnEnemy(s.kind, s.x, s.z); e.place(s.x, s.z, Math.atan2(def.x - s.x, def.z - 6 - s.z)); return e; }); }
  /** Trạng thái từng trận để gửi cho đồng đội: 0 chưa đánh, 1 đang đánh, 2 đã dọn. */
  states(): number[] { return this.list.map((l) => (l.done ? 2 : l.engaged ? 1 : 0)); }
  /** Thành viên: nhận trạng thái từ trưởng đội. */
  sync(s: readonly number[]): void {
    this.list.forEach((l, i) => {
      if (s[i] >= 1 && !l.engaged && !l.done) this.engage(l);
      if (s[i] === 2 && !l.done) this.finish(l);
    });
  }
  private engage(l: Live): void {
    l.engaged = true;
    for (const e of l.enemies) e.alert();
    if (l.def.gate) this.closeGate(l.def.gate);
    this.onEngaged(l.def);
  }
  private finish(l: Live): void { l.done = true; this.openGate(); this.onCleared(l.def); }
  get boss(): Enemy | null {
    const l = this.list.find((x) => x.def.boss && x.engaged && !x.done);
    if (!l) return null;
    // Hai Boss cùng ra trận thì hiện thanh máu của kẻ đang khóa
    const { lockTarget } = this.ctx, all = this.ctx.enemies.filter((e) => e.def.boss && e.alive);
    return lockTarget && all.includes(lockTarget) ? lockTarget : all[0] ?? l.enemies.find((e) => e.def.boss) ?? null;
  }
  get engaged(): boolean { return this.list.some((l) => l.engaged && !l.done); }
  get defs(): Encounter[] { return this.list.map((l) => l.def); }
  get remaining(): number { return this.list.filter((l) => !l.done).length; }
  get next(): Encounter | null { return this.list.find((l) => !l.done)?.def ?? null; }

  update(): void {
    const { cave } = this.ctx;
    if (cave?.guest) return;
    const who = (cave ? cave.party : [this.ctx.player]).filter((p) => p.alive);
    for (const l of this.list) {
      if (l.done) continue;
      if (!l.born) { if (!this.list.some((q) => q.def.id === l.def.after && q.done)) continue; l.born = true; l.enemies = this.muster(l.def); }
      if (!l.engaged && who.length && (who.some((p) => Math.hypot(p.pos.x - l.def.x, p.pos.z - l.def.z) < l.def.r) || (!l.def.boss && l.enemies.some((e) => e.alerted)))) this.engage(l);
      if (l.engaged && l.enemies.every((e) => !e.alive)) this.finish(l);
    }
  }
  closeGate(g: NonNullable<Encounter['gate']>): void {
    const { collision, engine } = this.ctx, mesh = new THREE.Mesh(new THREE.PlaneGeometry(g.hx * 2, 4.2).translate(0, 2.1, 0), this.gateMat);
    mesh.position.set(g.x, collision.heightAt(g.x, g.z), g.z);
    engine.scene.add(mesh);
    const box: BoxCollider = { type: 'box', x: g.x, z: g.z, hx: g.hx, hz: g.hz, rot: 0 };
    collision.dynamic.add(box);
    this.gate = { mesh, box };
  }
  openGate(): void {
    if (!this.gate) return;
    this.ctx.collision.dynamic.delete(this.gate.box);
    this.gate.mesh.geometry.dispose();
    this.gate.mesh.removeFromParent();
    this.gate = null;
  }
}
