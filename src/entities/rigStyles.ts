import type { EnemyKind } from '../core/types';
import type { RigStyle } from './CharacterRig';

const base: RigStyle = {
  scale: 1, bulk: 1, robe: 0x2f5f58, robeDark: 0x16312e, trim: 0xc9a558, skin: 0xd9a680, hair: 0x15110f, cape: null, capeLength: 1.05, ribbon: null,
  skirtLength: 0.74, headGear: 'bun', weapon: 'sword', glow: 0x3dffb0, glowPower: 0.7, rim: 0x2a4a44, eyeGlow: null, longHair: false, shoulderArmor: false,
};
export const PLAYER_STYLE: RigStyle = {
  ...base, robe: 0xcfd6cc, robeDark: 0x2c5a55, trim: 0xb8893a, cape: 0x1f6b63, capeLength: 1.12, ribbon: 0x37b89a, headGear: 'conical', longHair: true, rim: 0x24453f,
};
export const ENEMY_STYLES: Record<EnemyKind, RigStyle> = {
  bandit: { ...base, bulk: 1.18, robe: 0x6b4526, robeDark: 0x2c2018, trim: 0x9a2c1c, skin: 0xb77e57, headGear: 'bandana', weapon: 'saber', glow: 0x000000, glowPower: 0, skirtLength: 0.46, rim: 0x3a2a1a, shoulderArmor: true },
  archer: { ...base, robe: 0x4a5a2c, robeDark: 0x262c17, trim: 0xb09a5a, headGear: 'bun', weapon: 'bow', glow: 0x000000, glowPower: 0, skirtLength: 0.5, cape: 0x35421f, capeLength: 0.7, rim: 0x2b331c },
  assassin: { ...base, bulk: 0.94, robe: 0x23283a, robeDark: 0x11131d, trim: 0x5b6aa8, headGear: 'hood', weapon: 'daggers', glow: 0x4db8ff, glowPower: 0.9, skirtLength: 0.4, ribbon: 0x4a63c8, rim: 0x26345c, eyeGlow: 0x66c8ff },
  ironPalm: { ...base, scale: 1.34, bulk: 1.5, robe: 0x7a4a1c, robeDark: 0x33210f, trim: 0xd0a040, skin: 0xa86c46, hair: 0x4a4038, headGear: 'monk', weapon: 'gauntlets', glow: 0xffa030, glowPower: 1.6, skirtLength: 0.62, rim: 0x5a3a16, shoulderArmor: true },
  bloodSwordLord: { ...base, scale: 1.12, bulk: 1.12, robe: 0x3a0a10, robeDark: 0x12060a, trim: 0xb02a22, skin: 0xcdb4a6, hair: 0xd8d2cc, headGear: 'crown', weapon: 'demonSword', glow: 0xff1a12, glowPower: 1.5, cape: 0x6a0a10, capeLength: 1.3, rim: 0x5c1210, eyeGlow: 0xff2010, longHair: true, shoulderArmor: true, skirtLength: 0.8 },
  bloodClone: { ...base, scale: 1.08, bulk: 1.08, robe: 0x2a0308, robeDark: 0x160104, trim: 0x7a1010, skin: 0x5a1512, hair: 0x5a1512, headGear: 'crown', weapon: 'demonSword', glow: 0xff1a12, glowPower: 1, rim: 0xb01810, eyeGlow: 0xff2010, skirtLength: 0.78 },
};
