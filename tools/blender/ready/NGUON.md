# Nguồn mẫu nhân vật làm sẵn

Tất cả tải từ kho Mint, giấy phép CC0 1.0 (dùng thương mại được, không cần ghi nguồn), ngày 25/12/2026.

- `ready_m.glb`: https://mint.gg/free-3d-models/anime-wuxia-swordsman
- `ready_f.glb`: https://mint.gg/free-3d-models/anime-girl-in-hanfu

- `ready_bandit.glb`: https://mint.gg/free-3d-models/wandering-ronin-samurai
- `ready_archer.glb`: https://mint.gg/free-3d-models/anime-archer-girl
- `ready_assassin.glb`: https://mint.gg/free-3d-models/black-ninja-character
- `ready_palm.glb`: https://mint.gg/free-3d-models/ancient-chinese-warrior

Tải thêm ngày 26/12/2026, cùng kho và cùng giấy phép CC0 1.0:

- `ready_coat.glb`: https://mint.gg/free-3d-models/anime-swordsman-character
- `ready_ronin.glb`: https://mint.gg/free-3d-models/anime-ronin-swordsman
- `ready_samurai.glb`: https://mint.gg/free-3d-models/anime-samurai-character
- `ready_boxer.glb`: https://mint.gg/free-3d-models/anime-martial-artist-boy
- `ready_wizard.glb`: https://mint.gg/free-3d-models/anime-wizard-boy
- `ready_hanbok.glb`: https://mint.gg/free-3d-models/korean-man-in-hanbok
- `ready_hanfu.glb`: https://mint.gg/free-3d-models/chinese-woman-in-hanfu
- `ready_musha.glb`: https://mint.gg/free-3d-models/anime-samurai-girl
- `ready_fox.glb`: https://mint.gg/free-3d-models/anime-fox-girl-character
- `ready_dragon.glb`: https://mint.gg/free-3d-models/anime-dragon-girl
- `ready_healer.glb`: https://mint.gg/free-3d-models/anime-healer-girl
- `ready_kimono.glb`: https://mint.gg/free-3d-models/anime-girl-in-kimono
- `ready_elder.glb`: https://mint.gg/free-3d-models/old-kung-fu-master
- `ready_elf.glb`: https://mint.gg/free-3d-models/elf-mage-character
- `ready_sorceress.glb`: https://mint.gg/free-3d-models/female-sorceress
- `ready_lich.glb`: https://mint.gg/free-3d-models/lich-undead-sorcerer
- `ready_ghost.glb`: https://mint.gg/free-3d-models/anime-ghost-girl
- `ready_reaper.glb`: https://mint.gg/free-3d-models/anime-reaper-girl-with-scythe
- `ready_mongol.glb`: https://mint.gg/free-3d-models/mongol-warrior
- `ready_demon.glb`: https://mint.gg/free-3d-models/anime-demon-girl

Đây là tượng tĩnh. `tools/blender/build_ready.py` cắt thanh kiếm dính ở hông mẫu nam, gắn bộ xương của game và xuất ra `src/assets/models/ready_*.glb`. `build_foes.py` làm việc đó cho bốn mẫu kẻ địch, cắt cây thương và thanh kiếm của `ready_palm`. `build_cast.py` làm cho hai mươi mẫu tải ngày 26/12/2026, tham số giống `build_ready.py`; số đo từng mẫu nằm trong `SPEC`.
