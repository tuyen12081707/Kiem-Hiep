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
| `npm run harness` | Kiểm tra trong trình duyệt thật: nhân vật, biến chiêu, hủy chiêu, thần thông, dung mạo, bot chơi trọn game, nhịp khung hình. Chạy riêng: `npm run harness combat arts fps`. Ảnh ra `artifacts/harness` |
| `npm run harness mobile` | Bản điện thoại: chạm nhiều ngón thật, bố cục 4 cỡ màn hình, một lượt WebKit (`npx playwright install webkit`) |
| `npm run harness face` | Nặn mặt theo ảnh, Chromium và WebKit, chặn mọi lần gọi ra ngoài |
| `node tools/harness/daotu.mjs` | Con đường tu luyện, linh căn, thiên phú, độ kiếp |
| `npm run pk` | Máy chủ giả lập cho tỷ thí (Java 21). Bản dev tự nối vào |
| `node tools/harness/pk.mjs [danh\|mang]` | Hai trình duyệt đấu nhau thật qua máy chủ giả lập, cần `npm run pk` đang chạy. Hoặc `npm run harness pk`. `PK_LIVE=1`: qua máy chủ thật |
| `node tools/harness/gpu.mjs [khu]` | So chi phí GPU của từng phần cảnh trên bản điện thoại |
| `node tools/harness/facecal.mjs <canonical_face_model.obj> <thư mục ảnh>` | Đo lại `src/assets/face/basis.json`, cần khi đổi hình khuôn mặt trong Blender. Không commit ảnh |
| `node tools/harness/live.mjs <url>` | Kiểm tra bản đã deploy: đủ GLB, tạo dung mạo, Tiếp Tục |
| `node tools/harness/livepk.mjs <url>` | Bản đã deploy: máy tính và điện thoại gặp nhau bằng link mời |
| `npx firebase-tools deploy --only database,auth -P vodai` | Đưa luật võ đài lên máy chủ tỷ thí, chạy sau khi sửa `database.rules.json` |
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
    InputManager.ts     Phím, chuột, pointer lock, cần gạt và nút ảo, buffer thao tác, tự lưu
    device.ts           Nhận biết màn cảm ứng (TOUCH), đổi tên phím sang tên nút, toàn màn hình
    CameraRig.ts        Camera góc ba, lock-on, rung, tránh vật cản
    AudioSynth.ts       Web Audio: nhạc ngũ cung theo trạng thái, gió, hiệu ứng
    SaveStore.ts        Bản lưu có phiên bản và kiểm tra dữ liệu
    ScenePass.ts        Vẽ cảnh có khử răng cưa, tách khỏi hậu kỳ
    LitePost.ts         Hậu kỳ một lượt cho điện thoại (quầng sáng, màu, mượt cạnh)
    materials.ts        PBR procedural, uniform chung U, sương, vật liệu hiệu ứng
  combat/
    formulas.ts         Hàm thuần: ngũ hành, sát thương, phân loại cú đánh, hitbox quét
    CombatSystem.ts     Hitbox/hurtbox, gạt, đỡ, thanh thế, phá thế
    SkillSystem.ts      Bốn tuyệt kỹ, chuỗi liên hoàn
    MoveSystem.ts       Biến chiêu theo hướng hoặc nối đòn
    ArtSystem.ts        Thần thông, linh kiếm của biến chiêu, lôi kiếp, năng lực cảnh giới khi đánh trúng
    Projectiles.ts      Ám khí và kiếm khí
  entities/
    CharacterModels.ts  Nạp GLB, xương, mốc khuôn mặt
    Avatar.ts           Kiểu dữ liệu dung mạo, bảng màu, đọc an toàn    facePaint.ts  Vẽ mặt lên texture
    CharacterRig.ts     Lưới có xương, vạt áo   clips.ts      Tư thế theo khung khóa
    Cloth.ts            Áo choàng Verlet        rigStyles.ts  Ngoại hình từng loại
    Actor.ts            Lớp nền: di chuyển, đòn đánh, thanh thế
    Player.ts EnemyFactory.ts SpiritStones.ts
  net/                  wire.ts (gói tin tỷ thí, hàm thuần), link.ts (Firebase)
  vendor/vfx/           Hiệu ứng của 00GameDevs (MIT)
  fx/                   Vệt kiếm, hạt, tàn ảnh, pháp tướng (VfxSystem), kiếm rơi của Boss
    SpellFx.ts          Trận đồ, sét, cột sáng, vòm, linh kiếm instanced, đại thủ ấn, lá phù
  world/
    WorldBuilder.ts     Nạp khu vực, trời, ánh sáng, huyết nguyệt
    Collision.ts        Vật cản tròn/hộp, biên, độ cao mặt đất, raycast
    areas/              BambooForest, AncientTemple, HuaShan, TitlePeak
  game/
    Game.ts             Máy trạng thái, lock-on, tiến trình, nối sự kiện
    Encounters.ts       Kích hoạt trận, kết giới Boss, ghi nhận đã dọn
    context.ts          GameContext (hệ thống dùng chung) và GameEvents
  ui/                   TouchPad (cần gạt và nút ảo), UIManager (DOM), AvatarPanel (màn Dung Mạo), style.css, icons.ts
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
- Số đèn **cố định** (máy tính 5 PointLight: 4 đèn lồng gần nhất và 1 cho hiệu ứng). Đổi số đèn lúc chơi sẽ buộc compile lại shader và gây khựng.
- Chỉ `ScenePass` khử răng cưa. Bật MSAA cho cả chuỗi hậu kỳ sẽ tốn thêm vài ms mỗi khung mà không đẹp hơn.
- `GameEngine.adapt()` tự hạ khử răng cưa rồi độ phân giải (`LOAD_STEPS`) khi dưới 54 fps, và thử nâng lại sau.
- Tóc gồm lọn đặc và thẻ tóc mỏng. Shader `hair` phân loại bằng `uv.x`: dưới −0.5 là da đầu, trên 1.5 là thẻ, còn lại là lọn. Thẻ dùng `alphaToCoverage`, không cần sắp xếp thứ tự vẽ.
- Màu đỉnh của da gần 0 là mặt trong khoang miệng (`dark_mouth`), shader `skin` tô tối.
- `U.uNear` làm mờ vật sát camera (mặc định 2.6). Màn Dung Mạo đặt 0.05 rồi trả lại.
- Hiệu ứng mới phải có pool dựng sẵn trước `warmUp()`, nếu không lần dùng đầu sẽ giật.
- Hiệu ứng pháp thuật trộn kiểu premultiplied (`GLAZE` trong `SpellFx.ts`) và giữ màu mảng lớn dưới 1. Dùng additive hoặc màu quá 1 trên mảng lớn thì bloom làm trắng xóa cả màn hình.
- HUD: phần đổi mỗi khung (vòng hồi chiêu, viền sáng) phải nằm ở lớp riêng, chỉ chạy `transform`/`opacity`. Vẽ lại ô có bóng đổ mỗi khung từng kéo game từ 60 xuống 50 fps.
- Sương nằm trong shader qua uniform `U`, không dùng `scene.fog`.
- MSAA có thể nội suy `vUv` ra ngoài 0..1: luôn bọc `max(…, 0.)` trước `pow`.

