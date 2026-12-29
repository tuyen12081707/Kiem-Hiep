import { HEROES } from '../core/heroes';
import type { Avatar } from './Avatar';

/** Nhân vật đăng ký xuất chiến ở võ đài. Lưu riêng, không đụng tới nhân vật chính trong bản lưu. */
const KEY = 'than-kiem-luc.xuatchien';
/** Số thứ tự trong HEROES, hoặc null là dùng nhân vật chính. */
export function parseFighter(raw: string | null): number | null {
  try { const v = JSON.parse(raw ?? '') as { hero?: unknown } | null, h = v?.hero; return typeof h === 'number' && Number.isInteger(h) && h >= 0 && h < HEROES.length ? h : null; } catch { return null; }
}
/** Người đăng ký mặc y phục riêng của họ, còn pháp y theo đường tu của mình. */
export const fighterAvatar = (main: Avatar, hero: number | null): Avatar => (hero === null || hero === main.hero ? main : { ...main, hero, sex: HEROES[hero].sex, outfit: 0 });
let memory: string | null = null;
export const readFighter = (): number | null => { try { memory = localStorage.getItem(KEY); } catch { /* trình duyệt chặn bộ nhớ thì nhớ tạm tới lúc đóng trang */ } return parseFighter(memory); };
export function saveFighter(hero: number | null): void {
  memory = hero === null ? null : JSON.stringify({ hero });
  try { if (memory) localStorage.setItem(KEY, memory); else localStorage.removeItem(KEY); } catch { /* như trên */ }
}
