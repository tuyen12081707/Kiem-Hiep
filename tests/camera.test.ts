import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { CameraRig, LENS, type Ride } from '../src/engine/CameraRig';
import { SaveStore, type Settings } from '../src/engine/SaveStore';
import { CollisionWorld } from '../src/world/Collision';

const DT = 1 / 60, flat = (): CollisionWorld => new CollisionWorld(() => 0, []);
const make = (yaw = 0): CameraRig => { const c = new CameraRig(new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 500)); c.snap(0, 0, 0, yaw); return c; };
/** Chạy camera một quãng, trả về tốc độ góc lớn nhất và khoảng cách đổi nhiều nhất giữa hai khung. */
function roll(c: CameraRig, w: CollisionWorld, time: number, at: (t: number) => { me: THREE.Vector3; foe?: THREE.Vector3 | null; ride?: Ride | null }): { peak: number; hop: number } {
  let peak = 0, hop = 0, d0 = -1;
  for (let t = 0; t < time; t += DT) {
    const s = at(t), y = c.yaw; c.update(DT, s.me, s.foe ? { pos: s.foe, height: 1.8 } : null, w, s.ride ?? null);
    const d = c.camera.position.distanceTo(new THREE.Vector3(s.me.x, s.me.y + 1.5, s.me.z));
    peak = Math.max(peak, Math.abs(wrapAngle(c.yaw - y)) / DT); if (d0 >= 0) hop = Math.max(hop, Math.abs(d - d0)); d0 = d;
  }
  return { peak, hop };
}

describe('cần camera tránh vật cản', () => {
  it('đất phẳng thì dùng hết chiều dài, không nâng góc', () => {
    expect(flat().boom(0, 1.5, 0, 0.7, 0.4, 8.6, LENS.lift)).toEqual({ rise: 0, open: 1 });
  });
  it('lùi dần tới vách thì độ dài đổi liên tục, không nhảy theo bậc mẫu đo', () => {
    // Vách dốc cao 12 m cách gốc 6 m về phía -Z
    const w = new CollisionWorld((_x, z) => 12 * Math.min(1, Math.max(0, (-z - 6) / 0.8)), []); let last = -1, low = 1;
    for (let z = 4; z > -4; z -= 0.01) { const { open } = w.boom(0, 1.5, z, 0, 0.4, 8.6, LENS.lift); if (last >= 0) expect(Math.abs(open - last)).toBeLessThan(0.02); last = open; low = Math.min(low, open); }
    expect(low).toBeLessThan(0.4);
  });
  it('dốc thoải sau lưng thì nâng góc nhìn chứ không kéo gần', () => {
    const r = new CollisionWorld((_x, z) => Math.max(0, -z) * 0.75, []).boom(0, 1.5, 0, 0, 0.4, 8.6, LENS.lift);
    expect(r.rise).toBeGreaterThan(0.02); expect(r.open).toBeGreaterThan(0.97);
  });
  it('nhà đặc thì kéo gần, sượt qua mép thì chưa', () => {
    const w = flat(); w.walls.push({ x: 0, z: -6, r: 3, top: 8 });
    expect(w.boom(0, 1.5, 0, 0, 0.4, 8.6, LENS.lift).open).toBeCloseTo(3 / (Math.cos(0.4) * 8.6), 1);
    expect(w.boom(2.98, 1.5, 0, 0, 0.4, 8.6, LENS.lift).open).toBeGreaterThan(0.98);
    let last = -1; for (let x = 0; x < 4; x += 0.02) { const { open } = w.boom(x, 1.5, 0, 0, 0.4, 8.6, LENS.lift); if (last >= 0) expect(Math.abs(open - last)).toBeLessThan(0.05); last = open; }
  });
  it('đứng sát nhà rồi chạy ra: kéo vào và thả ra đều không giật, và không bao giờ gần tới mức làm mờ người', () => {
    const w = flat(); w.walls.push({ x: 0, z: -7, r: 4, top: 9 }); const c = make();
    const r = roll(c, w, 5, (t) => ({ me: new THREE.Vector3(Math.sin(t * 1.4) * 8, 0, -1) })); expect(r.hop).toBeLessThan(0.3);
    roll(c, w, 2, () => ({ me: new THREE.Vector3(0, 0, -2.6) })); expect(c.camera.position.distanceTo(new THREE.Vector3(0, 1.5, -2.6))).toBeGreaterThan(LENS.near - 0.5);
  });
  it('hất chuột nhìn lên thật nhanh, kể cả khi camera đang kéo ra xa: không khung nào chui xuống sân, và nửa giây sau đã về gần', () => {
    const me = new THREE.Vector3(), far = (c: CameraRig): number => c.camera.position.distanceTo(new THREE.Vector3(0, 1.5, 0));
    for (const reach of [0.5, 1, 1.7]) for (const n of [3, 8, 20]) {
      const c = make(); c.reach = reach; roll(c, flat(), 1, () => ({ me }));
      for (let i = 0; i < n + 36; i++) { if (i < n) c.look(0, -0.8 / n / LENS.tilt); c.update(DT, me, null, flat()); expect(c.camera.position.y).toBeGreaterThan(0.2); }
      expect(far(c)).toBeLessThan(4.6);
    }
  });
  it('đang ngẩng nhìn mà chạy ngang qua nhà hoặc xoay ngang đều tay thì cần vẫn thu êm', () => {
    const w = new CollisionWorld(() => -30, []); w.walls.push({ x: 0, z: -7, r: 4, top: 9 });
    for (const pitch of [0.1, -0.15, -0.3]) {
      const c = make(), me = new THREE.Vector3(-8, 0, -1); c.pitch = pitch; roll(c, w, 2, () => ({ me }));
      expect(roll(c, w, 5, (t) => { c.pitch = pitch; me.x = -8 * Math.cos(t * 1.4); return { me }; }).hop).toBeLessThan(0.25);
      const d = make(1.6); me.set(0, 0, 0); d.pitch = pitch; roll(d, w, 2, () => ({ me }));
      expect(roll(d, w, 5, () => { d.pitch = pitch; d.look(1.3 * DT / LENS.turn, 0); return { me }; }).hop).toBeLessThan(0.25);
    }
  });
});