### Điện thoại

- `TOUCH` (`engine/device.ts`) quyết định một lần lúc nạp trang. `UIManager.buildTouch` dời chính các ô chiêu của HUD vào `.pad`; CSS riêng nằm sau `.touch` ở cuối `style.css`.
- Nút ảo phải gắn qua `TouchPad.bind`: nó chặn cú click ảo sau khi nhấc ngón, nếu không click đó bấm trúng bảng vừa mở.
- Cần gạt cho hướng lẻ, `pickMove` chỉ lấy trục mạnh hơn. Nhát chém do giữ nút sinh ra (`fed`) bị bỏ khi thả hoặc khi né, nhảy, đỡ.
- Đồ họa: mức mặc định Vừa, chỉ đọc mức đã lưu khi `picked`. Bóng đổ vẽ cách khung, cỏ còn 60%, trúc ít cạnh hơn, nhân vật rút gọn chỉ mục bằng `MeshoptSimplifier` lúc nạp.
- `adapt()` ở nấc thấp nhất mà vẫn chậm thì thử vẽ nét lại: nhịp không đổi nghĩa là máy bị khóa nhịp (tiết kiệm pin 30 fps), giữ nét và nhớ trần đó.
- Chữ nhắc phím dùng `K()` / `keyName` / `inputName` để đổi theo thiết bị, không viết cứng tên phím.

