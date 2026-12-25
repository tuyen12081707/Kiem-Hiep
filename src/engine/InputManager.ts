import { goFullscreen, TOUCH } from './device';
import { browserStore, SaveStore, type Progress, type Settings } from './SaveStore';

export type Action =
  | 'attack' | 'guard' | 'wave' | 'dash' | 'swords' | 'jump' | 'dodge' | 'lock' | 'interact' | 'potion' | 'meditate' | 'talisman' | 'thunder' | 'array' | 'fly' | 'dharma' | 'palm' | 'domain' | 'cultivate' | 'pause' | 'cheat'
  | 'el1' | 'el2' | 'el3' | 'el4' | 'el5' | 'targetNext';
type Held = 'forward' | 'back' | 'left' | 'right' | 'guard' | 'sprint' | 'up';

/** Dùng event.code (vị trí phím) nên bộ gõ Telex/Unikey hay bố cục phím khác không làm hỏng điều khiển. */
const PRESS: Record<string, Action> = {
  KeyQ: 'wave', KeyE: 'dash', KeyR: 'swords', Space: 'jump', ShiftLeft: 'dodge', ShiftRight: 'dodge', Tab: 'lock',
  KeyF: 'interact', KeyG: 'potion', KeyT: 'meditate', KeyC: 'cultivate', Escape: 'pause', KeyP: 'pause', KeyK: 'cheat', KeyV: 'guard', KeyJ: 'attack', Backquote: 'targetNext',
  KeyX: 'talisman', KeyZ: 'thunder', KeyB: 'array', KeyH: 'fly', KeyN: 'dharma', KeyY: 'palm', KeyU: 'domain',
  Digit1: 'el1', Digit2: 'el2', Digit3: 'el3', Digit4: 'el4', Digit5: 'el5',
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
  /** Cần gạt ảo: hướng đơn vị, hoặc 0. */
  private readonly stick = { f: 0, r: 0, sprint: false };
  private readonly touch = { guard: false, up: false, attack: false };
  /** Đòn đánh đang chờ là do giữ nút sinh ra, không phải do bấm. */
  private fed = false;
  private lookX = 0;
  private lookY = 0;
  private wantLock = false;
  /** true khi game đang nhận điều khiển nhân vật (không ở menu). */
  active = false;
  sensitivity = 1;
  /** Phím giao diện (Esc, C) xử lý ngay cả khi mô phỏng đang dừng. */
  onUiAction: (a: 'pause' | 'cultivate' | 'cheat') => void = () => {};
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
    window.addEventListener('blur', () => { this.held.clear(); this.mouseGuard = false; this.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || TOUCH) return;
      e.preventDefault();
      if (!this.locked) this.requestLock();
      if (e.button === 0) this.press('attack');
      else if (e.button === 1) this.press('lock');
      else if (e.button === 2) { this.press('guard'); this.mouseGuard = true; }
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 2) this.mouseGuard = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      // Khi vừa khóa chuột, vài trình duyệt báo một cú nhảy rất lớn; chặn lại để camera không giật.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { if (this.active && Math.abs(e.deltaY) > 20) this.press('targetNext'); }, { passive: true });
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
  requestLock(): void {
    if (TOUCH) { goFullscreen(); return; }
    if (this.locked || !this.canvas.requestPointerLock) return;
    // Có thể bị từ chối (vừa nhấn Esc xong, trong iframe...). Game vẫn chơi được, click lần sau sẽ thử lại.
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.then === 'function') r.then(() => { this.wantLock = true; }, () => { this.wantLock = false; });
      else this.wantLock = true;
    } catch { this.wantLock = false; }
  }
  releaseLock(): void {
    this.wantLock = false;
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
    if (a === 'pause' || a === 'cultivate' || a === 'cheat') { this.onUiAction(a); return; }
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
  addLook(dx: number, dy: number): void { if (this.active) { this.lookX += dx; this.lookY += dy; } }
  /** Hướng di chuyển đang giữ: f tiến/lùi, r phải/trái. */
  direction(): { f: number; r: number } {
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
  isHeld(h: Held): boolean {
    if (!this.active) return false;
    if (h === 'guard' && (this.mouseGuard || this.touch.guard) || h === 'up' && this.touch.up || h === 'sprint' && this.stick.sprint) return true;
    for (const c of this.held) if (HOLD[c] === h) return true;
    return false;
  }
  takeLook(): { x: number; y: number } {
    const r = { x: this.lookX * this.sensitivity, y: this.lookY * this.sensitivity };
    this.lookX = this.lookY = 0;
    return r;
  }
  /** Bỏ thao tác đang chờ. Phím đang giữ vẫn được nhớ để qua cổng hay đóng bảng xong vẫn chạy tiếp. */
  clear(): void {
    this.buffer.clear();
    this.lookX = this.lookY = 0;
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
