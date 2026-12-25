import { describe, expect, it } from 'vitest';
import { PALETTES } from '../src/entities/Avatar';
import { align, fitFace, LANDMARKS, nearest, readColors, type Basis, type P3 } from '../src/entities/faceFit';
import raw from '../src/assets/face/basis.json';

const basis = raw as unknown as Basis;
/** Dựng đủ 478 mốc từ mặt trung bình cộng các nét kéo, rồi xoay, phóng, dời như một tấm ảnh thật. */
const fake = (sex: 'm' | 'f', face: Record<string, number>, yaw = 0, scale = 30): P3[] => {
  const all = Array.from({ length: 478 }, (): P3 => [0, 0, 0]), c = Math.cos(yaw), s = Math.sin(yaw);
  LANDMARKS.forEach(([id], i) => {
    const p = [...basis.mean[i]] as P3;
    p[0] += basis.base[i * 2]; p[1] += basis.base[i * 2 + 1];
    basis.keys.forEach((k, j) => { const v = face[k] ?? 0; p[0] += basis.push[sex][j][i * 2] * v; p[1] += basis.push[sex][j][i * 2 + 1] * v; });
    all[id] = [(p[0] * c + p[2] * s) * scale + 400, p[1] * scale - 500, (-p[0] * s + p[2] * c) * scale];
  });
  return all;
};
describe('nặn mặt theo ảnh', () => {
  it('mặt trung bình thì mọi thanh gần 0', () => {
    for (const sex of ['m', 'f'] as const) for (const v of Object.values(fitFace(fake(sex, {}), basis, sex).face)) expect(Math.abs(v)).toBeLessThan(0.08);
  });
  it('suy ngược được nét đã kéo, kể cả khi đầu hơi quay và ảnh to nhỏ khác nhau', () => {
    const want = { faceWidth: 0.6, eyeSpace: -0.5, eyeHeight: 0.5 };
    for (const yaw of [0, 0.25]) for (const scale of [12, 60]) {
      const f = fitFace(fake('m', want, yaw, scale), basis, 'm');
      for (const [k, v] of Object.entries(want)) expect(Math.abs((f.face[k as keyof typeof want] as number) - v)).toBeLessThan(0.3);
      expect(Math.abs(Math.abs(f.yaw) - yaw)).toBeLessThan(0.08);
    }
  });
  it('luôn nằm trong khoảng thanh trượt, kể cả mặt méo', () => {
    const f = fitFace(fake('f', { faceWidth: 9, chin: -9, lips: 9 }), basis, 'f').face;
    for (const v of Object.values(f)) { expect(Number.isFinite(v)).toBe(true); expect(Math.abs(v)).toBeLessThanOrEqual(1); }
  });
  it('khớp hai đám mốc giống hệt thì không đổi', () => {
    const { points, yaw, pitch } = align(basis.mean, basis.mean);
    points.forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(basis.mean[i][k], 3)));
    expect(Math.abs(yaw) + Math.abs(pitch)).toBeLessThan(0.001);
  });
  it('đọc màu da, màu tóc; đầu trọc thì không đoán tóc', () => {
    PALETTES.skin.forEach((c, i) => expect(nearest([c >> 16, (c >> 8) & 255, c & 255], PALETTES.skin)).toBe(i));
    const w = 800, h = 1000, marks = fake('m', {}), top = -marks[10][1], draw = (hair: number[]): { data: Uint8ClampedArray; width: number; height: number } => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(y < top - 5 ? hair : [0xd6, 0xa2, 0x7a, 255], (y * w + x) * 4);
      return { data, width: w, height: h };
    };
    expect(readColors(draw([30, 26, 25, 255]), marks, PALETTES.skin, PALETTES.hair)).toEqual({ skin: 2, hair: 0 });
    expect(readColors(draw([0xd2, 0xa0, 0x78, 255]), marks, PALETTES.skin, PALETTES.hair).hair).toBeNull();
  });
});
