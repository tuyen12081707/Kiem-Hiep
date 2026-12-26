import { HEROES } from '../core/heroes';

/** Ảnh chân dung chụp sẵn bằng tools/harness/portraits.mjs. */
const FILES = import.meta.glob<string>('../assets/heroes/*.webp', { eager: true, query: '?url', import: 'default' });
export const portrait = (hero: number): string => FILES[`../assets/heroes/${(HEROES[hero] ?? HEROES[0]).id}.webp`] ?? '';