- Điện thoại dùng `LitePost` thay chuỗi EffectComposer, 3 PointLight thay vì 5, và nhiễu đọc từ texture (`noiseTexture`). Shader nào dùng `NOISE_GLSL` mà không trải `U` thì phải trải `NOISE_UNIFORMS`, thiếu là đen màn hình trên điện thoại còn máy tính vẫn đúng.
- `adapt()` ghi nấc tải vào `than-kiem-luc.load`, lần sau bắt đầu từ nấc đó lùi một. Mở trang với `?fps` để hiện bảng đo.
- Bắt buộc xoay ngang: `.turn` (CSS) và `UPRIGHT` (`Game.ts`) dùng chung điều kiện dọc và rộng tối đa 600px, sửa thì sửa cả hai. Cầm dọc thì tự tạm dừng, xoay lại tự chơi tiếp.

### Nặn mặt theo ảnh

`AvatarPanel` → `ui/faceImport.ts` (đọc ảnh, báo lỗi) → `ui/faceDetector.ts` (MediaPipe Face Landmarker, chỉ tải khi chọn ảnh) → `entities/faceFit.ts` (thuần toán: khớp đầu, trừ nụ cười, giải ra thanh trượt, màu da và tóc).

- Ảnh không rời máy và không được lưu, chỉ lưu các thanh trượt. Màn hình có ghi lời hứa này nên phải giữ đúng.
- `@mediapipe/tasks-vision` ghim ở **0.10.21**. Bản mới (đã xem 1.5.0) gửi số liệu sử dụng về Google; không nâng nếu chưa kiểm tra lại.
- `cheek`, `brow`, `ear`, `noseHeight` không đo được từ ảnh chính diện nên để 0.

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

### Thần thông

Số liệu ở `SKILLS` và `ART`, xử lý ở `ArtSystem` (riêng ngự kiếm ở `Player`). Giá 0 nghĩa là được tặng khi đột phá, và `parseProgress` tự bù cho bản lưu cũ.

| Phím | Tên | Nội lực | Hồi chiêu | Điều kiện |
|---|---|---|---|---|
| X | Ngũ Hành Linh Phù | 16 | 5s | 30 Linh Thạch |
| Z | Cửu Thiên Dẫn Lôi | 26 | 8s | 55 Linh Thạch, Trúc Cơ |
| B | Thanh Liên Kiếm Trận | 38 | 16s | 90 Linh Thạch, Kết Đan |
| H | Ngự Kiếm Phi Hành | 5, rồi hao dần | 0.6s | Kết Đan |
| N | Kim Thân Pháp Tướng | 45 | 40s | Nguyên Anh |
| Y | Phiên Thiên Chưởng | 55 | 22s | Hóa Thần |
| U | Hư Không Kiếm Vực | 65 | 38s | Luyện Hư |

Khi bay, `pos.y` vẫn nằm trên mặt đất, độ cao chỉ ở `rig.lift` (`liftY`). `land()` cộng độ cao vào `pos.y` rồi để rơi tự nhiên.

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
| S + R | Kiếm Liên Hộ Thân | 26 | 13s |
| A / D + R | Nhất Kiếm Khai Sơn | 32 | 10s |
| Nhảy, Q | Thiên Ngoại Phi Tiên | 18 | 5s |
| Né, Q | Ảnh Kiếm Truy Hồn | 16 | 4s |
| Chuột trái x2, Z | Lôi Đình Trảm | 22 | 6s |

### Thiền

Phím T, số liệu ở `MEDITATE`: thân bay lơ lửng (clip `levitate`), mỗi giây hồi 9% máu và 16% nội lực, giữa trận còn 35% tốc độ đó. Di chuyển, ra chiêu, né, đỡ hoặc trúng đòn là thoát. Đây là trạng thái `levitate`, khác với `meditate` (đả tọa ở bồ đoàn, mở bảng tu luyện).

### Mật lệnh

Phím K, hoặc nút trong bảng Tạm Dừng / Thiết Lập. Mã và số Linh Thạch ở `CHEAT` (`balance.ts`), xử lý ở `Game.cheat`.

### Hủy chiêu

Nhảy, né, đỡ và tuyệt kỹ cắt được đòn đang ra ở pha windup, recovery, và cả active nếu đã trúng (`canCancelAttack`). Chém hụt thì thao tác nằm trong buffer 0.28 giây. Ba phím phòng thủ cũng phá luôn hit-stop (`breakFreeze`). Giữ phím chạy sẽ bỏ phần thu chiêu còn lại (`CANCEL.moveAfter`).

### Kẻ địch

