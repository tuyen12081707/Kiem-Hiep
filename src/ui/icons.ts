import type { SkillId } from '../core/types';
const svg = (body: string): string => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const SKILL_ICONS: Record<SkillId | 'potion', string> = {
  combo: svg('<path d="M8 34C16 30 28 22 38 8"/><path d="M10 40C22 38 34 30 42 18" opacity=".7"/><path d="M6 27C12 24 20 18 26 8" opacity=".5"/>'),
  wave: svg('<path d="M10 40C32 38 42 26 38 6C36 22 26 32 10 40Z" fill="currentColor" fill-opacity=".35"/><path d="M6 30C18 28 26 20 26 8" opacity=".6"/>'),
  dash: svg('<circle cx="33" cy="9" r="4" fill="currentColor" fill-opacity=".5"/><path d="M31 15L24 25L30 32L27 42"/><path d="M24 25L15 30"/><path d="M29 18L38 23"/><path d="M4 16H16M6 24H13M4 38H15" opacity=".55"/>'),
  swords: svg('<path d="M24 4V34M24 34L21 28M24 34L27 28M18 9H30"/><path d="M11 12V36M8 17H14M37 12V36M34 17H40" opacity=".7"/><path d="M6 43C16 39 32 39 42 43" opacity=".6"/>'),
  potion: svg('<path d="M21 6H27M24 6V11"/><path d="M24 11C19 11 18 16 20 19C13 21 11 28 12 33C13 39 18 42 24 42C30 42 35 39 36 33C37 28 35 21 28 19C30 16 29 11 24 11Z" fill="currentColor" fill-opacity=".28"/>'),
};
export const STONE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L18 10L12 22L6 10Z" fill="#4dffb8" fill-opacity=".85"/><path d="M12 2L12 22M6 10H18" stroke="#0d3a2c" stroke-width="1"/></svg>';
/** Nét mực quét ngang làm nền cho tên chiêu thức. */
export const BRUSH = '<svg class="brush" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true"><path d="M6 70C40 34 120 26 210 24C330 20 470 14 594 38C560 44 584 52 540 56C576 62 500 70 520 78C420 92 300 88 214 98C150 104 70 108 34 96C64 90 20 84 6 70Z" fill="#0c0a08" fill-opacity=".78"/><path d="M30 60C160 40 380 34 560 46M60 84C200 78 340 76 480 68" stroke="#0c0a08" stroke-width="5" stroke-opacity=".5" fill="none"/></svg>';
