import * as THREE from 'three';
import { U } from '../engine/materials';

export interface MapFrame { x0: number; x1: number; z0: number; z1: number }
/**
 * Chụp cả khu từ trên cao thành ảnh bản đồ. Trục z của khu chạy từ trái sang phải, x lớn nằm phía trên.
 * Tắt sương và phần làm mờ vật che người chơi trong lúc chụp, rồi trả lại nguyên như cũ.
 */
export function shootMap(renderer: THREE.WebGLRenderer, scene: THREE.Scene, f: MapFrame, top: number, width: number, hide: readonly THREE.Object3D[]): HTMLCanvasElement {
  const w = Math.round(width), h = Math.round((width * (f.x1 - f.x0)) / (f.z1 - f.z0)), cam = new THREE.OrthographicCamera((f.z0 - f.z1) / 2, (f.z1 - f.z0) / 2, (f.x1 - f.x0) / 2, (f.x0 - f.x1) / 2, 1, 260);
  cam.up.set(1, 0, 0); cam.position.set((f.x0 + f.x1) / 2, top, (f.z0 + f.z1) / 2); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), was = { rt: renderer.getRenderTarget(), fog: U.uFogDensity.value, near: U.uNear.value, hero: U.uHero.value.w, tone: renderer.toneMapping, shown: hide.map((o) => o.visible) };
  for (const o of hide) o.visible = false;
  U.uFogDensity.value = 0; U.uNear.value = 0.01; U.uHero.value.w = 0; renderer.toneMapping = THREE.NoToneMapping;
  const px = new Uint16Array(w * h * 4);
  try { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); } finally {
    renderer.setRenderTarget(was.rt); renderer.toneMapping = was.tone; U.uFogDensity.value = was.fog; U.uNear.value = was.near; U.uHero.value.w = was.hero; hide.forEach((o, i) => { o.visible = was.shown[i]; }); rt.dispose();
  }
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h;
  if (!g) return c;
  // Khu tối hay sáng đều đưa về cùng một độ sáng để đọc được
  const v = new Float32Array(w * h * 3); let sum = 0, n = 0;
  for (let i = 0, k = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++, k++) { const q = THREE.DataUtils.fromHalfFloat(px[i + j]); v[k] = Number.isFinite(q) ? Math.max(0, q) : 0; if (j === 1 && v[k] > 0.002) { sum += Math.log(v[k]); n++; } }
  const gain = Math.min(9, Math.max(0.25, 0.24 / Math.exp(sum / Math.max(1, n)))), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 3, d = (y * w + x) * 4;
    for (let j = 0; j < 3; j++) { const q = v[s + j] * gain; img.data[d + j] = 255 * Math.pow(Math.min(1, (q * (2.51 * q + 0.03)) / (q * (2.43 * q + 0.59) + 0.14)), 1 / 2.2); }
    img.data[d + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
