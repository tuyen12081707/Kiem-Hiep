import type * as THREE from 'three';

/**
 * Đọc độ cao của đúng mặt lưới đất đang vẽ (lưới do `terrain` dựng, đỉnh xếp theo hàng) trong một khu.
 * Ở vách dựng đứng, lưới thưa nên phình ra gần cả ô so với hàm độ cao: camera phải tránh cái người chơi nhìn thấy chứ không phải cái tính ra.
 */
export function reliefOf(area: THREE.Object3D): (x: number, z: number) => number {
  // Lưới đất là lưới liền có màu đỉnh to nhất trong khu
  let land: THREE.BufferGeometry | null = null; const size = (g: THREE.BufferGeometry | null): number => g?.attributes.position.count ?? 2000;
  area.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isMesh && !m.isInstancedMesh && m.geometry.index && m.geometry.attributes.color && size(m.geometry) > size(land)) land = m.geometry; });
  if (!land) return () => -1e3;
  const p = (land as THREE.BufferGeometry).attributes.position.array, n = p.length / 3;
  let w = 1; while (w < n && p[w * 3 + 2] === p[2]) w++;
  const h = n / w, x0 = p[0], z0 = p[2], dx = p[3] - x0, dz = p[w * 3 + 2] - z0;
  return (x, z) => {
    const u = (x - x0) / dx, v = (z - z0) / dz, i = Math.floor(u), j = Math.floor(v); if (!(i >= 0 && j >= 0 && i < w - 1 && j < h - 1)) return -1e3;
    const a = u - i, b = v - j, k = (j * w + i) * 3 + 1, d = k + w * 3;
    return a + b <= 1 ? p[k] + (p[k + 3] - p[k]) * a + (p[d] - p[k]) * b : p[d + 3] + (p[d] - p[d + 3]) * (1 - a) + (p[k + 3] - p[d + 3]) * (1 - b);
  };
}
