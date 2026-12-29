import { goFullscreen, TOUCH } from './device';
import { browserStore, SaveStore, type Progress, type Settings } from './SaveStore';

export type Action =
  | 'attack' | 'guard' | 'wave' | 'dash' | 'swords' | 'jump' | 'dodge' | 'lock' | 'interact' | 'potion' | 'meditate' | 'fly' | 'slot1' | 'slot2' | 'slot3' | 'slot4' | 'element' | 'auto' | 'relic1' | 'relic2' | 'map' | 'cultivate' | 'pause' | 'cheat' | 'chat' | 'targetNext' | 'behind';
/** Bốn ô chiêu, phím 1 đến 4. */
export const SLOTS = ['slot1', 'slot2', 'slot3', 'slot4'] as const;
type Held = 'forward' | 'back' | 'left' | 'right' | 'guard' | 'sprint' | 'up';

/** Dùng event.code (vị trí phím) nên bộ gõ Telex/Unikey hay bố cục phím khác không làm hỏng điều khiển. */
const PRESS: Record<string, Action> = {
  KeyQ: 'wave', KeyE: 'dash', KeyR: 'swords', Space: 'jump', ShiftLeft: 'dodge', ShiftRight: 'dodge', Tab: 'lock',
  KeyF: 'interact', KeyG: 'element', KeyT: 'meditate', KeyC: 'cultivate', Escape: 'pause', KeyP: 'pause', KeyK: 'cheat', Enter: 'chat', NumpadEnter: 'chat', KeyV: 'guard', KeyJ: 'attack', Backquote: 'targetNext',
  KeyH: 'fly', KeyZ: 'auto', KeyI: 'relic1', KeyM: 'map',
  Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'potion', Digit6: 'relic1', Digit7: 'relic2',
};
const HOLD: Record<string, Held> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'up', KeyV: 'guard', ShiftLeft: 'sprint', ShiftRight: 'sprint',
};
/** Nhấn sớm tối đa chừng này giây vẫn được nhận, nên nối chiêu không cần canh từng khung hình. */
const BUFFER = 0.28;

/** Bàn phím + chuột + Pointer Lock, bộ đệm phím theo thời gian mô phỏng, và tự động lưu/tải tiến trình. */
export class InputManager {
  private readonly held = new Set<string>();
  private readonly buffer = new Map<Action, number>();
  /** Hướng đang giữ đúng lúc nhấn, để nhấn nhanh hoặc nhấn sớm vẫn ra đúng biến chiêu. */
  private readonly aim = new Map<Action, { f: number; r: number }>();
  private mouseGuard = false;
  private mouseAttack = false;
  /** Cần gạt ảo: hướng đơn vị, hoặc 0. */
  private readonly stick = { f: 0, r: 0, sprint: false };
  private readonly touch = { guard: false, up: false, attack: false };
  /** Tay lái tự động: hướng theo camera và các nút đang giữ. Tay người chơi luôn được ưu tiên. */
  readonly pilot = { f: 0, r: 0, sprint: false, guard: false };
  /** Đòn đánh đang chờ là do giữ nút sinh ra, không phải do bấm. */
  private fed = false;
  private lookX = 0;
  private lookY = 0;
  /** Quán tính sau khi nhấc ngón, điểm ảnh mỗi giây. */
  private glideX = 0;
  private glideY = 0;
  /** Đang kéo chuột trên nền, để vẫn xoay được khi trình duyệt không cho khóa con trỏ. */
  private grab = false;
  /** Đảo trục dọc. */
  flip = false;
  private wantLock = false;
  /** Con trỏ đang được thả cho người treo máy: giữ phím chạy là cầm lái, khi đó rê chuột xoay được mà khỏi phải nhấp. */
  loose = false;
  /** Trình duyệt vừa từ chối khóa con trỏ, hay gặp khi bấm Esc rồi chơi tiếp ngay: số lần phím chạy kế tiếp được thử lại. */
  private retry = 0;
  /** true khi game đang nhận điều khiển nhân vật (không ở menu). */
  active = false;
  sensitivity = 1;
  private zoomed = 0;
  /** Lăn chuột hoặc chụm hai ngón: dương là lùi xa. */
  zoomBy(v: number): void { this.zoomed += v; }
  takeZoom(): number { const v = this.zoomed; this.zoomed = 0; return v; }
  /** Phím giao diện (Esc, C) xử lý ngay cả khi mô phỏng đang dừng. */
  onUiAction: (a: 'pause' | 'cultivate' | 'cheat' | 'chat' | 'map') => void = () => {};
  /** Người chơi bấm Esc khi đang khóa chuột: trình duyệt nuốt phím, chỉ báo qua pointerlockchange. */
  onLockLost: () => void = () => {};