| Loại | Hệ | Máu | Thế | Công | Linh Thạch |
|---|---|---|---|---|---|
| Sơn Tặc | Thổ | 125 | 66 | 18 | 21 |
| Cung Thủ Ám Khí | Mộc | 80 | 42 | 15 | 25 |
| Sát Thủ Ảnh Vệ | Thủy | 105 | 52 | 21 | 35 |
| Thiết Chưởng Hộ Pháp | Kim | 2100 | 230 | 31 | 230 |
| Huyết Ma Kiếm Tôn | Hỏa | 6400 | 300 | 33 | 500 |

Huyết Ma Kiếm Tôn không thể tụt dưới 50% máu trước khi chuyển Phase 2 (huyết nguyệt, 2 phân thân, bộ đòn `LORD_PHASE2`).

### Tu luyện

| Cảnh giới | Linh Thạch | Tổng tầng cần | Hệ số | Năng lực |
|---|---|---|---|---|
| Luyện Khí | 0 | 0 | 1.0 | Thiền, phù lục |
| Trúc Cơ | 40 | 2 | 1.18 | Linh quang hộ thể chặn 22% máu tối đa |
| Kết Đan | 90 | 5 | 1.4 | Ngự kiếm |
| Nguyên Anh | 150 | 8 | 1.65 | Tái sinh một lần mỗi lượt nghỉ, Pháp Tướng |
| Hóa Thần | 240 | 12 | 1.95 | Chậm thời gian khi có đòn NGUY, 5 đạo lôi kiếp |
| Luyện Hư | 340 | 16 | 2.3 | Kiếm vực |
| Hợp Thể | 460 | 20 | 2.7 | Nhát thứ ba gọi linh kiếm truy sát |
| Đại Thừa | 600 | 24 | 3.15 | Hồi chiêu nhanh hơn 30% |
| Độ Kiếp | 800 | 27 | 3.7 | Chém trúng có 25% dẫn sét, 9 đạo lôi kiếp |
| Chân Tiên | 1000 | 30 | 4.4 | Nội lực giảm nửa, uy lực +30%, 12 đạo lôi kiếp |

Bản lưu chỉ ghi chỉ số cảnh giới, nên không được chèn cảnh giới mới vào giữa danh sách. Lôi kiếp luôn chừa lại ít nhất 1 máu. "Hành tẩu lại" tăng `cycle`: địch mạnh hơn và rơi nhiều đá hơn theo `CYCLE`.

Giá mỗi tầng = `base + growth × tầng hiện tại` (`UPGRADES`). Đường chính cho khoảng 720 Linh Thạch trước Boss cuối. Đả tọa ở bồ đoàn làm quái thường xuất hiện lại để luyện thêm. Chết không mất Linh Thạch. Test kinh tế sẽ báo lỗi nếu đường chính không đủ học mọi chiêu phải mua.

### Đạo tu, linh căn, thiên phú

Dữ liệu thuần ở `core/build.ts`: 4 con đường (kiếm, pháp, thể, linh), linh căn theo `seed`, thẻ thiên phú mỗi lần đột phá, tỷ lệ độ kiếp và đan dược. `Progress` kế thừa `Build`. Màn chọn nhân vật dùng khu `stage` (`world/areas/SelectStage.ts`). Trang phục ghép mảnh ở `entities/regalia.ts`; `CINCH` (`CharacterModels.ts`) thắt eo lúc nạp GLB.

### Hiệu ứng ngoài

`src/vendor/vfx` là mã của 00GameDevs (MIT, giữ `LICENSE`), không sửa tay. Dùng qua `spells.show(id, x, z, yaw)`, cấu hình ở `fx/Showpiece.ts`. Bộ gốc kèm PointLight, phải gỡ vì số đèn cố định.

## Tỷ thí qua mạng

`ui/DuelPanel` → `Game.openDuel` → `net/link.ts` (Firebase Realtime Database, đăng nhập ẩn danh, chỉ tải khi vào võ đài) → `game/Duel.ts` (điều phối) → `entities/RemoteFoe.ts` (người khác). Gói tin ở `net/wire.ts`, quyền ghi ở `database.rules.json`.

