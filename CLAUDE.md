# Thần Kiếm Lục (Legend of the Divine Blade)

Game nhập vai hành động kiếm hiệp 3D chạy trên trình duyệt. Vite, Three.js 0.188, TypeScript strict. Cảnh vật, hiệu ứng và âm thanh sinh bằng code. Nhân vật là GLB dựng bằng script Blender trong `tools/blender` (thân nền: Human Base Meshes của Blender Studio, giấy phép CC0), nằm ở `src/assets/models`. Font chữ lấy từ `@fontsource`.

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm install` | Cài phụ thuộc |
| `npm run dev` | Chạy bản phát triển |
| `npm run build` | `tsc --noEmit` rồi `vite build` ra `dist/` |
| `npm run preview` | Chạy thử bản `dist/` |
| `npm test` | Vitest: công thức, biến chiêu, dung mạo, bản lưu, va chạm (fuzz 3 khu vực), kinh tế |
| `npm run harness` | Kiểm tra trong trình duyệt thật: nhân vật, biến chiêu, hủy chiêu, dung mạo, bot chơi trọn game, nhịp khung hình. Chạy riêng: `npm run harness combat fps`. Ảnh ra `artifacts/harness` |
| `node tools/harness/live.mjs <url>` | Kiểm tra bản đã deploy: đủ GLB, tạo dung mạo, Tiếp Tục |
| `npx firebase-tools deploy --only hosting` | Deploy `dist/`, chạy `npm run build` trước |
| `npm run models` | Dựng lại nhân vật bằng Blender và nén. Cần tệp thân nền, xem đầu `tools/blender/build.sh` |

Bản dev gắn `window.__game` để kiểm thử tự động đọc trạng thái. Bản build không có.

## Kiến trúc

```
src/
  main.ts               Điểm vào, báo lỗi nếu không có WebGL 2
  core/
    balance.ts          MỌI thông số cân bằng
    types.ts            Kiểu dùng chung (AttackDef, EnemyDef, ...)
    math.ts EventBus.ts
  engine/
    GameEngine.ts       Fixed timestep 60 Hz, renderer, composer, hit-stop, slow motion
    InputManager.ts     Phím, chuột, pointer lock, buffer thao tác, tự lưu
    CameraRig.ts        Camera góc ba, lock-on, rung, tránh vật cản
    AudioSynth.ts       Web Audio: nhạc ngũ cung theo trạng thái, gió, hiệu ứng
    SaveStore.ts        Bản lưu có phiên bản và kiểm tra dữ liệu
    ScenePass.ts        Vẽ cảnh có khử răng cưa, tách khỏi hậu kỳ
    materials.ts        PBR procedural, uniform chung U, sương, vật liệu hiệu ứng
  combat/
    formulas.ts         Hàm thuần: ngũ hành, sát thương, phân loại cú đánh, hitbox quét
    CombatSystem.ts     Hitbox/hurtbox, gạt, đỡ, thanh thế, phá thế
    SkillSystem.ts      Bốn tuyệt kỹ, chuỗi liên hoàn
    MoveSystem.ts       Bảy biến chiêu theo hướng hoặc nối đòn
    Projectiles.ts      Ám khí và kiếm khí
  entities/
    CharacterModels.ts  Nạp GLB, xương, mốc khuôn mặt
    Avatar.ts           Kiểu dữ liệu dung mạo, bảng màu, đọc an toàn    facePaint.ts  Vẽ mặt lên texture
    CharacterRig.ts     Lưới có xương, vạt áo   clips.ts      Tư thế theo khung khóa
    Cloth.ts            Áo choàng Verlet        rigStyles.ts  Ngoại hình từng loại
    Actor.ts            Lớp nền: di chuyển, đòn đánh, thanh thế
    Player.ts EnemyFactory.ts SpiritStones.ts
  fx/                   Vệt kiếm, hạt, tàn ảnh, sóng xung kích, kiếm rơi
  world/
    WorldBuilder.ts     Nạp khu vực, trời, ánh sáng, huyết nguyệt
    Collision.ts        Vật cản tròn/hộp, biên, độ cao mặt đất, raycast
    areas/              BambooForest, AncientTemple, HuaShan, TitlePeak
  game/
    Game.ts             Máy trạng thái, lock-on, tiến trình, nối sự kiện
    Encounters.ts       Kích hoạt trận, kết giới Boss, ghi nhận đã dọn
    context.ts          GameContext (hệ thống dùng chung) và GameEvents
  ui/                   UIManager (DOM), AvatarPanel (màn Dung Mạo), style.css, icons.ts
  assets/models/        GLB nhân vật, sinh bằng `npm run models`, không sửa tay
tools/
  blender/              Script dựng nhân vật và nén GLB
  harness/              Kiểm tra tự động bằng Playwright, phòng chụp nhân vật studio.html
