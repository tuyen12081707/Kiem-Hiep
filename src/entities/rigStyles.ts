import type { EnemyKind } from '../core/types';
import { OUTFITS, PALETTES, type Avatar } from './Avatar';
import type { RigStyle } from './CharacterRig';

const base: RigStyle = {
  model: 'hero_m', parts: [], scale: 1, palette: {}, look: {}, morph: {}, cape: null, capeLength: 1.05, capeWidth: 1, ribbon: null,
  skirtLength: 0.74, weapon: 'sword', glow: 0x3dffb0, glowPower: 0.7, rim: 0x2a4a44, eyeGlow: null,
};
/** Dựng ngoại hình người chơi từ avatar đã chọn. */
export function avatarStyle(a: Avatar): RigStyle {
  const o = OUTFITS[a.outfit], hair = PALETTES.hair[a.hairColor];
  return {
    ...base, model: a.sex === 'f' ? 'hero_f' : 'hero_m', parts: [`hair:${a.hair}`, ...(a.hat ? ['gear:hat'] : []), ...(a.glasses ? ['gear:glasses'] : [])],
    palette: { robe: o.robe, robe2: o.robe2, trim: o.trim, inner: o.inner, hair, eye: PALETTES.eye[a.eyeColor], leather: 0x3a2a1e, metal: 0xc8b07a, horn: 0x3a1418 },
    look: { skin: PALETTES.skin[a.skin], hair, lip: PALETTES.lip[a.lip], brow: a.brow, mark: a.mark, beard: a.beard, lash: a.sex === 'f' ? 1 : 0.35 },
    morph: { ...a.face }, cape: a.cape ? o.cape : null, capeLength: 1.12, ribbon: a.hair === 'wild' || a.hair === 'swept' ? null : o.ribbon, rim: 0x24453f, regalia: a.regalia, skirtLength: a.regalia ? 0.95 : 0.88,
  };
}
export const ENEMY_STYLES: Record<EnemyKind, RigStyle> = {
  bandit: { ...base, model: 'bandit', parts: ['hair:wild', 'gear:bandana'], palette: { robe: 0x6b4526, robe2: 0x2c2018, trim: 0x9a2c1c, inner: 0x8a7452, leather: 0x3b2416, metal: 0x7a7268, hair: 0x15110f }, look: { skin: 0xc08a62, brow: 3, beard: 1 }, weapon: 'saber', glow: 0x000000, glowPower: 0, skirtLength: 0.42, rim: 0x3a2a1a },
  archer: { ...base, model: 'archer', parts: ['hair:topknot'], palette: { robe: 0x4a5a2c, robe2: 0x262c17, trim: 0xb09a5a, inner: 0xb8ac8a, leather: 0x46301c, metal: 0x9a8a5a }, look: { skin: 0xdcab84, brow: 1 }, weapon: 'bow', glow: 0x000000, glowPower: 0, skirtLength: 0.46, cape: 0x35421f, capeLength: 0.7, capeWidth: 0.9, rim: 0x2b331c },
  assassin: { ...base, model: 'assassin', parts: ['gear:hood'], palette: { robe: 0x23283a, robe2: 0x11131d, trim: 0x5b6aa8, inner: 0x1a1d2a, leather: 0x15161f, metal: 0x707c9c, gem: 0x66c8ff }, look: { skin: 0xeec8a8, brow: 1 }, weapon: 'daggers', glow: 0x4db8ff, glowPower: 0.9, skirtLength: 0.36, ribbon: 0x4a63c8, rim: 0x26345c, eyeGlow: 0x66c8ff },
  ironPalm: { ...base, model: 'palm', parts: ['gear:monk'], scale: 1.34, palette: { robe: 0x8a531c, robe2: 0x33210f, trim: 0xd0a040, inner: 0xb8762a, leather: 0x3a1c0e, metal: 0x8f7a4c, gem: 0xffa030, hair: 0x4a4038 }, look: { skin: 0xb87a50, brow: 3, beard: 3, mark: 0 }, weapon: 'gauntlets', glow: 0xffa030, glowPower: 1.6, skirtLength: 0.6, rim: 0x5a3a16 },
  bloodSwordLord: { ...base, model: 'lord', parts: ['hair:long', 'gear:crown'], scale: 1.12, palette: { robe: 0x3a0a10, robe2: 0x12060a, trim: 0xb02a22, inner: 0x1a0608, leather: 0x14080a, metal: 0x59454a, gem: 0xff2010, hair: 0xd8d2cc, horn: 0x1d0a0c }, look: { skin: 0xe0cdc4, brow: 1, mark: 5, lip: 0x6a1c22 }, weapon: 'demonSword', glow: 0xff1a12, glowPower: 1.5, cape: 0x6a0a10, capeLength: 1.3, capeWidth: 1.15, rim: 0x5c1210, eyeGlow: 0xff2010, skirtLength: 0.8 },
  bloodClone: { ...base, model: 'lord', parts: ['hair:long', 'gear:crown'], scale: 1.08, palette: { robe: 0x2a0308, robe2: 0x160104, trim: 0x7a1010, inner: 0x1a0204, leather: 0x140204, metal: 0x4a1414, gem: 0xff2010, hair: 0x5a1512, horn: 0x200406 }, look: { skin: 0x6a1a16, brow: 1, mark: 0, lip: 0x3a0808 }, weapon: 'demonSword', glow: 0xff1a12, glowPower: 1, rim: 0xb01810, eyeGlow: 0xff2010, skirtLength: 0.78 },
};