- **Người bị đánh phân xử.** Máy người đánh thấy trúng thì gửi `h`; máy kia áp đỡ, gạt, né của chính mình rồi trả `o`. Nhờ vậy gạt theo mắt nhìn vẫn chuẩn dù có độ trễ. Không máy nào được trừ máu người khác.
- Mọi hàm đọc gói tin phải chịu được dữ liệu rác và kẹp số. Vẫn có thể gian lận bằng cách tự sửa máu của mình, vì không có máy chủ chạy luật chơi.
- `Duel.record()` bọc `startAttack`, `rig.play`, `spells.*`, `vfx.ring`: chiêu mới dùng các hàm này thì đối thủ tự thấy. Chiêu giữ lâu (`rune` không có thời hạn, `dome`) không truyền được, nên bị khóa ở `SKILLS` trong `Duel.ts`.
- **Không được ghi bản lưu khi `this.duel` khác null.** `pk.mjs` so từng chữ.
- Tạm dừng không dừng mô phỏng, ẩn tab quá 8 giây thì rời phòng. `engine.steady` tắt chậm thời gian.
- Trang web nằm ở dự án `kiem-hiep-dbd57`, máy chủ tỷ thí ở dự án riêng `kiem-hiep-vo-dai` (Singapore, tên tắt `vodai`). Không chạy `firebase deploy` trơn: nó đưa luật vào nhầm dự án.
- Bản dev mở với `?mayChuThat` thì nối máy chủ thật thay vì máy giả lập.
- Chỗ ngồi phải được làm mới mỗi `PK.seatBeat`; quá 60 giây thì luật cho người khác dọn. `set` chỗ và `onDisconnect` phải gửi cùng một lượt, tách ra là có lúc sót chỗ ma.
- Thư có mã xoay vòng `<chỗ gửi><00..99>`, ghi đè không được: đừng đổi sang `push()`, luật sẽ từ chối.
- `o` và `r` chỉ được nhận khi khớp với đòn mình đã gửi (`owed`, `struck`). Loại thư trả lời mới cũng phải qua `claim`.
- `Duel.admit` dựng mỗi nhịp một nhân vật, vì dựng `RemoteFoe` khá nặng.
- `LIVE` trong `link.ts` để trống thì nút Tỷ Thí ẩn ở bản build. Gói Spark giới hạn 100 kết nối cùng lúc.
- Link mời: `?phong=mã`.

## Va chạm

- Mọi dịch chuyển ngang phải qua `Actor.moveBy()`: chia nhỏ quãng đường, đẩy khỏi vật cản, giữ trong biên, bám mặt đất. **Không** gán thẳng `pos.x` hoặc `pos.z`.
- Vật cản tĩnh thêm bằng `addCircle` / `addBox`; kết giới Boss nằm trong `collision.dynamic`.

## Bản lưu

`localStorage`: `than-kiem-luc.save`. Tự lưu mỗi 10 giây, khi dọn xong trận, mua nâng cấp, đổi khu vực, tạm dừng, ẩn tab. "Tiếp Tục" đưa về đầu khu vực đã lưu. Trường `avatar` không bắt buộc: bản lưu cũ thiếu trường này dùng dung mạo mặc định. Mẫu dung mạo có sẵn khai báo ở `PRESETS` (`Avatar.ts`). Đổi cấu trúc `Progress` theo kiểu không tương thích thì tăng `version` và cập nhật `parseProgress`.

## Mở rộng

**Kẻ địch mới**: thêm vào `EnemyKind` (`types.ts`), khai báo ở `ENEMIES` (`balance.ts`), ngoại hình ở `rigStyles.ts`, rồi đặt vào `spawns` của khu vực. Hành vi riêng thì kế thừa `Enemy` và nối vào `createEnemy`. Windup tối thiểu 0.4 giây, đòn `danger` tối thiểu 0.7 giây (test kiểm tra).

**Đòn mới**: thêm tư thế vào `clips.ts` (u: 0→1 windup, 1→2 active, 2→3 recovery) rồi tham chiếu qua `clip`.

**Tuyệt kỹ mới**: thêm `SkillId`, khai báo `SKILLS`, xử lý trong `SkillSystem`, biểu tượng ở `icons.ts`, phím ở `InputManager`.

**Biến chiêu mới**: thêm `MoveId`, khai báo `MOVES`, luật trong `pickMove`, xử lý trong `MoveSystem.start`, thêm vào danh sách trong `tools/harness/combat.mjs`.

**Khu vực mới**: viết `buildX(): Area` trong `world/areas/`, thêm `AreaId`, đăng ký ở `WorldBuilder`, đặt tên ở `AREA_NAMES`, nối `portalTo` từ khu trước, thêm vào danh sách trong `tests/world.test.ts` để được fuzz va chạm.