```

Quy tắc phụ thuộc: các hệ thống nói chuyện qua `GameContext` và `events`, không import `Game`. `UIManager` chỉ hiển thị, không chứa luật chơi.

### Vòng lặp

- **fixed (1/60 giây)**: lưu vị trí cũ, người chơi, địch, tách chồng lấn, dựng tư thế, combat, đạn, kỹ năng, Linh Thạch, trận đánh, cuối cùng già hóa buffer input.
- **frame**: camera, nội suy vị trí, hiệu ứng, thế giới, UI, nhạc.
- Hit-stop chỉ dừng phần mô phỏng; camera và UI vẫn chạy.
- Tư thế phải được dựng **trước** `combat.update()` vì hitbox lấy từ vị trí thật của lưỡi kiếm.

### Máy trạng thái (`Game.state`)

`loading → title → avatar → playing ⇄ paused / cultivate`, `playing → dead → playing`, `playing → ending → victory`.

### Render

- ScenePass → UnrealBloom → Grade → OutputPass (ACES Filmic).
- Three.js bản này đã bỏ `PCFSoftShadowMap`; `PCFShadowMap` hiện đã là bản lọc mềm.
- Số đèn **cố định** (5 PointLight: 4 đèn lồng gần nhất và 1 cho hiệu ứng). Đổi số đèn lúc chơi sẽ buộc compile lại shader và gây khựng.
- Chỉ `ScenePass` khử răng cưa. Bật MSAA cho cả chuỗi hậu kỳ sẽ tốn thêm vài ms mỗi khung mà không đẹp hơn.
- `GameEngine.adapt()` tự hạ khử răng cưa rồi độ phân giải (`LOAD_STEPS`) khi dưới 54 fps, và thử nâng lại sau.
- `U.uNear` làm mờ vật sát camera (mặc định 2.6). Màn Dung Mạo đặt 0.05 rồi trả lại.
- Hiệu ứng mới phải có pool dựng sẵn trước `warmUp()`, nếu không lần dùng đầu sẽ giật.
- Sương nằm trong shader qua uniform `U`, không dùng `scene.fog`.
- MSAA có thể nội suy `vUv` ra ngoài 0..1: luôn bọc `max(…, 0.)` trước `pow`.

### Quy ước trục

Nhân vật nhìn về +Z, tay phải ở −X, `yaw = atan2(dx, dz)`.

## Cơ chế chiến đấu

Mỗi đòn là một `AttackDef`: **windup → active → recovery** tính bằng giây. Hitbox chỉ sống trong active và được **quét** giữa hai tick nên không lọt mục tiêu khi vung nhanh.

| Loại đòn | Đỡ | Gạt | Né |
|---|---|---|---|
| `normal` | Được, mất 12% sát thương | Được | Được |
| `heavy` (Thiết Chưởng) | Lọt 45%, tổn thế gấp đôi | Được | Được |
| `danger` (**NGUY**) | Không | Không | Được |

- **Gạt hoàn hảo**: đòn chạm trong **0.22 giây** sau khi nhấn đỡ. Nhấn dồn dập (cách nhau dưới 0.45 giây mà không gạt trúng) thì khung giảm một nửa mỗi lần.
- **Thanh Thế**: đầy thì gãy thế 2.8 giây, nhận thêm 60% sát thương, có thể bị **Phá Thế**. Boss mất 8% máu tối đa mỗi lần bị Phá Thế.
- **Ngũ Hành**: Kim > Mộc > Thổ > Thủy > Hỏa > Kim. Khắc x1.5, bị khắc x0.75.
- **Sát thương** = công × hệ số đòn × ngũ hành × (1.6 nếu gãy thế).

### Tuyệt kỹ

| Phím | Tên | Nội lực | Hồi chiêu | Điều kiện |
|---|---|---|---|---|
| Chuột trái | Liên Hoàn Tam Kiếm | 0 | 0 | Có sẵn |
| Q | Kiếm Khí Tung Hoành | 16 | 2.2s | 24 Linh Thạch |
| E | Lăng Ba Vi Bộ | 12 | 1.6s | 40 Linh Thạch |
| R | Vạn Kiếm Quy Tông | 50 | 14s | 70 Linh Thạch, Trúc Cơ |

### Biến chiêu

Số liệu ở `MOVES`, `MOVE`, `MOVE_ATTACKS`; luật chọn là hàm thuần `pickMove`. Biến chiêu đang hồi hoặc thiếu nội lực thì ra chiêu gốc.

| Phím | Tên | Nội lực | Hồi chiêu |
|---|---|---|---|
| W + Q | Phá Sơn Kiếm | 14 | 3s |
| S + Q | Hồi Long Trảm | 18 | 3.5s |
| A / D + Q | Toàn Phong Trảm | 14 | 3s |
| S + E | Kim Thiền Thoát Xác | 14 | 4s |
| Chuột trái x2, Q | Khai Thiên Trảm | 22 | 5s |
| Nhảy, chuột trái | Lạc Nhạn Kích | 0 | 1s |
| Né, chuột trái | Hồi Mã Thương | 0 | 0.8s |

### Hủy chiêu

Nhảy, né, đỡ và tuyệt kỹ cắt được đòn đang ra ở pha windup, recovery, và cả active nếu đã trúng (`canCancelAttack`). Chém hụt thì thao tác nằm trong buffer 0.28 giây. Ba phím phòng thủ cũng phá luôn hit-stop (`breakFreeze`). Giữ phím chạy sẽ bỏ phần thu chiêu còn lại (`CANCEL.moveAfter`).

### Kẻ địch

| Loại | Hệ | Máu | Thế | Công | Linh Thạch |
|---|---|---|---|---|---|
| Sơn Tặc | Thổ | 125 | 66 | 18 | 12 |
| Cung Thủ Ám Khí | Mộc | 80 | 42 | 15 | 14 |
| Sát Thủ Ảnh Vệ | Thủy | 105 | 52 | 21 | 20 |
| Thiết Chưởng Hộ Pháp | Kim | 1500 | 230 | 31 | 130 |
| Huyết Ma Kiếm Tôn | Hỏa | 4000 | 300 | 33 | 300 |

Huyết Ma Kiếm Tôn không thể tụt dưới 50% máu trước khi chuyển Phase 2 (huyết nguyệt, 2 phân thân, bộ đòn `LORD_PHASE2`).

### Tu luyện

| Cảnh giới | Linh Thạch | Tổng tầng cần | Hệ số |
|---|---|---|---|
| Luyện Khí | 0 | 0 | 1.0 |
| Trúc Cơ | 40 | 2 | 1.18 |
| Kim Đan | 90 | 6 | 1.4 |
| Kiếm Thánh | 180 | 11 | 1.7 |

Giá mỗi tầng = `base + growth × tầng hiện tại` (`UPGRADES`). Đường chính cho khoảng 408 Linh Thạch trước Boss cuối. Đả tọa ở bồ đoàn làm quái thường xuất hiện lại để luyện thêm. Chết không mất Linh Thạch. Test kinh tế sẽ báo lỗi nếu đường chính không đủ mở cả bốn tuyệt kỹ.

## Va chạm

- Mọi dịch chuyển ngang phải qua `Actor.moveBy()`: chia nhỏ quãng đường, đẩy khỏi vật cản, giữ trong biên, bám mặt đất. **Không** gán thẳng `pos.x` hoặc `pos.z`.
- Vật cản tĩnh thêm bằng `addCircle` / `addBox`; kết giới Boss nằm trong `collision.dynamic`.

## Bản lưu

`localStorage`: `than-kiem-luc.save`. Tự lưu mỗi 10 giây, khi dọn xong trận, mua nâng cấp, đổi khu vực, tạm dừng, ẩn tab. "Tiếp Tục" đưa về đầu khu vực đã lưu. Trường `avatar` không bắt buộc: bản lưu cũ thiếu trường này dùng dung mạo mặc định. Đổi cấu trúc `Progress` theo kiểu không tương thích thì tăng `version` và cập nhật `parseProgress`.

## Mở rộng

**Kẻ địch mới**: thêm vào `EnemyKind` (`types.ts`), khai báo ở `ENEMIES` (`balance.ts`), ngoại hình ở `rigStyles.ts`, rồi đặt vào `spawns` của khu vực. Hành vi riêng thì kế thừa `Enemy` và nối vào `createEnemy`. Windup tối thiểu 0.4 giây, đòn `danger` tối thiểu 0.7 giây (test kiểm tra).

**Đòn mới**: thêm tư thế vào `clips.ts` (u: 0→1 windup, 1→2 active, 2→3 recovery) rồi tham chiếu qua `clip`.

**Tuyệt kỹ mới**: thêm `SkillId`, khai báo `SKILLS`, xử lý trong `SkillSystem`, biểu tượng ở `icons.ts`, phím ở `InputManager`.

**Biến chiêu mới**: thêm `MoveId`, khai báo `MOVES`, luật trong `pickMove`, xử lý trong `MoveSystem.start`, thêm vào danh sách trong `tools/harness/combat.mjs`.

**Khu vực mới**: viết `buildX(): Area` trong `world/areas/`, thêm `AreaId`, đăng ký ở `WorldBuilder`, đặt tên ở `AREA_NAMES`, nối `portalTo` từ khu trước, thêm vào danh sách trong `tests/world.test.ts` để được fuzz va chạm.
