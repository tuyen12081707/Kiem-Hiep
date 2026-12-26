import * as THREE from 'three';
import { wrapAngle } from '../core/math';
import { npcAt, type Npc } from '../core/npcs';
import { parseAvatar } from '../entities/Avatar';
import { folkStyle } from '../entities/rigStyles';
import { RemoteFoe } from '../entities/RemoteFoe';
import type { GameContext } from './context';

/** Một người đứng trong khu, chờ mình tới nói chuyện. */
export interface Figure { npc: Npc; foe: RemoteFoe }
/** Người giao việc ở khu vực chính và các màn hành trình. Trưởng lão trong Tiên Thành do Town dựng. */
export class Folk {
  here: Figure | null = null;
  private slow = 0;
  private readonly head = new THREE.Vector3();
  constructor(private readonly ctx: GameContext) {}
  /** Dựng người của nơi này trước khi vào, để lúc chơi không khựng. */
  enter(place: string): void {
    this.clear();
    const npc = npcAt(place), { spawn: s, collision } = this.ctx.world.area;
    if (!npc) return;
    const foe = new RemoteFoe(this.ctx, `npc-${npc.id}`, npc.name, folkStyle(npc.id) ?? parseAvatar({ sex: npc.sex, outfit: npc.outfit, regalia: npc.attire }), () => {});
    // Màn hành trình: đứng chếch bên phải lối vào, cách chỗ mình hiện ra vài bước
    const [x, z] = npc.at ?? [s.x + Math.sin(s.yaw) * 2.2 - Math.cos(s.yaw) * 2.9, s.z + Math.cos(s.yaw) * 2.2 + Math.sin(s.yaw) * 2.9];
    foe.place(x, z, Math.atan2(s.x - x, s.z - z));
    foe.pos.y = collision.heightAt(x, z); foe.prev.copy(foe.pos);
    foe.rig.unarm();
    foe.rig.setVisible(true);
    foe.poseRig(0.4); foe.interpolate(1, 0.016);
    this.here = { npc, foe };
  }
  clear(): void { this.here?.foe.dispose(); this.here = null; }
  update(dt: number): void {
    const f = this.here?.foe, p = this.ctx.player;
    if (!f) return;
    f.savePrev();
    const d = f.distTo(p.pos);
    // Quay về phía mình khi mình lại gần, và không cho đi xuyên qua người
    if (d < 7) f.yaw += wrapAngle(f.yawTo(p.pos) - f.yaw) * Math.min(1, dt * 3);
    if (d < 0.75 && p.alive && p.pos.y - f.pos.y < 1.6) { const k = (0.75 - d) / Math.max(d, 0.01); p.moveBy((p.pos.x - f.pos.x) * k, (p.pos.z - f.pos.z) * k); }
    if (++this.slow % 2 === 0) f.poseRig(dt * 2);
  }
  render(alpha: number, dt: number): void { this.here?.foe.interpolate(alpha, dt); }
  /** Người đang ở đủ gần để nói chuyện. */
  near(): Npc | null { const h = this.here; return h && h.foe.distTo(this.ctx.player.pos) < 2.6 ? h.npc : null; }
  top(): THREE.Vector3 | null { const f = this.here?.foe; return f ? this.head.copy(f.renderPos).setY(f.renderPos.y + 2.02) : null; }
}
