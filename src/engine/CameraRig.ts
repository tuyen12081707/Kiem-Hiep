import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import type { Boom, CollisionWorld } from '../world/Collision';
import { U } from './materials';

/** Góc nhìn chếch từ trên xuống lúc bình thường. */
const TILT = 0.4;
/** Số liệu lái camera. Góc tính bằng radian, tốc độ bằng radian mỗi giây. */
export const LENS = {
  /** Chuột đi một điểm ảnh thì quay chừng này: ngang, rồi dọc (nhẹ hơn vì hay lỡ tay). */
  turn: 0.0023, tilt: 0.0016,
  /** Điểm ngắm lệch sang vai phải nhân vật chừng này mét. */
  side: 0.45,
  /** Tia dò chếch hai bên: lệch bao nhiêu radian, và được nới bao nhiêu phần. */
  feel: [[0.14, 0.2], [-0.14, 0.2], [0.32, 0.5], [-0.32, 0.5]],
  /** Đất dâng sau lưng: nâng góc tối đa chừng này trước khi phải kéo gần. */
  lift: 0.42,
  /** Không kéo gần hơn mức này, vì gần nữa thì chính người chơi bị làm mờ. */
  near: 2.7,
  /** Tốc độ thu cần nhanh nhất, mét mỗi giây. */
  reel: 8,
  /** Tay đang hất lên nhìn trời thì sân và dốc sau lưng chặn cần gần như tức khắc: được thu nhanh gấp chừng này. Chạy và xoay đều thì không. */
  scoop: 5,
  /** Dò vật cản trước chừng này giây. */
  ahead: 0.5,
  /** Buông tay xoay chừng này giây thì máy mới lái tiếp. */
  yield: 1,
  /** Khóa mục tiêu: trần tốc độ khi địch sát người, khi ở xa, và khi địch sắp ra khỏi khung. */
  lock: { close: 0.7, far: 2.3, edge: 3 },
  /** Tự về sau lưng: tắt, vừa, nhanh. */
  follow: [0, 1.3, 2.1],
  /** Đi theo tay lái tự động. */
  lead: 1.7,
} as const;

/** Hướng người chơi đang chạy so với camera, và địch gần nhất đang đánh để đừng quay lưng lại nó. */
export interface Ride { f: number; r: number; foe: THREE.Vector3 | null }

/** Camera góc nhìn thứ ba: xoay tay, tự về sau lưng, bám mềm mục tiêu đang khóa, tránh đất và nhà, rung màn hình. */
export class CameraRig {
  yaw = 0;
  pitch = TILT;
  distance = 8.6;
  /** Người chơi kéo gần hay xa. */
  reach = 1;
  /** Mức tự về sau lưng, chỉ số trong LENS.follow. */
  follow = 1;
  private readonly focus = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private trauma = 0;
  private time = 0;
  private fovKick = 0;
  private roll = 0;
  private zoom = 1;
  private pullTo = 1;
  private pullT = 0;
  /** Chiều dài cần khi không vướng gì, phần dùng được, và góc phải nâng thêm vì đất dâng. */
  private span = 8.6;
  private open = 1;
  private rise = 0;
  private calm = 0;
  private reel = 0;
  /** Góc vừa ngẩng lên bằng tay từ khung trước, và độ gấp 0..1 suy ra từ nó, tắt dần trong nửa giây. */
  private flick = 0;
  private haste = 0;
  private hoist = 0;
  /** Hướng khung trước và tốc độ quay đang có, kể cả do tay người chơi. */
  private was = 0;
  private sweep = 0;
  private beat = 0;
  private readonly probe = [1, 1, 1, 1, 1];
  /** Vừa đặt lại chỗ: khung kế tiếp nhận ngay vị trí, không trượt tới. */
  private fresh = true;
  /** Tốc độ góc do máy lái, có quán tính nên không bao giờ giật. */
  private spin = 0;
  private drive = 0;
  /** Người chơi vừa xoay: đầy là 1, vơi dần về 0. Rung tay vài điểm ảnh không đủ làm đầy. */
  private hand = 0;
  private grip = 9;
  private home: { from: number; by: number; tilt: number; t: number; time: number } | null = null;
  private heading = 0;
  private headingT = 0;
  private vx = 0;
  private vz = 0;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  snap(x: number, y: number, z: number, yaw: number): void {
    this.focus.set(x, y + 1.5, z); this.last.set(x, y, z);
    this.yaw = yaw;
    this.pitch = TILT;
    this.zoom = 1;
    this.pullT = this.trauma = this.spin = this.drive = this.hand = this.headingT = this.vx = this.vz = 0;
    this.home = null; this.fresh = true;
  }
  shake(v: number): void { this.trauma = Math.min(1, this.trauma + v); }
  kick(v: number): void { this.fovKick = Math.max(this.fovKick, v); }
  /** Lùi máy ra xa `k` lần trong `time` giây để thấy trọn chiêu lớn. */
  pull(k: number, time: number): void { if (this.pullT <= 0 || k >= this.pullTo) this.pullTo = k; this.pullT = Math.max(this.pullT, time); }
  /** Người chơi tự xoay. */
  look(dx: number, dy: number): void {
    if (!dx && !dy) return;
    const a = dx * LENS.turn, b = dy * LENS.tilt;
    this.yaw = wrapAngle(this.yaw - a);
    const was = this.pitch; this.pitch = clamp(this.pitch + b, -0.42, 1.15); this.flick += Math.max(0, was - this.pitch);
    this.hand = Math.min(LENS.yield, this.hand + (Math.abs(a) + Math.abs(b)) * 3);
    if (this.hand > 0.3) this.home = null;
  }
  /** Quay êm về hướng cho trước, thường là sau lưng người chơi. */
  behind(yaw: number): void { const by = wrapAngle(yaw - this.yaw); this.hand = 0; this.home = { from: this.yaw, by, tilt: this.pitch, t: 0, time: 0.26 + Math.abs(by) * 0.11 }; }
  /** Vừa đổi mục tiêu: máy lái lại ngay, khỏi chờ hết lúc nhường tay. */
  resume(): void { this.hand = 0; }
  /** Tay lái tự động báo hướng đang đi, gọi mỗi nhịp mô phỏng. */
  lead(yaw: number): void { this.heading = yaw; this.headingT = 0.12; }

