import { Game } from './game/Game';

const gameEl = document.getElementById('game'), uiEl = document.getElementById('ui');
if (gameEl && uiEl) {
  try {
    const game = new Game(gameEl, uiEl);
    // Chỉ có ở bản dev: cho công cụ kiểm thử đọc trạng thái.
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
    void game.boot();
  } catch (e) {
    console.error(e);
    uiEl.innerHTML = '<div style="position:fixed;inset:0;display:grid;place-items:center;padding:24px;text-align:center;font:20px Georgia,serif;color:#e9dcc0">Không khởi tạo được WebGL 2. Hãy bật tăng tốc phần cứng hoặc dùng bản Chrome, Edge, Firefox, Safari mới.</div>';
  }
}
