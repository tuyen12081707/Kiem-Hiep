import { LENS } from '../engine/CameraRig';
import type { Action } from '../engine/InputManager';

/** Những gì cần gạt và nút ảo gửi vào InputManager. */
export interface TouchPort {
  press(a: Action): void;
  setStick(f: number, r: number, sprint: boolean): void;
  setTouch(h: 'guard' | 'up' | 'attack', on: boolean): void;
  addLook(dx: number, dy: number): void;
  /** Nhấc ngón khi đang vuốt, vận tốc cùng đơn vị với addLook, mỗi giây. */
  glide(vx: number, vy: number): void;
  zoomBy(v: number): void;
  ui(a: 'pause' | 'cultivate' | 'map'): void;
}
/** Chặn cú click trình duyệt tự sinh khi nhấc ngón: nó rơi trúng nút của bảng vừa mở ra bên dưới. */
const noClick = (el: HTMLElement): void => el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); });
const RADIUS = 54, DEAD = 0.2;
/** Vuốt nửa bề ngang màn hình là quay đúng nửa vòng, máy to hay nhỏ cũng vậy. Chia cho LENS.turn để ra đơn vị của chuột. */
const lookScale = (): number => Math.PI / (Math.max(480, window.innerWidth) * 0.5) / LENS.turn;
/** Vuốt dọc nhẹ hơn ngang. Kéo từ nút phải quá SLOP điểm ảnh mới tính là xoay, để bấm Chém không làm lệch góc nhìn. */
const RISE = 0.8, SLOP = 9;
/** Chạm đúp chỗ trống: hai lần chạm cách nhau tối đa chừng này mili giây và điểm ảnh. */
const TAP = { hold: 230, gap: 330, move: 14, apart: 70 };

