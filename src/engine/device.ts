/** Máy cảm ứng: ngón tay là cách trỏ chính. Laptop có màn cảm ứng nhưng dùng chuột vẫn tính là máy tính. */
export const TOUCH = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

/** Tên nút trên màn cảm ứng thay cho tên phím. */
const NAMES: Record<string, string> = {
  'Chuột trái': 'Chém', 'chuột trái': 'Chém', 'Chuột phải': 'Đỡ', Space: 'Nhảy', Shift: 'Né', Tab: 'Khóa', F: 'Chạm', C: 'Tu luyện', G: 'Hệ', T: 'Thiền', 5: 'Rượu', 6: 'Pháp bảo', 7: 'Pháp bảo',
  Q: 'Kiếm khí', E: 'Lăng ba', R: 'Vạn kiếm', H: 'Ngự kiếm', Z: 'Tự động',
  W: 'Đẩy cần lên', S: 'Kéo cần lùi', A: 'Gạt cần ngang',
};
/** Nút Q E R trên màn cảm ứng ghi hai chữ đầu của tên chiêu thật, vì mỗi nhân vật một chiêu. */
export function nameArts(names: Record<'Q' | 'E' | 'R', string>): void { for (const k of ['Q', 'E', 'R'] as const) { const [a, b = ''] = names[k].split(' '); NAMES[k] = `${a} ${b.toLowerCase()}`.trim(); } }
export const keyName = (k: string): string => (TOUCH ? NAMES[k] ?? k : k);
/** Cách ra biến chiêu, ví dụ "Lùi + Q" thành "Lùi + Kiếm khí". */
export const inputName = (s: string): string => (TOUCH ? nameKeys(s) : s);
/** Tách theo cả cụm chữ cái, vì \b của JavaScript coi chữ có dấu là ranh giới từ và sẽ cắt nhầm "Né". */
export const nameKeys = (s: string): string => s.replace(/chuột trái|\p{L}+/giu, (k) => (k.length === 1 || /^chuột/i.test(k) ? NAMES[k] ?? k : k));

const IOS = TOUCH && typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none');
/** Toàn màn hình và xoay ngang trên Android. iPhone không cho, còn iPad thoát toàn màn hình khi kéo ngón tay xuống nên bỏ qua cả hai. */
export function goFullscreen(): void {
  const el = document.documentElement;
  if (!TOUCH || IOS || document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
}