  private readonly saves = new SaveStore(browserStore());
  private autosaveSource: (() => Progress | null) | null = null;
  private autosaveTimer = 0;

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      // macOS không gửi keyup cho các phím nhấn kèm Cmd
      if (e.key === 'Meta') this.held.clear();
    });
    window.addEventListener('blur', () => { this.held.clear(); this.mouseGuard = this.mouseAttack = this.grab = false; this.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || TOUCH) return;
      e.preventDefault(); this.grab = true;
      if (!this.locked) this.requestLock();
      if (e.button === 0) { this.press('attack'); this.mouseAttack = true; }
      else if (e.button === 1) this.press('lock');
      else if (e.button === 2) { this.press('guard'); this.mouseGuard = true; }
    });
    window.addEventListener('mouseup', (e) => { if (!e.buttons) this.grab = false; if (e.button === 2) this.mouseGuard = false; if (e.button === 0) this.mouseAttack = false; });
    window.addEventListener('mousemove', (e) => {
      // Con trỏ đang tự do thì người chơi đưa chuột đi bấm nút, đừng quay camera theo
      if (!this.active || !(this.locked || this.grab || (this.loose && this.steering))) return;
      // Khi vừa khóa chuột, vài trình duyệt báo một cú nhảy rất lớn; chặn lại để camera không giật.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { if (this.active) this.zoomBy(Math.max(-1, Math.min(1, e.deltaY / 120)) * 0.09); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked && this.wantLock) {
        this.wantLock = false;
        this.clear();
        if (this.active) this.onLockLost();
      }
    });
    window.addEventListener('beforeunload', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); });
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  requestLock(tries = 3): void {
    if (TOUCH) { goFullscreen(); return; }
    this.retry = 0;
    if (this.locked || !this.canvas.requestPointerLock) return;
    // Có thể bị từ chối (vừa nhấn Esc xong, trong iframe...). Game vẫn chơi được, click lần sau sẽ thử lại.
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.then === 'function') r.then(() => { this.wantLock = true; }, () => { this.wantLock = false; this.retry = tries; });
      else this.wantLock = true;
    } catch { this.wantLock = false; }
  }
  releaseLock(): void {
    this.wantLock = false; this.retry = 0;
    if (this.locked) document.exitPointerLock();
  }
  private keydown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' && e.code !== 'Escape') return;
    const a = PRESS[e.code];
    if (e.code === 'Tab' || (this.active && (a || HOLD[e.code]))) e.preventDefault();
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    this.held.add(e.code);
    // Hộp mật lệnh lấy tiêu điểm ngay, phải chặn để chữ K không rơi vào ô nhập
    if (a === 'cheat') e.preventDefault();
    if (a === 'pause' || a === 'cultivate' || a === 'cheat' || a === 'map' || (a === 'chat' && this.active)) { if (a === 'chat') e.preventDefault(); this.onUiAction(a); return; }
    // Chỉ phím chạy: phím mở bảng hay bật treo máy lại đang muốn thả chuột
    if (this.active && HOLD[e.code] && this.retry > 0 && !this.loose) this.requestLock(this.retry - 1);
    if (a && this.active) this.press(a);
  }
  press(a: Action): void {
    if (a === 'attack') this.fed = false;
    else if (a === 'dodge' || a === 'jump' || a === 'guard') this.dropFed();
    this.buffer.set(a, BUFFER); this.aim.set(a, this.direction());
  }
  /** Bỏ nhát chém tự nối còn chờ, để rời nút Chém sang Né hay Nhảy không ra nhầm biến chiêu. */
  private dropFed(): void { if (this.fed) { this.buffer.delete('attack'); this.fed = false; } }
  setStick(f: number, r: number, sprint: boolean): void { this.stick.f = f; this.stick.r = r; this.stick.sprint = sprint; }
  setTouch(h: 'guard' | 'up' | 'attack', on: boolean): void { this.touch[h] = on; if (h === 'attack' && !on) this.dropFed(); }
  addLook(dx: number, dy: number): void { if (this.active) { this.lookX += dx; this.lookY += dy; this.glideX = this.glideY = 0; } }
  /** Nhấc ngón khi đang vuốt: trôi thêm một chút rồi dừng. */
  glide(vx: number, vy: number): void { if (this.active) { this.glideX = vx; this.glideY = vy; } }
  stopLook(): void { this.lookX = this.lookY = this.glideX = this.glideY = 0; }
  /** Hướng di chuyển đang giữ: f tiến/lùi, r phải/trái. */
  /** Người chơi đang tự cầm lái. */
  get steering(): boolean { return this.active && !!(this.stick.f || this.stick.r || this.touch.guard || this.mouseGuard || [...this.held].some((c) => HOLD[c] && HOLD[c] !== 'up')); }
  direction(): { f: number; r: number } {
    return this.active && (this.pilot.f || this.pilot.r) ? { f: this.pilot.f, r: this.pilot.r } : this.hands;
  }
  /** Hướng do chính tay người chơi giữ, không tính tay lái tự động. */
  get hands(): { f: number; r: number } {
    if (this.active && (this.stick.f || this.stick.r)) return { f: this.stick.f, r: this.stick.r };
    return { f: (this.isHeld('forward') ? 1 : 0) - (this.isHeld('back') ? 1 : 0), r: (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0) };
  }
  /** Hướng lúc nhấn phím a. */
  directionAt(a: Action): { f: number; r: number } { return this.aim.get(a) ?? { f: 0, r: 0 }; }
  /** Lấy phím ra khỏi bộ đệm: mỗi lần nhấn chỉ kích hoạt đúng một lần dù khung hình có 0 hay nhiều tick. */
  consume(a: Action): boolean { return this.buffer.delete(a); }
  peek(a: Action): boolean { return this.buffer.has(a); }
  tick(dt: number): void {
    // Giữ nút Chém thì tự nối đòn, đỡ phải gõ liên tục trên màn hình
    if (this.active && this.touch.attack && !this.buffer.has('attack')) { this.press('attack'); this.fed = true; }
    for (const [a, t] of this.buffer) {
      if (t - dt <= 0) this.buffer.delete(a); else this.buffer.set(a, t - dt);
    }
  }
  /** Đang giữ nút đánh: người cầm cung thì là đang kéo dây. */
  get drawing(): boolean { return this.active && (this.mouseAttack || this.touch.attack || this.held.has('KeyJ')); }
  isHeld(h: Held): boolean {
    if (!this.active) return false;
    if (h === 'guard' && (this.mouseGuard || this.touch.guard) || h === 'up' && this.touch.up || h === 'sprint' && (this.stick.sprint || this.pilot.sprint) || h === 'guard' && this.pilot.guard) return true;
    for (const c of this.held) if (HOLD[c] === h) return true;
    return false;
  }
  /** Phần xoay của khung này. Có dt thì trải ra chừng một hai khung cho êm tay, không có thì lấy hết ngay. */
  takeLook(dt?: number): { x: number; y: number } {
    if (dt && (this.glideX || this.glideY)) {
      this.lookX += this.glideX * dt; this.lookY += this.glideY * dt;
      const k = Math.exp(-11 * dt); this.glideX *= k; this.glideY *= k;
      if (Math.hypot(this.glideX, this.glideY) < 20) this.glideX = this.glideY = 0;
    }
    const k = dt === undefined || Math.abs(this.lookX) + Math.abs(this.lookY) < 0.3 ? 1 : 1 - Math.exp(-70 * dt), x = this.lookX * k, y = this.lookY * k;
    this.lookX -= x; this.lookY -= y;
    return { x: x * this.sensitivity, y: y * this.sensitivity * (this.flip ? -1 : 1) };
  }
  /** Bỏ thao tác đang chờ. Phím đang giữ vẫn được nhớ để qua cổng hay đóng bảng xong vẫn chạy tiếp. */
  clear(): void {
    this.buffer.clear();
    this.stopLook();
  }

  loadProgress(): Progress | null { return this.saves.load(); }
  saveProgress(p: Progress): boolean { return this.saves.save(p); }
  loadSettings(): Settings { return this.saves.loadSettings(); }
  saveSettings(s: Settings): void { this.saves.saveSettings(s); }
  bindAutosave(source: () => Progress | null): void { this.autosaveSource = source; }
  tickAutosave(dt: number): void {
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 10) this.flush();
  }
  flush(): void {
    this.autosaveTimer = 0;
    const p = this.autosaveSource?.();
    if (p) this.saves.save(p);
  }
}
