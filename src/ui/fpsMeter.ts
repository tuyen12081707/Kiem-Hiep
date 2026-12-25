import type { GameEngine } from '../engine/GameEngine';

/** Bảng đo nhịp khi mở trang với ?fps, để người chơi chụp màn hình gửi lại. */
export function showFps(engine: GameEngine): void {
  const el = document.createElement('div'), gl = engine.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 46), d: number[] = [];
  el.className = 'fps';
  document.body.append(el);
  let last = performance.now(), shown = last;
  const step = (now: number): void => {
    d.push(now - last);
    last = now;
    if (now - shown > 1000) {
      const s = d.splice(0).sort((a, b) => a - b), c = engine.renderer.domElement;
      el.textContent = `${Math.round((s.length * 1000) / (now - shown))} fps  p95 ${s[Math.floor(s.length * 0.95)].toFixed(0)}ms  nấc ${engine.loadStep}  ${c.width}x${c.height}\n${gpu}`;
      shown = now;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
