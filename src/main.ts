import { loadCharacterModels } from './entities/CharacterModels';
import { Game } from './game/Game';
import { loadScenery } from './world/kit';

const gameEl = document.getElementById('game'), uiEl = document.getElementById('ui');
if (gameEl && uiEl) {
  const fail = (text: string, e: unknown): void => {
    console.error(e);
    uiEl.innerHTML = `<div style="position:fixed;inset:0;display:grid;place-items:center;padding:24px;text-align:center;font:20px Georgia,serif;color:#e9dcc0">${text}</div>`;
  };
  try {
    let loaded = true;
    await Promise.all([loadScenery(), loadCharacterModels((k) => { const w = document.getElementById('wait'); if (w) w.textContent = `Đang tải nhân vật… ${Math.round(k * 100)}%`; })]).catch((e: unknown) => { loaded = false; fail('Không tải được nhân vật. Hãy kiểm tra mạng rồi tải lại trang.', e); });
    if (loaded) {
      document.getElementById('wait')?.remove();
      const game = new Game(gameEl, uiEl);
      // Chỉ có ở bản dev: cho công cụ kiểm thử đọc trạng thái.
      if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
      void game.boot();
    }
  } catch (e) {
    fail('Không khởi tạo được WebGL 2. Hãy bật tăng tốc phần cứng hoặc dùng bản Chrome, Edge, Firefox, Safari mới.', e);
  }
}
