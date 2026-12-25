import { FaceLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmBinaryPath from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import modelAssetPath from '../assets/face/face_landmarker.task?url';
import type { P3 } from '../entities/faceFit';

export interface Found { landmarks: P3[]; faces: number; jawOpen: number; smile: number }
/** Bộ dò chạy ngay trong trình duyệt, tệp nằm trên cùng trang web: ảnh không đi đâu cả. */
export async function openDetector(): Promise<{ find: (c: HTMLCanvasElement) => Found | null; close: () => void }> {
  const d = await FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetPath, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 2, outputFaceBlendshapes: true });
  return {
    find(c) {
      const r = d.detect(c), f = r.faceLandmarks[0];
      if (!f) return null;
      const shape = (n: string): number => r.faceBlendshapes[0]?.categories.find((x) => x.categoryName === n)?.score ?? 0;
      // Trục y và z của ảnh ngược với trục của mặt chuẩn
      return { landmarks: f.map((p) => [p.x * c.width, -p.y * c.height, -p.z * c.width]), faces: r.faceLandmarks.length, jawOpen: shape('jawOpen'), smile: (shape('mouthSmileLeft') + shape('mouthSmileRight')) / 2 };
    },
    close: () => d.close(),
  };
}
