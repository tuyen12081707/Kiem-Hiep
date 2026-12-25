import { PALETTES, type Avatar } from '../entities/Avatar';
import { fitFace, readColors, type Basis, type P3 } from '../entities/faceFit';

export interface Portrait { /** Ảnh cắt quanh mặt, để so trong lúc chỉnh. */ thumb: HTMLCanvasElement; /** Ghi khuôn mặt, màu da, màu tóc vào nhân vật. */ apply(a: Avatar): void }
/** Lỗi có lời giải thích cho người chơi. */
export class FaceError extends Error {}

const SIZE = 1280;
function crop(src: CanvasImageSource, x: number, y: number, w: number, h: number, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = Math.min(1, size / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d', { willReadFrequently: true })?.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}
/**
 * Đọc khuôn mặt trong ảnh ngay trên máy người chơi. Ảnh không được gửi hay lưu ở đâu: chỉ các con số nặn mặt đi vào nhân vật.
 * Bộ dò nặng vài MB nên chỉ tải khi thật sự chọn ảnh, dùng xong giải phóng luôn.
 */
export async function readPortrait(file: Blob): Promise<Portrait> {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); } catch { throw new FaceError('Không mở được ảnh này. Hãy thử ảnh JPG hoặc PNG.'); } finally { URL.revokeObjectURL(url); }
  let det, basis: Basis;
  try {
    const [d, b] = await Promise.all([import('./faceDetector'), import('../assets/face/basis.json')]);
    basis = b.default as unknown as Basis;
    det = await d.openDetector();
  } catch { throw new FaceError('Không tải được bộ nhận diện. Kiểm tra mạng rồi chọn lại ảnh.'); }
  const W = img.naturalWidth, H = img.naturalHeight;
  try {
    // Ảnh nửa người, toàn thân: mặt quá nhỏ thì phóng dần vào phần trên giữa ảnh
    for (const [x, y, w, h] of [[0, 0, 1, 1], [0.12, 0, 0.76, 0.6], [0.25, 0, 0.5, 0.4], [0.25, 0.15, 0.5, 0.5]]) {
      const c = crop(img, x * W, y * H, w * W, h * H, SIZE), f = det.find(c);
      if (!f) continue;
      if (f.faces > 1) throw new FaceError('Ảnh có nhiều người. Hãy cắt ảnh chỉ còn một khuôn mặt.');
      const xs = f.landmarks.map((p) => p[0]), ys = f.landmarks.map((p) => -p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if ((y1 - y0) / (c.height / (h * H)) < 90) throw new FaceError('Khuôn mặt trong ảnh nhỏ quá. Hãy chọn ảnh chụp gần hơn.');
      const { yaw, pitch } = fitFace(f.landmarks, basis, 'm');
      if (Math.abs(yaw) > 0.4 || Math.abs(pitch) > 0.45) throw new FaceError('Mặt đang quay nghiêng. Hãy chọn ảnh nhìn thẳng.');
      if (f.jawOpen > 0.4) throw new FaceError('Miệng đang há to. Hãy chọn ảnh ngậm miệng hoặc cười nhẹ.');
      const colors = readColors((c.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height), f.landmarks, PALETTES.skin, PALETTES.hair), side = (y1 - y0) * 1.55, marks: P3[] = f.landmarks, smile = f.smile;
      return {
        thumb: crop(c, (x0 + x1 - side) / 2, (y0 + y1 - side) / 2 - side * 0.05, side, side, 240),
        apply(a) {
          for (const k of Object.keys(a.face) as (keyof Avatar['face'])[]) a.face[k] = 0;
          Object.assign(a.face, fitFace(marks, basis, a.sex, smile).face);
          a.skin = colors.skin;
          if (colors.hair !== null) a.hairColor = colors.hair;
        },
      };
    }
  } finally { det.close(); }
  throw new FaceError('Không thấy khuôn mặt nào. Hãy chọn ảnh rõ mặt, đủ sáng, không đeo khẩu trang.');
}
