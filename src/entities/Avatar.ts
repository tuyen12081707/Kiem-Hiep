/** Dữ liệu avatar của người chơi: thuần dữ liệu, không phụ thuộc Three.js để bản lưu và test dùng được. */
import { HEROES, heroOf } from '../core/heroes';

export const FACE_KEYS = ['faceWidth', 'jaw', 'chin', 'chinSharp', 'cheek', 'eyeSize', 'eyeSpace', 'eyeHeight', 'eyeTilt', 'noseWidth', 'noseHeight', 'noseLength', 'mouthWidth', 'lips', 'brow', 'ear', 'full'] as const;
export type FaceKey = (typeof FACE_KEYS)[number];
export const HAIR_STYLES = ['topknot', 'swept', 'ponytail', 'halfup', 'long', 'wild'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export const PALETTES = {
  skin: [0xf2caa8, 0xe8bb95, 0xd6a27a, 0xc08a62, 0x99663f, 0x6b4429],
  hair: [0x100d0e, 0x2a1a14, 0x4d2d1b, 0x6d6a6c, 0xd9d6d2, 0x5c1418, 0x1c2a4a],
  eye: [0x3a2416, 0x6b4a22, 0x2c5a4c, 0x2f5f8f, 0x6a4a8a, 0x8f1f1c, 0xb8862c],
  lip: [0xb5665a, 0xc4504a, 0xa62b30, 0xd98a80, 0x7a2f3a],
} as const;
export interface Outfit { name: string; robe: number; robe2: number; trim: number; inner: number; cape: number; ribbon: number }
export const OUTFITS: Outfit[] = [
  { name: 'Bạch Hạc', robe: 0xd3dbd3, robe2: 0x2c5a55, trim: 0xb8893a, inner: 0xf6f2e8, cape: 0x1f6b63, ribbon: 0x37b89a },
  { name: 'Huyền Vũ', robe: 0x23262e, robe2: 0x14161c, trim: 0xa8323a, inner: 0xd8d2c6, cape: 0x5a1620, ribbon: 0xc23a40 },
  { name: 'Thanh Trúc', robe: 0x4c7a5c, robe2: 0x213a30, trim: 0xd8c690, inner: 0xf0ead8, cape: 0x2a5240, ribbon: 0xd8c690 },
  { name: 'Hồng Mai', robe: 0xb23b46, robe2: 0x4a1622, trim: 0xe0b45a, inner: 0xf8e6de, cape: 0x7c1f2e, ribbon: 0xf0c66a },
  { name: 'Lam Nguyệt', robe: 0x5a86b8, robe2: 0x1f3358, trim: 0xd9e2ee, inner: 0xf2f5fa, cape: 0x28477c, ribbon: 0xbcd6f2 },
  { name: 'Tử Yên', robe: 0x7c66a6, robe2: 0x2f2348, trim: 0xe2c8f0, inner: 0xf4eefa, cape: 0x4a3578, ribbon: 0xd2b2ee },
  { name: 'Thanh Hoa', robe: 0xe6ecf4, robe2: 0x274f96, trim: 0x7ea6dd, inner: 0xf8fafc, cape: 0x1f4688, ribbon: 0xb8dcff },
  // Ba bộ mở bằng thành tích mùa, xem LOOKS trong core/rank.ts
  { name: 'Ngân Long', robe: 0xc9d2dc, robe2: 0x4a5a70, trim: 0xf2f6fa, inner: 0xf8fafc, cape: 0x5a6c84, ribbon: 0xe6f0fa },
  { name: 'Xích Viêm', robe: 0xd8481c, robe2: 0x3a0c08, trim: 0xffb040, inner: 0xffe8d0, cape: 0x8a1c0c, ribbon: 0xff8a3c },
  { name: 'Kim Ô', robe: 0xd8a838, robe2: 0x3c2408, trim: 0xfff0b8, inner: 0xfff8e4, cape: 0x8a5c14, ribbon: 0xffe08a },
];
/** Mấy bộ đầu ai cũng mặc được. */
export const FREE_OUTFITS = 7;
export const BROWS = ['Lá liễu', 'Kiếm mày', 'Ngang', 'Rậm'] as const;
export const MARKS = ['Không', 'Hoa điền', 'Ấn lửa', 'Sẹo mắt', 'Kẻ mắt đỏ', 'Vân ma'] as const;
/** Tên các bộ trong regalia.ts, để ở đây cho bản lưu và test dùng được mà không cần Three.js. */
export const REGALIA_NAMES = ['Không', 'Vân Kiếm', 'Huyền Giáp', 'Tinh Bào', 'Linh Vũ'] as const;
export const BEARDS = ['Không', 'Lún phún', 'Ria mép', 'Ria và chòm', 'Ria thưa'] as const;
export const HAIR_NAMES: Record<HairStyle, string> = { topknot: 'Búi kiếm khách', swept: 'Vuốt ngược', ponytail: 'Đuôi ngựa', halfup: 'Nửa búi', long: 'Xõa dài', wild: 'Phong trần' };
export const FACE_LABELS: { group: string; keys: [FaceKey, string][] }[] = [
  { group: 'Khuôn mặt', keys: [['faceWidth', 'Bề ngang mặt'], ['jaw', 'Quai hàm'], ['cheek', 'Gò má'], ['full', 'Má đầy'], ['chin', 'Độ dài cằm'], ['chinSharp', 'Cằm nhọn'], ['ear', 'Tai']] },
  { group: 'Mắt', keys: [['eyeSize', 'Cỡ mắt'], ['eyeSpace', 'Khoảng cách'], ['eyeHeight', 'Cao thấp'], ['eyeTilt', 'Xếch mắt'], ['brow', 'Gờ mày']] },
  { group: 'Mũi và miệng', keys: [['noseWidth', 'Cánh mũi'], ['noseHeight', 'Sống mũi'], ['noseLength', 'Độ dài mũi'], ['mouthWidth', 'Bề ngang miệng'], ['lips', 'Độ dày môi']] },
];
export interface Avatar {
  sex: 'm' | 'f';
  /** Số thứ tự trong HEROES, quyết định cả nam nữ. */
  hero: number;
  hair: HairStyle;
  hat: boolean;
  glasses: boolean;
  cape: boolean;
  /** Bộ pháp y trong regalia.ts, 0 là không mặc. */
  regalia: number;
  skin: number; hairColor: number; eyeColor: number; lip: number; outfit: number;
  brow: number; mark: number; beard: number;
  face: Record<FaceKey, number>;
}
const flatFace = (): Record<FaceKey, number> => Object.fromEntries(FACE_KEYS.map((k) => [k, 0])) as Record<FaceKey, number>;
export const defaultAvatar = (sex: 'm' | 'f' = 'm'): Avatar => ({
  sex, hero: heroOf(sex), hair: sex === 'm' ? 'topknot' : 'halfup', hat: sex === 'm', glasses: false, cape: true, regalia: 0, skin: sex === 'm' ? 1 : 0, hairColor: 0, eyeColor: sex === 'm' ? 0 : 1, lip: sex === 'm' ? 0 : 1, outfit: 0, brow: sex === 'm' ? 1 : 0, mark: 0, beard: 0, face: flatFace(),
});
/** Nhân vật dựng sẵn. Chỉ là bộ thông số nặn mặt, không chứa ảnh. */
export interface Preset { name: string; avatar: Avatar }
export const PRESETS: Preset[] = [
  { name: 'Hắc Mi thiếu hiệp', avatar: { ...defaultAvatar('m'), hair: 'swept', hat: false, skin: 2, lip: 0, brow: 3, beard: 1, outfit: 1,
    face: { ...flatFace(), faceWidth: 0.2, jaw: -0.2, full: 0.2, chin: 0.2, chinSharp: 0.15, cheek: -0.1, eyeSize: -0.3, eyeSpace: 0.15, eyeTilt: 0, noseWidth: 0.25, noseHeight: 0, noseLength: 0, mouthWidth: 0.1, lips: 0.25, brow: 0.2 } } },
];
const pick = (r: () => number, n: number): number => Math.min(n - 1, Math.floor(r() * n));
export function randomAvatar(sex: 'm' | 'f', r: () => number = Math.random): Avatar {
  const a = defaultAvatar(sex);
  for (const k of FACE_KEYS) a.face[k] = Math.round((r() + r() - 1) * 85) / 100;
  a.hair = HAIR_STYLES[pick(r, HAIR_STYLES.length)];
  a.hat = r() < 0.2; a.cape = r() < 0.75;
  a.skin = pick(r, 4); a.hairColor = r() < 0.6 ? pick(r, 3) : pick(r, PALETTES.hair.length); a.eyeColor = pick(r, PALETTES.eye.length); a.lip = pick(r, PALETTES.lip.length);
  a.outfit = pick(r, FREE_OUTFITS); a.brow = pick(r, BROWS.length); a.mark = r() < 0.6 ? 0 : pick(r, MARKS.length); a.beard = sex === 'm' && r() < 0.35 ? 1 + pick(r, 3) : 0;
  return a;
}
/** Đọc avatar từ bản lưu: thiếu hoặc hỏng trường nào thì dùng mặc định trường đó, nên bản lưu cũ vẫn mở được. */
export function parseAvatar(d: unknown): Avatar {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  const idx = (v: unknown, n: number, def: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : def);
  const hero = idx(o.hero, HEROES.length, heroOf(o.sex === 'f' ? 'f' : 'm')), a = defaultAvatar(HEROES[hero].sex);
  a.hero = hero;
  if (HAIR_STYLES.includes(o.hair as HairStyle)) a.hair = o.hair as HairStyle;
  if (typeof o.hat === 'boolean') a.hat = o.hat;
  if (typeof o.glasses === 'boolean') a.glasses = o.glasses;
  if (typeof o.cape === 'boolean') a.cape = o.cape;
  a.skin = idx(o.skin, PALETTES.skin.length, a.skin); a.hairColor = idx(o.hairColor, PALETTES.hair.length, a.hairColor);
  a.eyeColor = idx(o.eyeColor, PALETTES.eye.length, a.eyeColor); a.lip = idx(o.lip, PALETTES.lip.length, a.lip);
  a.outfit = idx(o.outfit, OUTFITS.length, a.outfit); a.brow = idx(o.brow, BROWS.length, a.brow); a.mark = idx(o.mark, MARKS.length, a.mark); a.beard = a.sex === 'm' ? idx(o.beard, BEARDS.length, 0) : 0;
  a.regalia = idx(o.regalia, REGALIA_NAMES.length, 0);
  const f = (o.face && typeof o.face === 'object' ? o.face : {}) as Record<string, unknown>;
  for (const k of FACE_KEYS) { const v = f[k]; if (typeof v === 'number' && Number.isFinite(v)) a.face[k] = Math.max(-1, Math.min(1, v)); }
  return a;
}
