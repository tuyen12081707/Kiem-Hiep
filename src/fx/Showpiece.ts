import * as THREE from 'three';
import { MOVE, WAVE } from '../core/balance';
import type { Piece } from '../vendor/vfx/index';

/** Hiệu ứng lớn của 00GameDevs (MIT, xem src/vendor/vfx): kiếm khí, nghìn nhát chém, hắc lôi giáng. */
export type ShowId = 'wave' | 'heaven' | 'slashes' | 'doom';
export const SHOWS: ShowId[] = ['wave', 'heaven', 'slashes', 'doom'];
type Fan = new (scene: THREE.Object3D, o: Record<string, unknown>) => { origin: THREE.Vector3; waves: Record<string, THREE.Mesh>[]; trigger(): void; setProgress(p: number): void };
/** Kiếm khí. Lưỡi bay trùng với đạn thật (speed, life) để né và gạt theo mắt nhìn là đúng. Bỏ nét mực đen và khói của bản gốc, tô đặc lưỡi kiếm để còn rõ màu giữa trời sáng. */
function blade(F: unknown, scale: number, shot: { speed: number; life: number }): Piece {
  const group = new THREE.Group(), duration = 1.55, reach = shot.speed * shot.life, fan = new (F as Fan)(group, { count: 1, travelDistance: reach / scale, theme: 'azure', scale, intensity: 1, duration });
  fan.origin.set(0, 0, 0);
  fan.trigger();
  for (const w of fan.waves) {
    for (const k of ['inkLinesMesh', 'smokeMesh', 'inkVeilMesh', 'needlesMesh']) w[k].removeFromParent();
    for (const k of ['bladeMesh', 'auraMesh']) (w[k].material as THREE.Material).blending = THREE.NormalBlending;
  }
  let t = 0;
  // Nghịch đảo đường bay của bộ gốc: đoạn 0..0.86 đi hết quãng đường theo 1 - (1 - x)^1.52
  const at = (s: number): number => { const k = Math.min(1, s / shot.life); return k < 1 ? 0.86 * (1 - (1 - k) ** (1 / 1.52)) : Math.min(1, 0.86 + (s - shot.life) * 0.6); }, end = shot.life + 0.24;
  return { group, duration, get finished() { return t >= end; }, reset() { t = 0; group.visible = true; }, setOptions() { /* cố định */ }, update(dt) { t = Math.min(end, t + dt); fan.setProgress(at(t)); } };
}
/** Mỗi loại một bản dựng sẵn. Người khác dùng cùng chiêu thì chiếm luôn bản đó, đỡ tốn GPU. */
export class Showpieces {
  readonly group = new THREE.Group();
  private readonly list = new Map<ShowId, Piece>();
  /** Bộ mã khá nặng nên tải riêng. Phải xong trước warmUp() để shader được compile sẵn. */
  async load(): Promise<void> {
    const [w, s, d] = await Promise.all([import('../vendor/vfx/energySwordWave.js'), import('../vendor/vfx/thousandSlashes.js'), import('../vendor/vfx/darkLightning.js')]);
    const life = { start: 0.05, end: 0.36 };
    this.list.set('wave', blade(w.EnergySwordWaveFanVFX, 0.6, WAVE));
    this.list.set('heaven', blade(w.EnergySwordWaveFanVFX, 1.05, MOVE.heaven));
    this.list.set('slashes', s.createThousandSlashesEffect({ id: 'slashes', seed: 7, lifecycle: life }, { color: '#7a5cff', size: 1.5, duration: 7, detail: 0.7, density: 0.6 }));
    // Lớp chữ X trắng của bản gốc chớp 5 lần mỗi giây: chói mắt và che màn hình, bỏ
    this.list.get('slashes')?.group.children.find((o) => o.renderOrder === 17)?.removeFromParent();
    this.list.set('doom', d.createDarkLightningEffect({ seed: 0 }, { size: 1, speed: 1.3 }));
    for (const p of this.list.values()) {
      // Bộ gốc kèm đèn riêng. Đổi số đèn lúc chơi buộc compile lại mọi shader nên bỏ đèn, giữ phần phát sáng
      const lights: THREE.Object3D[] = [];
      p.group.traverse((o) => { if (o instanceof THREE.Light) lights.push(o); });
      for (const l of lights) l.removeFromParent();
      p.group.visible = false;
      this.group.add(p.group);
    }
  }
  play(id: ShowId, x: number, y: number, z: number, yaw: number): void {
    const p = this.list.get(id);
    if (!p) return;
    p.group.position.set(x, y, z);
    p.group.rotation.y = yaw;
    p.reset();
    // Hắc lôi: bỏ đoạn tụ lực dài ở đầu để sét chạm đất đúng lúc
    if (id === 'doom') p.seek?.(0.9);
    p.update(1e-4);
  }
  update(dt: number, eye: THREE.Vector3): void { for (const p of this.list.values()) if (p.group.visible) { p.setCameraPosition?.(eye); p.update(dt); if (p.finished) p.group.visible = false; } }
  clear(): void { for (const p of this.list.values()) p.group.visible = false; }
}
