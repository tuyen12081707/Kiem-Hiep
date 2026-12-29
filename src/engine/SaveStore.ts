import { TOUCH } from './device';
import { CARRY, carryList, type Loadout, REALMS, SKILL_IDS, UPGRADES, UPGRADE_IDS } from '../core/balance';
import { newBuild, parseBuild, type Build } from '../core/build';
import { fits, gifted, newHoldings, parseHoldings, type Holdings } from '../core/hero';
import { defaultAvatar, parseAvatar, type Avatar } from '../entities/Avatar';
import type { AreaId, SkillId, UpgradeId } from '../core/types';

/** Giới hạn kéo camera gần và xa. */
export const REACH = [0.5, 1.7] as const;
export interface Settings { master: number; music: number; sfx: number; sensitivity: number; /** Camera gần hay xa, 1 là mặc định. */ reach: number; quality: 'low' | 'medium' | 'high'; /** Người chơi đã tự chọn mức đồ họa. */ picked?: boolean; /** Camera tự về sau lưng khi chạy: 0 tắt, 1 vừa, 2 nhanh. Thiếu thì là 1. */ follow?: 0 | 1 | 2; /** Đảo trục dọc. */ flip?: boolean }
export interface Progress extends Build, Holdings {
  version: 1;
  area: AreaId;
  stones: number;
  realm: number;
  upgrades: Record<UpgradeId, number>;
  skills: SkillId[];
  /** Chiêu trong bốn ô, phím 1 đến 4. */
  carried: Loadout;
  /** id các trận đã dọn sạch, ví dụ "bamboo:0". */
  cleared: string[];
  finished: boolean;
  kills: number;
  parries: number;
  deaths: number;
  playTime: number;
  /** Số lần đã phá đảo rồi hành tẩu lại. Bản lưu cũ không có thì là 0. */
  cycle: number;
  /** Tầng cao nhất đã vượt ở Vạn Ma Tháp. Bản lưu cũ không có thì là 0. */
  tower: number;
  /** Diện mạo người chơi. Bản lưu cũ không có thì dùng mặc định. */
  avatar: Avatar;
}
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const SAVE_KEY = 'than-kiem-luc.save';
const SETTINGS_KEY = 'than-kiem-luc.settings';
const AREAS: AreaId[] = ['bamboo', 'temple', 'huashan'];

export const defaultSettings = (): Settings => ({ master: 0.8, music: 0.6, sfx: 0.9, sensitivity: 1, reach: 1, quality: TOUCH ? 'medium' : 'high' });
export const newProgress = (): Progress => ({
  version: 1, area: 'bamboo', stones: 0, realm: 0,
  upgrades: { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 },
  skills: ['combo'], carried: [null, null, null, null], cleared: [], finished: false, kills: 0, parries: 0, deaths: 0, playTime: 0, cycle: 0, tower: 0, avatar: defaultAvatar(), ...newBuild(), ...newHoldings(),
});

const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : null;

/** Kiểm tra dữ liệu đọc từ localStorage. Trả về null nếu hỏng, khi đó game coi như chưa có bản lưu. */
export function parseProgress(raw: string | null): Progress | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (!d || typeof d !== 'object' || d.version !== 1 || !AREAS.includes(d.area as AreaId)) return null;
    const p = newProgress();
    p.area = d.area as AreaId;
    const stones = int(d.stones, 0, 1e7), realm = int(d.realm, 0, REALMS.length - 1);
    if (stones === null || realm === null) return null;
    p.stones = stones;
    p.realm = realm;
    const ups = (d.upgrades ?? {}) as Record<string, unknown>;
    for (const id of UPGRADE_IDS) p.upgrades[id] = int(ups[id], 0, UPGRADES[id].max) ?? 0;
    if (Array.isArray(d.skills)) p.skills = SKILL_IDS.filter((s) => s === 'combo' || (d.skills as unknown[]).includes(s));
    if (Array.isArray(d.cleared)) p.cleared = d.cleared.filter((c): c is string => typeof c === 'string');
    p.finished = d.finished === true;
    p.kills = int(d.kills, 0, 1e9) ?? 0;
    p.parries = int(d.parries, 0, 1e9) ?? 0;
    p.deaths = int(d.deaths, 0, 1e9) ?? 0;
    p.playTime = typeof d.playTime === 'number' && Number.isFinite(d.playTime) ? Math.max(0, d.playTime) : 0;
    p.cycle = int(d.cycle, 0, 99) ?? 0;
    p.tower = int(d.tower, 0, 9999) ?? 0;
    p.avatar = parseAvatar(d.avatar);
    Object.assign(p, parseBuild(d, p.realm));
    Object.assign(p, parseHoldings(d, p.realm, p.seed));
    // Chiêu tặng kèm cảnh giới và đường tu: bản lưu cũ đã đủ điều kiện thì có luôn, tay còn trống thì mang theo
    const gifts = SKILL_IDS.filter((s) => gifted(p, s) && !p.skills.includes(s));
    p.skills.push(...gifts);
    p.carried = carryList(p.skills.filter((s) => fits(p, s)), Array.isArray(d.carried) ? [...(d.carried as unknown[]), ...Array(Math.max(0, CARRY - d.carried.length)).fill(null), ...gifts] : undefined);
    return p;
  } catch {
    return null;
  }
}

export class SaveStore {
  constructor(private readonly store: KeyValueStore | null) {}
  load(): Progress | null {
    try { return parseProgress(this.store?.getItem(SAVE_KEY) ?? null); } catch { return null; }
  }
  save(p: Progress): boolean {
    try { this.store?.setItem(SAVE_KEY, JSON.stringify(p)); return this.store !== null; } catch { return false; }
  }
  loadSettings(): Settings {
    const s = defaultSettings();
    try {
      const d = JSON.parse(this.store?.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
      for (const k of ['master', 'music', 'sfx'] as const) {
        const v = d[k];
        if (typeof v === 'number' && v >= 0 && v <= 1) s[k] = v;
      }
      if (typeof d.reach === 'number' && d.reach >= REACH[0] && d.reach <= REACH[1]) s.reach = d.reach;
      if (typeof d.sensitivity === 'number' && d.sensitivity >= 0.2 && d.sensitivity <= 3) s.sensitivity = d.sensitivity;
      if (d.follow === 0 || d.follow === 1 || d.follow === 2) s.follow = d.follow;
      if (d.flip === true) s.flip = true;
      if (d.picked === true) s.picked = true;
      // Bản cũ luôn ghi sẵn mức Cao dù chưa ai chọn, nên trên điện thoại chỉ tin khi người chơi đã tự chọn
      if (TOUCH && !s.picked) return s;
      if (d.quality === 'low' || d.quality === 'medium' || d.quality === 'high') s.quality = d.quality;
    } catch { /* cài đặt hỏng: dùng mặc định */ }
    return s;
  }
  saveSettings(s: Settings): void {
    try { this.store?.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* bộ nhớ đầy hoặc bị chặn: bỏ qua */ }
  }
}
export function browserStore(): KeyValueStore | null {
  try { return window.localStorage; } catch { return null; }
}
