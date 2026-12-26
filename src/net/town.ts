import { REALMS, UPGRADE_IDS, UPGRADES } from '../core/balance';
import { cleanName, parseBuild, type Build } from '../core/build';
import type { UpgradeId } from '../core/types';
import { cleanRoom } from './wire';
import { isLook, type LookId } from '../core/rank';

/** Tiên Thành: sân chung để gặp nhau, không đánh nhau. Mọi thứ nhận từ máy khác đều phải qua các hàm parse ở đây. */
export const TOWN = {
  slots: 5, publicRooms: 12,
  /** Gửi thưa hơn võ đài một nửa: chỉ cần nhìn thấy nhau đi lại, và dung lượng mạng miễn phí có hạn. */
  sendEvery: 200, idleEvery: 2000, delay: 300, stale: 7000, packet: 1500,
  /** Ẩn tab quá chừng này thì nhường chỗ. */
  hiddenKick: 60000,
  chatEvery: 1600, chatMax: 80, bubble: 6, log: 30,
  card: 600, sitters: 6, sittersTouch: 3, inviteLife: 30000,
} as const;

/** Phần ai cũng xem được trên thẻ tu sĩ. Chỉ gồm những gì hiện trên thẻ, không có đá hay tiến trình. */
export interface Card extends Pick<Build, 'path' | 'roots' | 'talents'> { realm: number; upgrades: Record<UpgradeId, number>; kills: number; tower: number; /** Mã động phủ, rỗng nếu chưa có sổ tu sĩ. */ home?: string; /** Tên tông môn, đạo lữ, sư phụ. */ sect?: string; mate?: string; master?: string; /** Danh hiệu mùa giải đang đeo. */ title?: LookId }
export const packCard = (c: Card): string => JSON.stringify({ r: c.realm, u: UPGRADE_IDS.map((k) => c.upgrades[k]), k: c.kills, w: c.tower, path: c.path, roots: c.roots, talents: c.talents, ...(c.home ? { h: c.home } : {}), ...(c.sect ? { s: c.sect } : {}), ...(c.mate ? { y: c.mate } : {}), ...(c.master ? { z: c.master } : {}), ...(c.title ? { i: c.title } : {}) });
const whole = (v: unknown, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
export function parseCard(raw: unknown): Card {
  let d: Record<string, unknown> = {};
  try { const v: unknown = typeof raw === 'string' && raw.length <= TOWN.card ? JSON.parse(raw) : null; if (v && typeof v === 'object' && !Array.isArray(v)) d = v as Record<string, unknown>; } catch { /* thẻ hỏng thì coi như phàm nhân */ }
  const realm = whole(d.r, REALMS.length - 1), u = Array.isArray(d.u) ? d.u : [], b = parseBuild(d, realm);
  return { realm, upgrades: Object.fromEntries(UPGRADE_IDS.map((k, i) => [k, whole(u[i], UPGRADES[k].max)])) as Record<UpgradeId, number>, kills: whole(d.k, 1e9), tower: whole(d.w, 9999), path: b.path, roots: b.roots, talents: b.talents, ...(typeof d.h === 'string' && /^t[0-9a-f]{16}$/.test(d.h) ? { home: d.h } : {}), ...(cleanName(d.s) ? { sect: cleanName(d.s).slice(0, 16) } : {}), ...(cleanName(d.y) ? { mate: cleanName(d.y) } : {}), ...(cleanName(d.z) ? { master: cleanName(d.z) } : {}), ...(isLook(d.i) ? { title: d.i } : {}) };
}

/** Từ tục thường gặp, so sau khi bỏ dấu cách và ký hiệu chen giữa. Danh sách ngắn để không chặn oan. */
const RUDE = ['địt', 'đụ má', 'đụ mẹ', 'đéo', 'đĩ', 'lồn', 'cặc', 'buồi', 'vcl', 'vkl', 'dmm', 'đmm', 'clgt', 'fuck', 'bitch'];
const RUDE_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${RUDE.map((w) => [...w.replace(/ /g, '')].join('[\\s.*_\\-]*')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
/** Một dòng chat sạch: bỏ ký tự điều khiển, đường dẫn và che từ tục. */
export const cleanChat = (s: unknown): string => (typeof s !== 'string' ? '' : s.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/(https?:\/\/|www\.)\S+/giu, '[liên kết]').replace(RUDE_RE, (w) => '*'.repeat([...w].length)).replace(/ +/g, ' ').trim().slice(0, TOWN.chatMax));

/** Lời nhắn riêng: mời tỷ thí, nhận lời, từ chối. */
export interface Call { k: 'i' | 'y' | 'n'; room: string }
export const packCall = (c: Call): string => `${c.k}|${c.room}`;
export function parseCall(raw: unknown): Call | null {
  const m = typeof raw === 'string' ? /^([iyn])\|([a-z0-9]{3,12})$/.exec(raw) : null;
  return m ? { k: m[1] as Call['k'], room: cleanRoom(m[2]) } : null;
}

/** Mã phòng do lời mời sinh ra: h là tỷ thí, b là bí cảnh. */
export const forCave = (room: string): boolean => room.startsWith('bc');

export const QUICK = ['Chào đạo hữu!', 'Cùng tỷ thí không?', 'Hảo kiếm pháp!', 'Đa tạ chỉ giáo.', 'Đợi ta một chút.', 'Cáo từ, hẹn gặp lại!'] as const;
export const REASONS = ['Nói tục, xúc phạm', 'Quấy rối, làm phiền', 'Tên không phù hợp', 'Gian lận'] as const;

/** Trưởng lão của thành, luôn có mặt để sân không trống. Đây là nhân vật của game, thẻ ghi rõ như vậy. */
export interface Elder { /** Mã ngoại hình trong FOLK_LOOKS. */ id: string; name: string; title: string; look: string; card: Card; line: string }
const elder = (id: string, name: string, title: string, sex: 'm' | 'f', outfit: number, realm: number, path: NonNullable<Build['path']>, els: Build['roots']['els'], line: string): Elder => ({
  id, name, title, line, look: JSON.stringify({ sex, outfit, regalia: outfit % 4 }),
  card: { realm, path, roots: { els, odd: null }, talents: [], upgrades: Object.fromEntries(UPGRADE_IDS.map((k) => [k, Math.min(UPGRADES[k].max, 2 + realm)])) as Record<UpgradeId, number>, kills: 0, tower: 0 },
});
export const ELDERS: Elder[] = [
  elder('tung', 'Huyền Tùng', 'Thủ thành trưởng lão', 'm', 2, 5, 'kiem', ['kim'], 'Tâm tĩnh thì kiếm tĩnh.'),
  elder('lam', 'Bạch Lam', 'Dược các chưởng sự', 'f', 1, 4, 'linh', ['moc', 'thuy'], 'Hái thuốc phải chờ sương tan.'),
  elder('mac', 'Mặc Vân', 'Tàng Kinh các', 'm', 3, 4, 'phap', ['hoa'], 'Sách trong các, muốn đọc cứ vào.'),
  elder('to', 'Tố Nguyệt', 'Cầm sư', 'f', 0, 3, 'the', ['tho', 'kim'], 'Đêm nay trăng sẽ rất tròn.'),
];
export const peerName = (s: unknown): string => cleanChat(cleanName(s)) || 'Vô Danh';