/** Điều khiển cảm ứng: cần gạt nổi ở nửa trái, vuốt nửa phải để xoay camera, kéo từ nút cũng xoay được. */
export class TouchPad {
  readonly zone = document.createElement('div');
  readonly pad = document.createElement('div');
  private readonly stick = document.createElement('div');
  private stickId = -1;
  private ox = 0;
  private oy = 0;
  private readonly drags = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; free?: boolean; /** Đã kéo đủ xa để tính là xoay. */ on?: boolean; /** Vận tốc ngón tay, làm mượt. */ vx: number; vy: number; at: number }>();
  private readonly tap = { t: -1e9, x: 0, y: 0 };
  private scale = lookScale();
  private readonly releases = new Set<() => void>();

  constructor(private readonly port: TouchPort) {
    this.zone.className = 'touchzone';
    this.pad.className = 'pad';
    this.stick.className = 'stick';
    this.stick.innerHTML = '<i></i>';
    this.zone.append(this.stick);
    noClick(this.zone);
    this.zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.zone.setPointerCapture(e.pointerId);
      if (this.stickId < 0 && e.clientX < window.innerWidth * 0.42) {
        this.stickId = e.pointerId;
        // Gốc cần gạt đặt ngay dưới ngón tay, nhưng không sát mép để đẩy được mọi hướng
        this.ox = Math.max(RADIUS + 14, e.clientX); this.oy = Math.min(window.innerHeight - RADIUS - 14, e.clientY);
        this.stick.style.left = `${this.ox}px`; this.stick.style.top = `${this.oy}px`;
        this.stick.classList.add('on');
        this.moveStick(e);
      } else { this.track(e); const d = this.drags.get(e.pointerId); if (d) d.free = d.on = true; }
    });
    this.zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) this.moveStick(e); else this.drag(e); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.zone.addEventListener(k, (e) => {
      if (e.pointerId === this.stickId) this.endStick();
      const d = this.drags.get(e.pointerId);
      this.drags.delete(e.pointerId);
      // Vẩy ngang thật nhanh để đổi mục tiêu đang khóa
      if (d && k === 'pointerup' && e.timeStamp - d.t < 230 && Math.abs(e.clientX - d.x0) > 60 && Math.abs(e.clientX - d.x0) > 2 * Math.abs(e.clientY - d.y0)) this.port.press('targetNext');
      if (d && k === 'pointerup') { this.fling(d, e.timeStamp); this.touched(d, e); }
    });
    this.zone.addEventListener('contextmenu', (e) => e.preventDefault());
    const fit = (): void => { this.scale = lookScale(); this.pad.style.setProperty('--k', String(Math.min(1.35, Math.max(0.8, Math.min(window.innerWidth, window.innerHeight) / 390)))); };
    window.addEventListener('resize', fit);
    window.addEventListener('blur', () => this.reset());
    fit();
  }
  /** Đặt nút cách góc phải dưới (x, y) px, tính tới tâm nút. */
  place(el: HTMLElement, x: number, y: number): void { el.classList.add('at'); el.style.right = `${x}px`; el.style.bottom = `${y}px`; this.pad.append(el); }
  /** Biến phần tử thành nút: nhận ngay khi chạm, giữ được, và kéo thì xoay camera. */
  bind(el: HTMLElement, down: () => void, up: () => void = () => {}): void {
    let id = -1;
    const end = (at = 0): void => { if (id < 0) return; const d = this.drags.get(id); if (d && at) this.fling(d, at); this.drags.delete(id); id = -1; el.classList.remove('press'); this.releases.delete(drop); up(); }, drop = (): void => end();
    el.classList.add('tap');
    noClick(el);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (id >= 0) return;
      id = e.pointerId;
      el.setPointerCapture(id);
      this.track(e);
      this.releases.add(drop);
      el.classList.add('press');
      down();
    });
    el.addEventListener('pointermove', (e) => this.drag(e));
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(k, (e) => { if (e.pointerId === id) end(k === 'pointerup' ? e.timeStamp : 0); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** Buông hết: dùng khi mất tiêu điểm hoặc mở bảng. */
  reset(): void { this.endStick(); this.drags.clear(); for (const f of [...this.releases]) f(); }

  private track(e: PointerEvent): void { this.drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, vx: 0, vy: 0, at: e.timeStamp }); }
  /** Nhấc ngón lúc còn đang vuốt thì camera trôi thêm một chút; đã dừng ngón trước khi nhấc thì đứng yên. */
  private fling(d: { on?: boolean; vx: number; vy: number; at: number }, now: number): void {
    const v = Math.hypot(d.vx, d.vy); if (!d.on || now - d.at > 60 || v < 180) return;
    const k = Math.min(1, 1100 / v) * 0.55 * this.scale; this.port.glide(d.vx * k, d.vy * k * RISE);
  }
  /** Chạm đúp chỗ trống: camera về sau lưng. */
  private touched(d: { x0: number; y0: number; t: number }, e: PointerEvent): void {
    const p = this.tap; if (e.timeStamp - d.t > TAP.hold || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > TAP.move) { p.t = -1e9; return; }
    if (d.t - p.t < TAP.gap && Math.hypot(d.x0 - p.x, d.y0 - p.y) < TAP.apart) { p.t = -1e9; this.port.press('behind'); } else { p.t = e.timeStamp; p.x = d.x0; p.y = d.y0; }
  }
  private drag(e: PointerEvent): void {
    const d = this.drags.get(e.pointerId);
    if (!d) return;
    // Hai ngón cùng trên vùng trống: chụm hoặc xòe để kéo camera xa, gần
    const o = d.free ? [...this.drags.values()].find((v) => v !== d && v.free) : undefined;
    if (o) { const l0 = Math.hypot(d.x - o.x, d.y - o.y), l1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); this.port.zoomBy((l0 - l1) / 260); d.x = e.clientX; d.y = e.clientY; return; }
    if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < SLOP) return; d.on = true; d.x = e.clientX; d.y = e.clientY; d.at = e.timeStamp; return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Math.max(1, e.timeStamp - d.at) / 1000, k = 1 - Math.exp(-dt / 0.035);
    d.vx += (dx / dt - d.vx) * k; d.vy += (dy / dt - d.vy) * k; d.at = e.timeStamp;
    this.port.addLook(dx * this.scale, dy * this.scale * RISE);
    d.x = e.clientX; d.y = e.clientY;
  }
  private moveStick(e: PointerEvent): void {
    const x = e.clientX - this.ox, y = e.clientY - this.oy, d = Math.hypot(x, y), k = d > RADIUS ? RADIUS / d : 1;
    (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${x * k}px, ${y * k}px)`;
    const run = d > RADIUS * 1.15;
    this.stick.classList.toggle('run', run);
    if (d < RADIUS * DEAD) this.port.setStick(0, 0, false);
    else this.port.setStick(-y / d, x / d, run);
  }
  private endStick(): void {
    this.stickId = -1;
    this.stick.classList.remove('on', 'run');
    (this.stick.firstElementChild as HTMLElement).style.transform = '';
    this.port.setStick(0, 0, false);
  }
}
