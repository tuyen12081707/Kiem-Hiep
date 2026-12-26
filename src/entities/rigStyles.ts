import { ARMS } from '../core/arms';
import type { EnemyKind } from '../core/types';
import { OUTFITS, PALETTES, type Avatar } from './Avatar';
import type { RigStyle } from './CharacterRig';
import { HEROES } from '../core/heroes';
import type { ModelId } from './CharacterModels';
import type { Trinket } from './trinkets';

const base: RigStyle = {
  model: 'hero_m', parts: [], scale: 1, palette: {}, look: {}, morph: {}, cape: null, capeLength: 1.05, capeWidth: 1, ribbon: null,
  skirtLength: 0.74, weapon: 'sword', glow: 0x3dffb0, glowPower: 0.7, rim: 0x2a4a44, eyeGlow: null,
};
/** Dùng mẫu nhân vật làm sẵn thay cho bản tự dựng. Mẫu có texture liền nên các mục nặn mặt, tóc, y phục không áp vào được. */
export const READY_MADE = true;
/** Màu nhuộm mẫu làm sẵn theo thứ tự OUTFITS: vải, viền, tua và ngọc. null là giữ màu gốc của mẫu. */
const DYES: ([number, number, number] | null)[] = [null, [0x3c4250, 0xa82a30, 0xd0453c], [0x9fcbb0, 0x1f6848, 0x7fe0b0], [0xc23a48, 0xe0a848, 0xf0c66a], [0x86aede, 0x1f3f80, 0xbcd6f2], [0xb7a0e0, 0x4a2c8c, 0xc79bff], [0xf4f7fc, 0x2450a8, 0x7fb4ff], [0xdde6f0, 0x5a6e8c, 0xe6f2ff], [0xe8501e, 0x2c0a08, 0xff9a3c], [0xf0b838, 0x4a1c08, 0xffe694]];
/** Ngoại hình từng nhân vật trong HEROES. cloth, trim là màu áo riêng (y phục số 0), bỏ trống là giữ màu gốc của mẫu. */
interface HeroLook { model: ModelId; cloth?: number; trim?: number; hair?: number; accent: number; metal?: number; weapon?: RigStyle['weapon']; glow?: number; trinkets?: readonly Trinket[]; scale?: number; rim?: number; tint?: number; attire?: number; cape?: number }
export const HERO_LOOKS: Record<string, HeroLook> = {
  phong: { model: 'ready_m', accent: 0x3f9fc4 },
  nguyet: { model: 'ready_f', accent: 0xb8d8b4 },
  han: { model: 'ready_m', cloth: 0xe4f0fa, trim: 0x3f78b0, hair: 0xe8f0f8, accent: 0x9fdcff, metal: 0xc4d4e0, glow: 0x7fd8ff, trinkets: ['topknot'], rim: 0x3a5c78 },
  long: { model: 'ready_m', cloth: 0x1c5a5c, trim: 0xc89a3c, hair: 0x123a40, accent: 0xe8b84a, metal: 0xe0b450, weapon: 'lance', glow: 0x50f0d0, trinkets: ['antler'], scale: 1.03, rim: 0x1c4a48 },
  xich: { model: 'ready_m', cloth: 0x241a20, trim: 0xb02418, hair: 0xb82c18, accent: 0xff5a30, metal: 0x8a6048, weapon: 'demonSword', glow: 0xff5a24, trinkets: ['swords'], rim: 0x4a1c14 },
  ho: { model: 'ready_f', cloth: 0xfbeaf0, trim: 0xe0708c, hair: 0xf6ece4, accent: 0xf08858, metal: 0xe8c078, weapon: 'staff', glow: 0xffa0c0, trinkets: ['fox', 'bloom'], rim: 0x5c3440 },
  tuyet: { model: 'ready_f', cloth: 0xcfe8f8, trim: 0x3f8cc4, hair: 0xe6f0f6, accent: 0xa8e4ff, metal: 0xc8dce8, weapon: 'staff', glow: 0x88e0ff, trinkets: ['bloom', 'wings'], rim: 0x3c6c88 },
  lien: { model: 'ready_f', cloth: 0xc4202c, trim: 0xe0a040, hair: 0x160c10, accent: 0xff4038, metal: 0xe8b850, weapon: 'daggers', glow: 0xff6040, trinkets: ['phoenix'], rim: 0x5a1c18 },
  vi: { model: 'ready_f', cloth: 0xa88ae0, trim: 0x3c2478, hair: 0x4a2c7c, accent: 0xd0a8ff, metal: 0xc8b8e8, weapon: 'staff', glow: 0xc090ff, trinkets: ['moon'], rim: 0x3c2c6c },
  hanh: { model: 'ready_bandit', accent: 0x9a2c1c, metal: 0x8a7a5c, weapon: 'saber', glow: 0xffd890, rim: 0x2c2a22 },
  tung: { model: 'ready_assassin', accent: 0x6a78c8, metal: 0x707c9c, weapon: 'daggers', glow: 0x6a9cff, rim: 0x1c2848 },
  chien: { model: 'ready_palm', accent: 0xb02a20, metal: 0xc89a48, weapon: 'lance', glow: 0xffc060, trinkets: ['flags'], scale: 1.02, rim: 0x5a3a16 },
  ca: { model: 'ready_archer', accent: 0x6a88d0, metal: 0xc8b07a, weapon: 'yumi', glow: 0x90b8ff, rim: 0x232c3c },
  van: { model: 'ready_m', cloth: 0xb8b49c, trim: 0x4a5a48, hair: 0xf0ece4, accent: 0xc89850, metal: 0x9a8a5c, glow: 0xb8ffd0, trinkets: ['beard', 'topknot'], rim: 0x34382c },
  dong: { model: 'ready_coat', weapon: 'lance', accent: 0x4aa0f0, metal: 0xc8d4e4, glow: 0x70c0ff, rim: 0x2c4058 },
  thiet: { model: 'ready_samurai', accent: 0x4a6ad0, metal: 0xa08a58, weapon: 'greatsword', glow: 0x90a8ff, rim: 0x243050 },
  quyen: { model: 'ready_boxer', accent: 0x3c8ce0, metal: 0xc8b07a, weapon: 'gauntlets', glow: 0x60b8ff, rim: 0x24384c },
  thu: { model: 'ready_wizard', accent: 0xe0b850, metal: 0xc89a48, weapon: 'held', glow: 0x60e0a8, rim: 0x1c4438 },
  mu: { model: 'ready_hanbok', accent: 0xe8ecf4, metal: 0x9aa4b4, glow: 0xd0e0ff, trinkets: ['blindfold'], rim: 0x2c3448 },
  vuky: { model: 'ready_hanfu', accent: 0xe88898, metal: 0xe0c088, glow: 0xffb8c8, rim: 0x583c44 },
  xa: { model: 'ready_musha', accent: 0xd03830, metal: 0xc89a48, weapon: 'bow', glow: 0xff8a50, rim: 0x4c2420 },
  ly: { model: 'ready_fox', accent: 0xf07828, metal: 0xe8b850, weapon: 'fan', glow: 0xffa050, rim: 0x5c3418 },
  giao: { model: 'ready_dragon', accent: 0x3cb060, metal: 0xe0b450, weapon: 'gauntlets', glow: 0x60ff90, rim: 0x1c4c2c },
  duoc: { model: 'ready_healer', accent: 0x90c8f0, metal: 0xe8d090, weapon: 'held', glow: 0xa8e8ff, rim: 0x3c5468 },
  quat: { model: 'ready_kimono', accent: 0xf08cb0, metal: 0xe8c060, weapon: 'held', glow: 0xffa8d0, rim: 0x5c3448 },
  moc: { model: 'ready_elf', accent: 0x80d860, metal: 0xb89a50, weapon: 'held', trinkets: ['mask'], glow: 0xa0ff70, rim: 0x1c4428 },
  hon: { model: 'ready_reaper', accent: 0x9860e0, metal: 0x787088, weapon: 'held', glow: 0xb080ff, rim: 0x342050 },
  thao: { model: 'ready_mongol', accent: 0x4878d0, metal: 0xa89868, weapon: 'bow', glow: 0x90b8ff, rim: 0x2c3448 },
  yen: { model: 'ready_demon', accent: 0xf03040, metal: 0xc8a060, weapon: 'knives', glow: 0xff5060, rim: 0x501820 },
  lang: { model: 'ready_ronin', accent: 0x6a9a70, metal: 0x9a8a68, glow: 0xb8ffd0, rim: 0x2c3428 },
};
/** worn là màu y phục người chơi tự chọn, null thì mặc màu riêng của nhân vật. */
function dress(h: HeroLook, attire: number, worn: [number, number, number] | null): RigStyle {
  const f = h.model === 'ready_f', own: [number, number, number] | null = h.cloth !== undefined && h.trim !== undefined ? [h.cloth, h.trim, h.accent] : null, d = worn ?? own;
  const dye = d ? { cloth: d[0], trim: d[1], tone: f ? 0.5 : 0.24, edge: (f ? [0.13, 0.23] : [0.2, 0.42]) as [number, number], ...(h.hair !== undefined ? { hair: h.hair } : {}) } : undefined;
  return { ...base, own: true, model: h.model, scale: h.scale ?? 1, skirtLength: 0, weapon: h.weapon ?? 'jian', reach: h.weapon === 'lance' ? ARMS.thuong.reach : ARMS.kiem.reach, glow: h.glow ?? base.glow, glowPower: 1.1, dye, tint: h.tint, attire, trinkets: h.trinkets, palette: { trim: d ? d[2] : h.accent, metal: h.metal ?? 0xc8b07a, ...(h.hair !== undefined ? { hair: h.hair } : {}) }, cape: h.cape ?? null, rim: h.rim ?? 0x24353f };
}
/** Người giao việc và trưởng lão trong thành, khóa là mã trong npcs.ts và ELDERS. */
const FOLK_LOOKS: Record<string, HeroLook> = {
  tieu: { model: 'ready_bandit', tint: 0xf0dcc0, hair: 0xd8d4cc, accent: 0x6a5a3a, metal: 0x8a7a5c, trinkets: ['wood', 'beard'], scale: 0.96 },
  tang: { model: 'ready_m', cloth: 0xc08a3a, trim: 0x6a2a18, hair: 0x2a2420, accent: 0x8a3a20, metal: 0x9a7a40, trinkets: ['hat'], attire: 1 },
  khach: { model: 'ready_m', cloth: 0x34466a, trim: 0x9a9484, hair: 0x7c828e, accent: 0xb8c4d8, metal: 0xb0b8c4, trinkets: ['topknot'], attire: 4 },
  tung: { model: 'ready_elder', accent: 0x7fe0b0, metal: 0xd0a850, weapon: 'held', scale: 1.04 },
  lam: { model: 'ready_f', cloth: 0xc4e0b8, trim: 0x3f7a54, hair: 0x2a2018, accent: 0xf09ab0, metal: 0xc8b07a, trinkets: ['herbs', 'bloom'] },
  mac: { model: 'ready_m', cloth: 0x4a4460, trim: 0x201c2c, hair: 0x18161c, accent: 0xc8a8f0, metal: 0xa89868, trinkets: ['books', 'topknot'] },
  to: { model: 'ready_f', cloth: 0xf0ecf8, trim: 0x8a78b4, hair: 0x241c2c, accent: 0xd8c8ff, metal: 0xd0b878, trinkets: ['zither', 'bloom'] },
  manh: { model: 'ready_ghost', accent: 0x9ff0d8, metal: 0x8a8470, trinkets: ['lamp'] },
  han: { model: 'ready_palm', tint: 0xb8cce4, accent: 0x4a78b0, metal: 0xa8b8c8, cape: 0xd8e4f0 },
  cat: { model: 'ready_archer', tint: 0xf4d4a4, accent: 0xd8782c, metal: 0xc89a48, trinkets: ['hat'] },
  nguyet: { model: 'ready_f', cloth: 0x3a2438, trim: 0x8c2c50, hair: 0x140e14, accent: 0xffb0d0, metal: 0xb090a0, trinkets: ['moon'] },
  tan: { model: 'ready_m', cloth: 0xe4dcc8, trim: 0x9a8450, hair: 0xfaf4e8, accent: 0xffe0a0, metal: 0xc8a860, trinkets: ['halo', 'beard'] },
};
export const folkStyle = (id: string): RigStyle | null => { const h = FOLK_LOOKS[id]; return h ? dress(h, h.attire ?? 0, null) : null; };
/** Dựng ngoại hình người chơi từ avatar đã chọn. */
export function avatarStyle(a: Avatar): RigStyle {
  if (READY_MADE) {
    return dress(HERO_LOOKS[HEROES[a.hero].id], a.regalia, HEROES[a.hero].dyes ? DYES[a.outfit] : null);
  }
  const o = OUTFITS[a.outfit], hair = PALETTES.hair[a.hairColor];
  return {
    ...base, model: a.sex === 'f' ? 'hero_f' : 'hero_m', parts: [`hair:${a.hair}`, ...(a.hat ? ['gear:hat'] : []), ...(a.glasses ? ['gear:glasses'] : [])],
    palette: { robe: o.robe, robe2: o.robe2, trim: o.trim, inner: o.inner, hair, eye: PALETTES.eye[a.eyeColor], leather: 0x3a2a1e, metal: 0xc8b07a, horn: 0x3a1418 },
    look: { skin: PALETTES.skin[a.skin], hair, lip: PALETTES.lip[a.lip], brow: a.brow, mark: a.mark, beard: a.beard, lash: a.sex === 'f' ? 1 : 0.35 },
    morph: { ...a.face }, cape: a.cape ? o.cape : null, capeLength: 1.12, ribbon: a.hair === 'wild' || a.hair === 'swept' ? null : o.ribbon, rim: 0x24453f, regalia: a.regalia, skirtLength: a.regalia ? 0.95 : 0.88,
  };
}
const FOE: RigStyle = { ...base, skirtLength: 0, glow: 0x000000, glowPower: 0 };
const LORD: RigStyle = { ...FOE, model: 'ready_m', attire: 5, weapon: 'demonSword', glow: 0xff1a12 };
/** Kẻ địch dùng mẫu làm sẵn cùng kiểu với người chơi. Ma Tôn và phân thân là mẫu nam nhuộm lại, thêm sừng và vai giáp. */
export const ENEMY_STYLES: Record<EnemyKind, RigStyle> = {
  bandit: { ...FOE, model: 'ready_bandit', palette: { trim: 0x9a2c1c, metal: 0x7a7268 }, weapon: 'saber', rim: 0x2c2a22 },
  archer: { ...FOE, model: 'ready_archer', palette: { trim: 0xb09a5a }, weapon: 'yumi', rim: 0x232c3c },
  assassin: { ...FOE, model: 'ready_assassin', palette: { trim: 0x5b6aa8, metal: 0x707c9c }, weapon: 'daggers', glow: 0x4db8ff, glowPower: 0.9, rim: 0x1c2848 },
  ironPalm: { ...FOE, model: 'ready_palm', scale: 1.34, palette: { trim: 0xd0a040, metal: 0x8f7a4c }, weapon: 'gauntlets', glow: 0xffa030, glowPower: 1.6, rim: 0x5a3a16 },
  bloodSwordLord: { ...LORD, scale: 1.12, dye: { cloth: 0x3a0c14, trim: 0xb0221c, hair: 0xe4ddd6, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xff3a24, metal: 0x8a6a4a }, glowPower: 1.5, cape: 0x6a0a10, capeLength: 1.3, capeWidth: 1.15, rim: 0x6a1410 },
  swordsman: { ...FOE, model: 'ready_m', attire: 1, dye: { cloth: 0x2b2438, trim: 0x8c2434, hair: 0x1a1418, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xc8323c, metal: 0x6c6470 }, weapon: 'jian', glow: 0xff4a30, glowPower: 0.8, rim: 0x3a1c28 },
  monk: { ...FOE, model: 'ready_palm', scale: 1.02, palette: { trim: 0xe0b050, metal: 0xa88a50 }, weapon: 'gauntlets', glow: 0xffd070, glowPower: 1, rim: 0x4a3818 },
  iceQueen: { ...FOE, model: 'ready_f', trinkets: ['ice', 'topknot'], scale: 1.12, dye: { cloth: 0xd8f0fc, trim: 0x3c8cc0, hair: 0xe8f4fc, tone: 0.5, edge: [0.13, 0.23] }, palette: { trim: 0x9fe4ff, metal: 0xb0d4e8 }, weapon: 'jian', glow: 0x6fd4ff, glowPower: 1.7, rim: 0x3c7c9c },
  shadowKing: { ...FOE, model: 'ready_assassin', scale: 1.2, trinkets: ['swords'], palette: { trim: 0x7a4cd0, metal: 0x503c80 }, weapon: 'daggers', glow: 0x8a5cff, glowPower: 1.7, rim: 0x3c2484 },
  arrowSage: { ...FOE, model: 'ready_archer', scale: 1.18, trinkets: ['wings'], plume: 0xf4e4b8, palette: { trim: 0xffc860 }, weapon: 'yumi', glow: 0xffc040, glowPower: 1.2, rim: 0x6a5020 },
  earthSage: { ...FOE, model: 'ready_palm', scale: 1.44, trinkets: ['halo'], palette: { trim: 0xc87830, metal: 0x6a4c2c }, weapon: 'gauntlets', glow: 0xff8a2c, glowPower: 2, rim: 0x7a4a1c },
  bloodClone: { ...LORD, scale: 1.08, dye: { cloth: 0x2a0308, trim: 0x7a1010, hair: 0x5a1512, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xff2010, metal: 0x4a1414 }, glowPower: 1, rim: 0xb01810 },
  // Phản diện của mười màn sau Hoa Sơn
  spearman: { ...FOE, model: 'ready_m', attire: 2, dye: { cloth: 0x4a5464, trim: 0x8a2a24, hair: 0x141216, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xc23a30, metal: 0x8c94a0 }, weapon: 'spear', glow: 0xc8d8ff, glowPower: 0.5, rim: 0x2a3448 },
  brute: { ...FOE, model: 'ready_bandit', scale: 1.18, palette: { trim: 0xc0501c, metal: 0x6c5c50 }, weapon: 'greatsword', glow: 0xff7a30, glowPower: 0.5, rim: 0x4a2c18 },
  witch: { ...FOE, model: 'ready_demon', tint: 0xf0b8d8, palette: { trim: 0xff6a9c, metal: 0x9a6a80 }, weapon: 'gauntlets', glow: 0xff4a90, glowPower: 1.6, rim: 0x6a1c44 },
  wraith: { ...FOE, model: 'ready_reaper', tint: 0x9ff0d8, scale: 1.1, trinkets: ['lamp'], palette: { trim: 0x4cc8a8, metal: 0x486a68 }, weapon: 'held', glow: 0x50ffd0, glowPower: 1.2, rim: 0x1c5a50 },
  puppet: { ...FOE, model: 'ready_palm', tint: 0x74a884, scale: 1.08, palette: { trim: 0x7a9a4a, metal: 0x58604c }, weapon: 'gauntlets', glow: 0xa0ff50, glowPower: 1.3, rim: 0x3c5a20 },
  windKing: { ...FOE, model: 'ready_mongol', tint: 0xe8b090, scale: 1.32, trinkets: ['flags'], plume: 0x1c1614, palette: { trim: 0x2c2420, metal: 0x5c5250 }, weapon: 'greatsword', glow: 0xffb050, glowPower: 1, cape: 0x1c1614, capeLength: 1.2, capeWidth: 1.2, rim: 0x6a4a20 },
  ferryman: { ...FOE, model: 'ready_assassin', scale: 1.24, trinkets: ['hat', 'lamp'], palette: { trim: 0x2f8f88, metal: 0x405c60 }, weapon: 'scythe', glow: 0x40e8e0, glowPower: 1.9, cape: 0x10282c, capeLength: 1.3, capeWidth: 1.1, rim: 0x1c6a70 },
  snowGeneral: { ...FOE, model: 'ready_samurai', tint: 0xd4e8ff, scale: 1.18, trinkets: ['flags'], plume: 0xe4eef8, palette: { trim: 0x9fd0ff, metal: 0xc0d0e0 }, weapon: 'spear', glow: 0x80d0ff, glowPower: 1.6, cape: 0xe4eef8, capeLength: 1.3, capeWidth: 1.15, rim: 0x3c6c9c },
  boneLord: { ...FOE, model: 'ready_palm', tint: 0x6a7058, scale: 1.46, trinkets: ['skulls'], palette: { trim: 0xd8d0b0, metal: 0xb0a888 }, weapon: 'gauntlets', glow: 0xb0ff70, glowPower: 2.2, cape: 0x2a2c1c, capeLength: 1, capeWidth: 1.3, rim: 0x5a7a30 },
  sandQueen: { ...FOE, model: 'ready_f', attire: 1, scale: 1.14, trinkets: ['sun'], dye: { cloth: 0xd89a34, trim: 0x7a2418, hair: 0x2a1408, tone: 0.5, edge: [0.13, 0.23] }, palette: { trim: 0xffd070, metal: 0xe0b050 }, weapon: 'daggers', glow: 0xffc850, glowPower: 1.6, rim: 0x7a5014 },
  flameLord: { ...FOE, model: 'ready_m', attire: 5, scale: 1.18, trinkets: ['flame'], dye: { cloth: 0xc8380c, trim: 0x2a0a06, hair: 0xff8a30, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xffa040, metal: 0x7a3c1c }, weapon: 'greatsword', glow: 0xff6a18, glowPower: 2.2, rim: 0x8a2c08 },
  thunderSage: { ...FOE, model: 'ready_m', attire: 2, trinkets: ['drums', 'topknot'], scale: 1.18, dye: { cloth: 0x4a3490, trim: 0xd8c860, hair: 0xd8d0f4, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xffe870, metal: 0xb0a0e0 }, weapon: 'spear', glow: 0xa080ff, glowPower: 2.2, rim: 0x4a30b0 },
  demonPriest: { ...FOE, model: 'ready_sorceress', tint: 0xff9cb0, scale: 1.2, trinkets: ['wings'], plume: 0x1c1018, palette: { trim: 0xff3a60, metal: 0x5a2c38 }, weapon: 'held', reach: 0.3, glow: 0xff2c60, glowPower: 2.4, rim: 0x7a1030 },
  netherKing: { ...FOE, model: 'ready_lich', tint: 0xd0ffe8, scale: 1.36, palette: { trim: 0x60ffc0, metal: 0x3c6a5c }, weapon: 'held', glow: 0x40ffb0, glowPower: 2.2, rim: 0x1c8a68 },
  fallenGod: { ...FOE, model: 'ready_m', attire: 2, trinkets: ['halo', 'wings'], plume: 0xf4ecd8, scale: 1.24, dye: { cloth: 0xf0e8d4, trim: 0x6a4a10, hair: 0xfff4dc, tone: 0.24, edge: [0.2, 0.42] }, palette: { trim: 0xffd860, metal: 0xe8c060 }, weapon: 'demonSword', glow: 0xffd860, glowPower: 2.4, cape: 0xe8dcc0, capeLength: 1.45, capeWidth: 1.25, rim: 0x9a7420 },
};