  /** Tốc độ góc để bám địch đang khóa. Địch sát người chỉ trôi chậm vì hướng rất nhiễu; ở xa hoặc sắp ra khỏi khung mới xoay nhanh. */
  private chase(dx: number, dz: number, d: number): number {
    const a = wrapAngle(Math.atan2(dx, dz) - this.yaw), size = Math.abs(a), far = smoothstep(1.2, 4.5, d), { lock } = LENS;
    // Góc nhìn thấy địch tính từ camera chứ không phải từ người: địch vòng ra sau lưng vài mét vẫn còn trong khung
    const back = this.span * this.open * Math.cos(this.pitch) + d * Math.cos(a), half = Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect);
    const edge = smoothstep(0.6, 0.95, Math.atan2(d * Math.abs(Math.sin(a)), Math.max(0.3, back)) / half) + smoothstep(4.5, 2, back);
    const slow = Math.min(Math.max(0, size - lerp(0.6, 0.12, far)) * lerp(1.4, 3.2, far), lerp(lock.close, lock.far, far));
    // Địch ở ngay sau lưng thì dấu của góc đổi liên tục: đang quay chiều nào thì quay tiếp chiều đó
    const s = size > 2.4 && Math.abs(this.spin) > 0.15 ? Math.sign(this.spin) : Math.sign(a);
    // Người chơi chạy vòng quanh địch thì camera vòng theo, để giữ phím ngang vẫn là đi quanh địch. Bù dư 10% cho phần trễ, thiếu là càng chạy càng văng xa
    const mine = clamp((dx * this.vz - dz * this.vx) / Math.max(1, d * d), -2.3, 2.3) * smoothstep(0.9, 2, d) * 1.1;
    return clamp(s * Math.max(slow, Math.min(1, edge) * lock.edge * smoothstep(0.1, 0.5, size)) + mine, -lock.edge, lock.edge);
  }
  /** Tốc độ góc để về sau lưng khi chạy chéo hoặc ngang. Chạy về phía camera thì thôi. */
  private trail(ride: Ride, target: THREE.Vector3): number {
    const l = Math.hypot(ride.f, ride.r); if (l < 0.1) return 0;
    // Nhân theo tốc độ đi thật: đẩy phím vào tường thì camera không được quay
    const front = ride.f / l, v = (-ride.r / l) * smoothstep(-0.7, -0.05, front) * (0.38 + 0.62 * Math.max(0, front)) * LENS.follow[this.follow] * smoothstep(1, 4, Math.hypot(this.vx, this.vz));
    if (!ride.foe) return v;
    const b = wrapAngle(Math.atan2(ride.foe.x - target.x, ride.foe.z - target.z) - this.yaw);
    return b * v < 0 ? v * (1 - smoothstep(0.25, 0.6, Math.abs(b))) : v;
  }

  /**
   * Dò chỗ trống sau lưng. Vách có thể che người mà chưa che điểm ngắm, nên dò cả hai. Các tia chếch và tia nhìn trước cho cần thu vào từ trước khi mép vách quét tới;
   * chúng thay phiên nhau mỗi khung một tia, vì hàm độ cao khá nặng với điện thoại.
   */
  private reachOut(world: CollisionWorld, dt: number, ax: number, ay: number, az: number, long: number): Boom {
    const { yaw, pitch, probe } = this, cast = (x: number, y: number, z: number, a: number): Boom => world.boom(x, y, z, a, pitch, long, LENS.lift), out = cast(ax, ay, az, yaw);
    out.open = Math.min(out.open, cast(ax + Math.cos(yaw) * LENS.side, ay, az - Math.sin(yaw) * LENS.side, yaw).open);
    if (dt > 0) this.sweep = this.fresh ? 0 : damp(this.sweep, clamp(wrapAngle(yaw - this.was) / dt, -4, 4), 10, dt);
    const turn = (this.beat = (this.beat + 1) % 6);
    LENS.feel.forEach(([off, ease], i) => { if (this.fresh || turn === [0, 1, 3, 4][i]) probe[i] = lerp(cast(ax, ay, az, yaw + off).open, 1, ease); });
    if (this.fresh) probe[4] = 1;
    else if (turn % 3 === 2) {
      // Tới lúc vách che thật thì cần đã thu gần xong. Chênh cao quá thì điểm đoán rơi vào vách hoặc ra ngoài mép, bỏ
      const x = ax + this.vx * LENS.ahead, z = az + this.vz * LENS.ahead, up = world.heightAt(x, z) - world.heightAt(ax, az);
      probe[4] = Math.abs(up) < 2.5 ? cast(x, ay + up, z, yaw + this.sweep * LENS.ahead * 0.7).open + 0.03 : 1;
    }
    out.open = Math.min(out.open, ...probe);
    return out;
  }

  update(dt: number, target: THREE.Vector3, lock: { pos: THREE.Vector3; height: number } | null, world: CollisionWorld, ride: Ride | null = null): void {
    this.time += dt;
    this.hand = Math.max(0, this.hand - dt); this.headingT -= dt;
    if (dt > 0) { const k = 1 - Math.exp(-12 * dt); this.vx += ((target.x - this.last.x) / dt - this.vx) * k; this.vz += ((target.z - this.last.z) / dt - this.vz) * k; }
    this.last.copy(target);
    const k = 1 - Math.exp(-14 * dt);
    this.focus.x += (target.x - this.focus.x) * k;
    this.focus.z += (target.z - this.focus.z) * k;
    // Trên không thì theo độ cao thật chậm, nếu không mỗi cú nhảy là một lần cả màn hình nhấp nhô
    const gap = target.y + 1.5 - this.focus.y, airborne = target.y - world.heightAt(target.x, target.z) > 0.12;
    this.grip = damp(this.grip, airborne ? 1.4 + 6 * smoothstep(1.2, 2.6, Math.abs(gap)) : 9, 7, dt);
    this.focus.y += gap * (1 - Math.exp(-this.grip * dt));

    // Nhường tay cho người chơi, rồi lấy lại dần
    const free = 1 - smoothstep(0.15, 0.6, this.hand);
    let want = this.distance * this.reach, turn = 0;
    if (lock) {
      const dx = lock.pos.x - target.x, dz = lock.pos.z - target.z, d = Math.hypot(dx, dz), behind = Math.max(0, -Math.cos(Math.atan2(dx, dz) - this.yaw)) * Math.min(d, 9);
      this.home = null;
      turn = this.chase(dx, dz, d);
      this.pitch = damp(this.pitch, clamp(TILT + 0.02 - (lock.height - 1.8) * 0.04 - (lock.pos.y - target.y) * 0.04 + behind * 0.02, 0.2, 0.62), 3 * free, dt);
      want = clamp(want + d * 0.16 + behind * 0.3, 4.8, 15);
    } else if (this.home) {
      const h = this.home, q = smoothstep(0, h.time, (h.t += dt));
      this.yaw = wrapAngle(h.from + h.by * q); this.pitch = lerp(h.tilt, TILT, q);
      if (h.t >= h.time) this.home = null;
    } else if (this.headingT > 0) turn = clamp(wrapAngle(this.heading - this.yaw) * 2.2, -LENS.lead, LENS.lead);
    const trail = ride && !lock && !this.home && this.headingT <= 0 ? this.trail(ride, target) * free : 0;
    this.drive = damp(this.drive, trail, trail ? 3.2 : 8, dt);
    this.spin = damp(this.spin, turn * free, 9, dt);
    this.yaw = wrapAngle(this.yaw + (this.spin * free + this.drive) * dt);

    this.zoom = damp(this.zoom, (this.pullT -= dt) > 0 ? this.pullTo : 1, 3.5, dt);
    this.span = this.fresh ? want : damp(this.span, want, 6, dt);
    const long = this.span * this.zoom;
    // Lệch vai phải nhẹ để nhân vật không che mục tiêu.
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ax = this.focus.x - fz * LENS.side, ay = this.focus.y + (this.zoom - 1) * 1.7, az = this.focus.z + fx * LENS.side;
    const b = this.reachOut(world, dt, ax, ay, az, long);
    this.was = this.yaw;
    const snap = this.fresh;
    if (snap) { this.open = b.open; this.rise = b.rise; this.reel = 0; this.fresh = false; }
    this.rise = damp(this.rise, b.rise, b.rise > this.rise ? 8 : 2.2, dt);
    // Vướng thì thu vào nhanh nhưng có đà (không giật), hết vướng chờ một nhịp rồi mới thả ra từ từ: chạy dọc hàng vật cản không bị thụt ra thụt vào
    if (dt > 0) { this.haste = Math.max(this.haste - dt * 2, Math.min(1, this.flick / dt / 1.2)); this.flick = 0; }
    if (b.open < this.open - 0.004) { if (this.calm <= 0) this.reel = 0; this.reel = Math.min(damp(this.reel, (this.open - b.open) * 13, 16, dt), LENS.reel * lerp(1, LENS.scoop, this.haste * smoothstep(0.35, 0.1, this.pitch)) / long); this.open = Math.max(b.open, this.open - this.reel * dt); this.calm = 0.35; }
    else if ((this.calm -= dt) > 0) this.reel = 0;
    else { this.reel = Math.min(damp(this.reel, (b.open - this.open) * 2.4, 5, dt), LENS.reel * 0.5 / long); this.open = Math.min(Math.max(b.open, this.open), this.open + this.reel * dt); }
    const arm = Math.max(Math.min(LENS.near, long), long * this.open), tilt = this.pitch + this.rise, cp = Math.cos(tilt), sp = Math.sin(tilt);
    U.uHero.value.set(this.focus.x, this.focus.y - 0.3, this.focus.z, 1);
    const c = this.camera;
    c.position.set(ax - fx * cp * arm, ay + sp * arm, az - fz * cp * arm);
    // Sân ngang chân người thì không bao giờ được chui xuống, kể cả lúc hất chuột nhìn lên mà cần chưa thu kịp.
    // Gò thấp thì nhấc máy lên. Còn đang lọt vào vách dựng đứng thì đừng nhấc, nếu không camera bay vọt lên nóc vách; cần đang thu lại sẽ tự ra
    const crest = world.crest(c.position.x, c.position.z) + 0.25; c.position.y = Math.max(c.position.y, Math.min(crest, target.y + 0.75));
    const sunk = Math.max(0, crest - c.position.y), up = sunk * smoothstep(2, 0.8, sunk);
    this.hoist = snap ? up : damp(this.hoist, up, 14, dt); c.position.y += this.hoist;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma, t = this.time * 34;
    c.position.x += Math.sin(t * 1.1) * s * 0.22;
    c.position.y += Math.sin(t * 1.37 + 2) * s * 0.2;
    c.lookAt(ax + fx * 2, ay - sp * 0.6 + Math.sin(t * 0.9) * s * 0.12, az + fz * 2);
    this.roll = Math.sin(t * 0.83 + 1) * s * 0.03;
    c.rotateZ(this.roll);
    this.fovKick = damp(this.fovKick, 0, 6, dt);
    // Màn dọc hẹp ngang: mở rộng góc nhìn để vẫn thấy địch hai bên
    const fov = (c.aspect < 1.1 ? Math.min(84, Math.atan(Math.tan(0.52) / c.aspect) * 360 / Math.PI) : 56) + this.fovKick;
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