describe('khóa mục tiêu', () => {
  const me = new THREE.Vector3();
  it('địch vòng sát người hay lao xuyên qua thì camera không quay giật', () => {
    expect(roll(make(), flat(), 6, (t) => ({ me, foe: new THREE.Vector3(Math.sin(t * 5), 0, Math.cos(t * 5)) })).peak).toBeLessThan(LENS.lock.edge + 0.1);
    expect(roll(make(), flat(), 6, (t) => ({ me, foe: new THREE.Vector3(0.05, 0, Math.sin(t * 2.4) * 6) })).peak).toBeLessThan(LENS.lock.edge + 0.1);
  });
  it('địch ở xa bên hông thì xoay về phía nó, còn lệch chút ít thì đứng yên', () => {
    const c = make(); roll(c, flat(), 3, () => ({ me, foe: new THREE.Vector3(8, 0, 0) })); expect(c.yaw).toBeGreaterThan(1.2);
    const d = make(); roll(d, flat(), 2, () => ({ me, foe: new THREE.Vector3(0.6, 0, 8) })); expect(Math.abs(d.yaw)).toBeLessThan(0.01);
  });
  it('người chơi xoay thì được nhường tay, buông ra mới về lại', () => {
    const c = make(), foe = new THREE.Vector3(0, 0, 7); roll(c, flat(), 1, () => ({ me, foe }));
    c.look(-1.2 / LENS.turn, 0); roll(c, flat(), 0.3, () => ({ me, foe })); expect(c.yaw).toBeGreaterThan(1.1);
    roll(c, flat(), 3, () => ({ me, foe })); expect(Math.abs(c.yaw)).toBeLessThan(0.2);
  });
});

describe('tự về sau lưng', () => {
  const run = (f: number, r: number, follow: 0 | 1 | 2, foe: THREE.Vector3 | null = null): number => {
    const c = make(); c.follow = follow; const p = new THREE.Vector3(), l = Math.hypot(f, r) || 1;
    roll(c, flat(), 2, () => { p.x += ((Math.sin(c.yaw) * f - Math.cos(c.yaw) * r) / l) * 6 * DT; p.z += ((Math.cos(c.yaw) * f + Math.sin(c.yaw) * r) / l) * 6 * DT; return { me: p, ride: { f, r, foe } }; });
    return c.yaw;
  };
  it('chạy sang phải thì quay dần về phải, chạy sang trái thì ngược lại', () => { expect(run(0, 1, 1)).toBeLessThan(-0.4); expect(run(0, -1, 1)).toBeGreaterThan(0.4); });
  it('chạy thẳng, chạy lùi, hoặc đã tắt thì đứng yên', () => { expect(run(1, 0, 1)).toBeCloseTo(0); expect(run(-1, 0, 2)).toBeCloseTo(0); expect(run(0, 1, 0)).toBeCloseTo(0); });
  it('mức nhanh quay nhanh hơn mức vừa', () => { expect(Math.abs(run(0, 1, 2))).toBeGreaterThan(Math.abs(run(0, 1, 1)) * 1.3); });
  it('không quay lưng lại địch đang đánh mình', () => { expect(Math.abs(run(0, 1, 1, new THREE.Vector3(4, 0, 9)))).toBeLessThan(Math.abs(run(0, 1, 1)) * 0.75); });
  it('đẩy phím vào tường, người không đi được, thì camera không quay', () => { const c = make(); roll(c, flat(), 2, () => ({ me: new THREE.Vector3(), ride: { f: 0, r: 1, foe: null } })); expect(c.yaw).toBeCloseTo(0); });
  it('nút về sau lưng quay êm rồi dừng đúng hướng', () => { const c = make(); c.behind(2.5); expect(roll(c, flat(), 1, () => ({ me: new THREE.Vector3() })).peak).toBeLessThan(10); expect(c.yaw).toBeCloseTo(2.5, 3); });
});

describe('thiết lập', () => {
  const load = (o: object): Settings => new SaveStore({ getItem: (k) => (k === 'than-kiem-luc.settings' ? JSON.stringify(o) : null), setItem: () => {}, removeItem: () => {} }).loadSettings();
  it('bản cũ thiếu hai mục mới vẫn đọc được và giữ độ nhạy đã chỉnh', () => {
    const s = load({ master: 0.5, sensitivity: 1.7, reach: 1.2 }); expect(s.sensitivity).toBe(1.7); expect(s.reach).toBe(1.2); expect(s.follow ?? 1).toBe(1); expect(s.flip ?? false).toBe(false);
  });
  it('giữ lựa chọn mới, bỏ giá trị rác', () => {
    expect(load({ follow: 0, flip: true })).toMatchObject({ follow: 0, flip: true });
    const s = load({ follow: 9, flip: 'có' }); expect(s.follow).toBeUndefined(); expect(s.flip).toBeUndefined();
  });
});
