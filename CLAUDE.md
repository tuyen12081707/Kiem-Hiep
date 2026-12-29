# Thần Kiếm Lục (Legend of the Divine Blade)

Game nhập vai hành động kiếm hiệp 3D chạy trên trình duyệt. Vite, Three.js 0.188, TypeScript strict. Cảnh vật, hiệu ứng và âm thanh sinh bằng code. Nhân vật là GLB dựng bằng script Blender trong `tools/blender` (thân nền: Human Base Meshes của Blender Studio, giấy phép CC0), nằm ở `src/assets/models`. Font chữ lấy từ `@fontsource`.

**Chọn nhân vật (26/12/2026):** người chơi chọn một trong `HEROES` (`core/heroes.ts`, chỉ thêm vào **cuối** vì bản lưu ghi số thứ tự ở `avatar.hero`). Ngoại hình ở `HERO_LOOKS`, người giao việc và trưởng lão ở `FOLK_LOOKS` (`rigStyles.ts`). Món riêng (đuôi hồ ly, sừng rồng, cánh, cờ lệnh, râu, trống sấm...) dựng bằng code ở `entities/trinkets.ts`, trùm dùng chung bộ này qua `trinkets`. `reach` giữ tầm đánh người chơi bằng nhau dù vũ khí to nhỏ khác nhau. Y phục số 0 là màu riêng của nhân vật; `dyes: false` là mẫu không nhuộm được. Hiện có 30 nhân vật. Mẫu thêm sau (`ready_coat`, `ready_boxer`..., dựng bằng `tools/blender/build_cast.py`) chỉ tải khi cần qua `ensureModel`; chưa tải xong thì tạm dùng `ready_m` / `ready_f`, và `warmUp()` chờ tối đa 8 giây. Ảnh chân dung ở `src/assets/heroes`, chụp lại bằng `node tools/harness/portraits.mjs` sau khi đổi ngoại hình.

**Mẫu làm sẵn (chốt 25/12/2026):** người chơi dùng mẫu làm sẵn `ready_m` / `ready_f` (CC0, kho Mint) thay cho `hero_*`, bật tắt bằng `READY_MADE` (`rigStyles.ts`). Mẫu là một lưới liền có texture riêng (`region` `whole`), thêm hai xương ống tay `slR` / `slL` do `CharacterRig.hangSleeves` xoay theo trọng lực. Y phục nhuộm bằng `Dye` (`DYES` trong `rigStyles.ts`, shader `garb`, màu đỉnh là mặt nạ: vải 1, tóc 0.5, da 0). Phụ kiện từng đường tu và kiếm `jian` ở `entities/attire.ts`, chọn theo `avatar.regalia`. Khi bật, màn Dung Mạo là lưới chọn nhân vật, y phục, pháp y rồi mới tới đường tu và `npm run harness face` không áp dụng. Dựng lại: `blender -b --factory-startup -P tools/blender/build_ready.py -- tools/blender/ready <thư mục tạm>` rồi `node tools/blender/pack.mjs <thư mục tạm> src/assets/models`.

Kẻ địch cũng dùng mẫu làm sẵn: `ready_bandit`, `ready_archer`, `ready_assassin`, `ready_palm`, gắn xương bằng `tools/blender/build_foes.py` (tham số giống `build_ready.py`). Huyết Ma Kiếm Tôn và phân thân là `ready_m` nhuộm lại (`Dye.hair` nhuộm cả tóc) với `attire: 5`. Cung liền trong tay mẫu nên `weapon` là `yumi`. `bandit.glb`, `archer.glb`, `assassin.glb`, `palm.glb`, `lord.glb`, `hero_*.glb` không còn được nạp.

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
| `node tools/harness/vando.mjs [chinh\|rac\|man]` | Trận tỷ thí có giờ: đếm ngược, mốc hạ, hết giờ, Nhất Kiếm, đổi chủ phòng, thẻ rác, bố cục. Cần `npm run pk`. Mỗi lần chạy nạp `database.rules.json` vào máy giả lập |
| `node tools/harness/vodai.mjs [mep\|chon\|doi\|ban\|man]` | Không ai rơi khỏi sân, chọn và đổi người xuất chiến, bảng kết quả, bố cục. Cần `npm run pk` |
| `node tools/harness/pkarms.mjs [cung]` | Tỷ thí bằng từng binh khí: mọi chiêu trúng được người thật và không hạ gục ngay. Cần `npm run pk` |
| `node tools/harness/pktrung.mjs [cung]` | Tỷ lệ đánh trúng người thật đang đứng, lách, chạy, qua đường truyền trễ. Cần `npm run pk` |
| `npm run harness so` | Sổ tu sĩ: ghi đá, chống sửa số, mất mạng gửi bù, đổi máy |
| `npm run harness town` | Tiên Thành: gặp nhau, chat, chặn, mời tỷ thí. Cần `npm run pk` |
| `npm run harness cave` | Bí Cảnh một người, và ba trình duyệt đi chung (`doi`, cần `npm run pk`) |
| `npm run harness biky phoban bang` | 20 bí kỹ của các đường tu, 20 bí cảnh (thêm tên khu: `node tools/harness/phoban.mjs loi,bang`), bố cục các bảng trên 4 cỡ màn |
| `npm run harness nha` | Động phủ: trồng, thu, ghé nhà nhau, hái trộm. Cần `npm run pk` |
| `npm run harness quanhe` | Đạo hữu: tông môn (`tong`), đạo lữ, sư đồ và Song Tu Cảnh qua hai trình duyệt (`doi`, cần `npm run pk`), bố cục (`man`) |
| `npm run harness hanhtrinh` | 13 màn: người giao việc (`nguoi`), bảng qua màn (`chinh`, `moi`), Thiên Hạ Đồ (`bando`), bố cục (`man`). `node tools/harness/hanhtrinh.mjs thanh`: trưởng lão trong thành, cần `npm run pk` |
| `node tools/harness/phoban.mjs hanhtrinh` | Đi hết mười màn mới, ép trùm nổi cuồng. `node tools/harness/fps.mjs mtien`: đo nhịp một màn |
| `npm run harness hang` | Đấu trường, Thiên Yêu, đăng nhập Google, bảng xếp hạng. Cần `npm run pk`. Phần `yeu` vặn giờ máy chủ: xóa sổ dev trước khi chạy, nếu không kỳ săn đã được phát thưởng rồi |
| `npm run harness cho` | Vạn Bảo Lâu, khảm ngọc, linh địa, Thần Thú. Phần `cho` và `chien` vặn giờ máy chủ nên chạy riêng |
| `npm run harness arms auto bando` | Bảy kiểu binh khí, treo máy (phím, tab ẩn, tháp), bản đồ phím M. `node tools/harness/auto.mjs do 1,3 0,14`: đo số lần thua trước khi qua từng bí cảnh theo cảnh giới và nhân vật. `node tools/harness/bando.mjs anh`: chụp bản đồ 12 màn |
| `HARNESS_URL=<url> node tools/harness/livemoi.mjs` | Bản đã deploy: bản đồ, treo máy, cung thủ. Không để lại sổ thử |
| `node tools/harness/coche.mjs [cung]` | Cơ chế riêng của bảy binh khí và bộ biểu tượng trên nút. `arms.mjs [cung]`: sát thương Q E R và biến chiêu từng binh khí |
| `npm run harness chieuq` | Chiêu Q riêng của 30 nhân vật, cả trên dốc, trên không và khi bị ngắt. `node tools/harness/chieuq.mjs han xich`: vài người. `ten`: tên và hình trên mọi bảng. `treo`: treo máy bằng từng người. `doi`: đi bí cảnh chung, cần `npm run pk` |
| `node tools/harness/pkarms.mjs q [nhân vật]` | Tỷ thí với đủ 30 chiêu Q. `ne [nhân vật]`: chiêu nào cũng né được. Cần `npm run pk`, chạy riêng vì máy quá tải là hỏng oan |
| `npm run harness camera` | Lăn chuột, chụm hai ngón, camera không chui đất, chơi lại bí cảnh đúng bản đồ |
| `npm run harness gocnhin` | Góc nhìn thứ ba đo bằng số. Chạy riêng: `node tools/harness/gocnhin.mjs chay [màn]` (va chạm camera, mỗi lượt một màn), `che [màn,...]` (nhà cửa có che người không, 13 màn, thành và động phủ), `khoa`, `theo`, `chuot`, `cham`, `anh [màn,...]`. Không phụ thuộc nhịp máy, trừ `cham` và trận trùm thật trong `khoa` |
| `node tools/harness/matdat.mjs [khu,khu] [may\|dt]` | Chân có đúng mặt đất được vẽ không, vật đặc có lấn lối đi không, công trình có treo giữa trời không, ở mọi mặt bằng, Tiên Thành và động phủ. Mã khu là mã trong `SITES` (`truc`, `loi`...) và `nha`. Chạy sau mỗi lần sửa cảnh |
| `node tools/harness/dibo.mjs [bamboo,temple,msong,...]` | Đi bộ thật tới mọi bãi, nhánh, tượng nghỉ, cổng, đẩy ngang trên mọi cây cầu, đo độ khựng của máy quay. `CHI_TIET=1` in chỗ tệ nhất |
| `node tools/harness/characters.mjs` | Lưới nhân vật, và ở mọi đòn của mọi kiểu người: đế giày không lún, cổ chân không giật, áo choàng không rời thân trên bậc thang. Chạy sau khi sửa `CharacterRig` hoặc `clips.ts` |
| `npm run harness feel` | Phản kích (`phan`), vùng báo đòn (`vung`), thẻ chúc phúc của tháp (`thap`) |
| `node tools/harness/gpu.mjs [khu]` | So chi phí GPU của từng phần cảnh trên bản điện thoại |
| `node tools/harness/facecal.mjs <canonical_face_model.obj> <thư mục ảnh>` | Đo lại `src/assets/face/basis.json`, cần khi đổi hình khuôn mặt trong Blender. Không commit ảnh |
| `node tools/harness/live.mjs <url>` | Kiểm tra bản đã deploy: đủ GLB, tạo dung mạo, Tiếp Tục |
| `node tools/harness/livepk.mjs <url>` | Bản đã deploy: máy tính và điện thoại gặp nhau bằng link mời |
| `node tools/harness/livecave.mjs <url>` | Bản đã deploy: hai người lập đội đi bí cảnh qua máy chủ thật |
| `node tools/harness/liveso.mjs <url>` | Bản đã deploy: lập sổ, đổi máy bằng mã, ghé nhà nhau. Mỗi lần chạy để lại 3 sổ thử |
| `node tools/harness/livequanhe.mjs <url>` | Bản đã deploy: lập tông môn, chat, bái sư, rồi giải tán. Để lại 2 sổ thử |
| `HARNESS_URL=<url> node tools/harness/livehanhtrinh.mjs` | Bản đã deploy: Tiếp Tục vào màn 4, nhận việc của NPC. Không để lại sổ thử |
| `npx firebase-tools deploy --only database,auth -P vodai` | Đưa luật võ đài lên máy chủ tỷ thí, chạy sau khi sửa `database.rules.json` và trước khi đưa hosting |
| `npx firebase-tools deploy --only hosting` | Deploy `dist/`, chạy `npm run build` trước |
| `npm run models` | Dựng lại nhân vật bằng Blender và nén. Cần tệp thân nền, xem đầu `tools/blender/build.sh` |

Bản dev gắn `window.__game` để kiểm thử tự động đọc trạng thái. Bản build không có.

## Kiến trúc

```
src/
  main.ts               Điểm vào, báo lỗi nếu không có WebGL 2
  core/
    balance.ts          MỌI thông số cân bằng
    heroArts.ts         Chiêu Q của từng nhân vật: tên, thông số, tầm
    bout.ts             Thể lệ trận tỷ thí có giờ
    types.ts            Kiểu dùng chung (AttackDef, EnemyDef, ...)
    math.ts EventBus.ts
  engine/
    GameEngine.ts       Fixed timestep 60 Hz, renderer, composer, hit-stop, slow motion
    InputManager.ts     Phím, chuột, pointer lock, cần gạt và nút ảo, buffer thao tác, tự lưu
    device.ts           Nhận biết màn cảm ứng (TOUCH), đổi tên phím sang tên nút, toàn màn hình
    CameraRig.ts        Camera góc ba: khóa mục tiêu mềm, tự về sau lưng, tránh vật cản, rung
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
    PathArts.ts         Bí kỹ của bốn đường tu
    ArmsArts.ts         Cơ chế, E, R và biến chiêu của từng binh khí
    HeroArts.ts         Xử lý chiêu Q của từng nhân vật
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
    Forms.ts formShapes.ts  Hình khối của chiêu Q, dựng sẵn   ArenaWall.ts  Kết giới võ đài
  world/
    WorldBuilder.ts     Nạp khu vực, trời, ánh sáng, huyết nguyệt
    Collision.ts        Vật cản tròn/hộp, biên, độ cao mặt đất, raycast
    footing.ts          Độ cao đi được, lấy từ đúng mặt được vẽ
    relief.ts           Độ cao của mặt lưới đất đang vẽ, chỉ camera đọc
    kit.ts              Nạp và gắn vật liệu cho bộ cảnh `src/assets/scene`
    areas/              WildLands (mọi màn, bí cảnh và Tiên Thành), Homestead, SelectStage, TitlePeak
  game/
    Game.ts             Máy trạng thái, lock-on, tiến trình, nối sự kiện
    Encounters.ts       Kích hoạt trận, kết giới Boss, ghi nhận đã dọn
    AutoPilot.ts        Treo máy, và tự chạy tới chỗ chỉ trên bản đồ
    context.ts          GameContext (hệ thống dùng chung) và GameEvents
  ui/                   FighterPanel (người xuất chiến), BoutPanel (đồng hồ, kết quả), heroIcons (hình chiêu Q), TouchPad (cần gạt và nút ảo), UIManager (DOM), AvatarPanel (màn Dung Mạo), AtlasPanel (Thiên Hạ Đồ ở màn hình chính), MapPanel (bản đồ phím M), FolkPanel (nói chuyện), style.css, icons.ts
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

- `ScenePass` có bóng khe (AO) nửa độ phân giải, chỉ trên máy tính mức Vừa và Cao, nấc tải 0 và 1. Phải lấy mẫu đúng tâm điểm ảnh của lớp độ sâu, lệch là mặt phẳng nổi sọc.
- `LitePost` dựng shader bằng cách thay chuỗi trong `GradeShader`: sửa một bên thì sửa cả hai.

### Điện thoại

- `TOUCH` (`engine/device.ts`) quyết định một lần lúc nạp trang. `UIManager.buildTouch` dời chính các ô chiêu của HUD vào `.pad`; CSS riêng nằm sau `.touch` ở cuối `style.css`.
- Nút ảo phải gắn qua `TouchPad.bind`: nó chặn cú click ảo sau khi nhấc ngón, nếu không click đó bấm trúng bảng vừa mở.
- Cần gạt cho hướng lẻ, `pickMove` chỉ lấy trục mạnh hơn. Nhát chém do giữ nút sinh ra (`fed`) bị bỏ khi thả hoặc khi né, nhảy, đỡ.
- Đồ họa: mức mặc định Vừa, chỉ đọc mức đã lưu khi `picked`. Bóng đổ vẽ cách khung, cỏ còn 60%, trúc ít cạnh hơn, nhân vật rút gọn chỉ mục bằng `MeshoptSimplifier` lúc nạp.
- `adapt()` ở nấc thấp nhất mà vẫn chậm thì thử vẽ nét lại: nhịp không đổi nghĩa là máy bị khóa nhịp (tiết kiệm pin 30 fps), giữ nét và nhớ trần đó.
- Chữ nhắc phím dùng `K()` / `keyName` / `inputName` để đổi theo thiết bị, không viết cứng tên phím.

- Điện thoại dùng `LitePost` thay chuỗi EffectComposer, 3 PointLight thay vì 5, và nhiễu đọc từ texture (`noiseTexture`). Shader nào dùng `NOISE_GLSL` mà không trải `U` thì phải trải `NOISE_UNIFORMS`, thiếu là đen màn hình trên cả máy tính lẫn điện thoại.
- `adapt()` ghi nấc tải vào `than-kiem-luc.load`, lần sau bắt đầu từ nấc đó lùi một. Mở trang với `?fps` để hiện bảng đo.
- Bắt buộc xoay ngang: `.turn` (CSS) và `UPRIGHT` (`Game.ts`) dùng chung điều kiện dọc và rộng tối đa 600px, sửa thì sửa cả hai. Cầm dọc thì tự tạm dừng, xoay lại tự chơi tiếp.

### Camera

Số liệu ở `LENS` (`engine/CameraRig.ts`). `cam.yaw` là hướng thật duy nhất, hướng chạy của người chơi tính theo nó.

- Khóa mục tiêu là khóa mềm: có vùng chết và trần tốc độ quay, xoay tay thì được nhường 1 giây (`yield`). Đừng gán thẳng góc về phía địch: địch lao xuyên qua người là hình quay giật.
- Tự về sau lưng (`follow`) chỉ chạy khi đi ngang hoặc chéo, không chạy khi đi lùi. `behind(yaw)` là nút về sau lưng: Tab khi không có ai để khóa, chạm đúp trên điện thoại.
- Va chạm: `CollisionWorld.boom` là hàm thuần, chỉ xét mặt đất và `walls`, không xét `blocksCamera` (cờ này giờ chỉ dùng cho `lineClear` và đạn ở `Projectiles.ts`). Đất dâng sau lưng thì nâng góc trước rồi mới kéo gần. Không kéo gần hơn 2.7 m vì gần nữa chính người chơi bị làm mờ.
- Cần thu êm theo `LENS.reel`. Chỉ khi tay đang hất nhìn lên mới thu gấp (`scoop`, đo ở `look`). Đừng tăng tốc thu theo góc ngẩng: chạy đều lúc đang ngẩng sẽ giật. Camera luôn bị chặn trên mặt sân ngang chân người.
- Vách dựng đứng: lưới đất đang vẽ có thể phình ra cả mét so với hàm độ cao, nên camera đọc `relief`.
- Chuột chỉ xoay khi đã khóa con trỏ, đang kéo, hoặc đang giữ phím chạy lúc treo máy (`input.loose`). Vì vậy mọi lối đưa người chơi trở lại `playing` phải gọi `input.requestLock()` trước `play()`, trừ lúc treo máy. Bị từ chối thì phím chạy kế tiếp tự xin lại.
- Bài kiểm thử muốn xoay camera thì gọi `input.addLook`, đừng giả `mousemove`. `takeLook(dt)` trả phần đã làm mượt; gọi không có `dt` thì trả hết một lần.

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
| Q | Mỗi nhân vật một chiêu (xem "Chiêu Q theo nhân vật") | 16 | 2.2s | 24 Linh Thạch |
| E | Lăng Ba Vi Bộ | 12 | 1.6s | 40 Linh Thạch |
| R | Vạn Kiếm Quy Tông | 50 | 14s | 70 Linh Thạch, Trúc Cơ |

### Phím và ô chiêu

Phím 1 2 3 4 là bốn ô chiêu, người chơi đặt chiêu nào vào ô nào cũng được (`Loadout`, `act({ t: 'slot', id, i })`, ô trống là `null`). 5 uống rượu, 6 / I và 7 pháp bảo, G đổi ngũ hành (đang đánh thì nhảy tới hệ khắc địch), Z treo máy, H ngự kiếm, T thiền, M bản đồ. Ngự kiếm không nằm trong ô. Nút HUD nào luôn bật thì phải thêm vào danh sách bỏ qua của `tools/harness/bot.js`, nếu không bot bấm mãi.

### Kiểu binh khí

`core/arms.ts`: kiếm, thương, trọng khí, song nhận, cung, trượng, phi đao, mỗi nhân vật một kiểu (`arms` trong `HEROES`). Mỗi binh khí có chuỗi chém, cơ chế riêng (`trait`), hai chiêu E R, bốn biến chiêu của Q và bộ biểu tượng riêng. Chiêu Q theo nhân vật, không theo binh khí. Số liệu ở `ARMS_ART`, `ARMS_STRIKES` (`balance.ts`), xử lý ở `combat/ArmsArts.ts` (do `SkillSystem.arms` giữ).

| Binh khí | Cơ chế | E | R |
|---|---|---|---|
| Kiếm | Kiếm ý: gạt hoặc chém trọn ba nhát tích một tầng, đủ ba thì Q x1.5 | Lăng Ba Vi Bộ | Vạn Kiếm Quy Tông |
| Thương | Mũi thương: đầu thương +30%, bị áp sát −15% | Độc Long Xuyên Tâm | Long Đảm Phá Trận |
| Trọng khí | Bá thể: đang vung thì không khựng, giảm 20% sát thương | Man Ngưu Chàng | Khai Sơn Kích |
| Song nhận | Liên kích: nhanh dần tới +25%, đâm lưng +25% | Ảnh Bộ | Vô Ảnh Loạn Vũ |
| Cung | Giương cung: giữ nút đánh, kéo đầy thì xuyên hàng | Phản Bộ Liên Xạ | Lạc Tinh Tiễn Vũ |
| Trượng | Linh ấn: ba linh cầu trúng thì nổ lan | Súc Địa Thành Thốn | Thái Cực Đồ |
| Phi đao | Thu đao: nhặt đao cắm đất để Q hồi nhanh | Phi Yến Hồi Toàn | Vạn Nhận Quy Lưu |

- Nội lực và hồi chiêu của Q E R giống nhau ở mọi binh khí, chỉ cân bằng bằng sát thương.
- Tên chiêu lấy qua `artText` và `moveText`, hình qua `iconFor`, khung qua `slotClass`. Đừng đọc thẳng `SKILLS.wave.name`: đó là tên của người cầm kiếm.
- Nút binh khí tròn, màu theo binh khí (`a-*`). Bí kỹ có khung theo đường tu (`p-*`), viền đỏ là ma đạo, viền ngọc là tiên đạo (`d-*`). `tests/arms.test.ts` chặn trùng hình, trùng tên.
- Kéo và làm chậm phải chừa người chơi khác (`e.remote`).
- Người chơi có khoảng miễn thương sau mỗi lần trúng, nên chiêu nhiều nhát phải dồn lực vào một nhát khi đánh `e.remote` (xem `skewer`).

### Chiêu Q theo nhân vật

`HERO_ARTS` (`core/heroArts.ts`) giữ tên, lời tả, hệ số từng nhát (`hits`), tầm (`reach`, treo máy đọc qua `reachOf`). `combat/HeroArts.ts` xử lý, `SkillSystem.wave()` gọi `hero.cast()` trước rồi mới tới Q cũ của binh khí. `old: true` (phong, chien, ca) là người dùng Q cũ. Nội lực, hồi chiêu như nhau; biến chiêu vẫn theo binh khí.

- Sức chiêu phải trong ±20% `Q_LEVEL`, `tests/heroArts.test.ts` chặn, cùng với trùng tên, trùng hình, trùng nhãn.
- `duel`: số nhát tính lên người thật. `late`: số giây đầu chưa tính lên người thật, để kịp né. Chiêu nào trúng trước khoảng 0,4 giây thì đặt `late`.
- Thứ bay sát đất phải truyền `skim` cho `fly()`, hình của nó cũng lấy độ cao theo đất (`Forms.skim`, `ground`). Bay ngang theo độ cao người ra chiêu là trượt hết trên dốc.
- Chiêu nhiều nhịp dùng `release()`: bị ngắt trước nhịp đầu thì mất cả chiêu, ra tay rồi thì chạy nốt. `body()` là việc mất khi bị ngắt, `free()` là việc đã phóng ra.
- Hút máu khi tỷ thí tính ở `Duel.result` qua `hero.drink()`, vì chỉ máy người bị đánh biết mất bao nhiêu máu.
- Kéo, trói, làm chậm chỉ áp lên địch không `remote` và không `guided`, nếu không quái sẽ lệch giữa các máy trong đội.
- Hình khối: `spells.forms.show(...)`, dựng sẵn trước `warmUp()`. Thứ tự `SHAPES` (`fx/formShapes.ts`) đi trong gói tin `F`: chỉ thêm vào **cuối**. Đừng đặt tệp tên `forms.ts`, máy Mac không phân biệt hoa thường.
- Nhãn nút Q E R trên điện thoại là hai chữ đầu của tên chiêu (`nameArts`, `engine/device.ts`).
- `Player.quarry`: mục tiêu do treo máy chọn, `aimAssist` dùng khi không khóa mục tiêu.
- Thêm nhân vật: khai ở `HERO_ARTS`, viết chiêu trong `HeroArts.ts`, hình ở `formShapes.ts`, biểu tượng ở `heroIcons.ts`, khoảng cách thử trong `chieuq.mjs`, rồi chạy `chieuq` và `pkarms.mjs q|ne`.

### Thần thông

Số liệu ở `SKILLS` và `ART`, xử lý ở `ArtSystem` (riêng ngự kiếm ở `Player`). Giá 0 nghĩa là được tặng khi đột phá, và `parseProgress` tự bù cho bản lưu cũ.

| Ô | Tên | Nội lực | Hồi chiêu | Điều kiện |
|---|---|---|---|---|
| 1-4 | Ngũ Hành Linh Phù | 16 | 5s | 30 Linh Thạch |
| 1-4 | Cửu Thiên Dẫn Lôi | 26 | 8s | 55 Linh Thạch, Trúc Cơ |
| 1-4 | Thanh Liên Kiếm Trận | 38 | 16s | 90 Linh Thạch, Kết Đan |
| H | Ngự Kiếm Phi Hành | 5, rồi hao dần | 0.6s | Kết Đan |
| 1-4 | Kim Thân Pháp Tướng | 45 | 40s | Nguyên Anh |
| 1-4 | Phiên Thiên Chưởng | 55 | 22s | Hóa Thần |
| 1-4 | Hư Không Kiếm Vực | 65 | 38s | Luyện Hư |

Khi bay, `pos.y` vẫn nằm trên mặt đất, độ cao chỉ ở `rig.lift` (`liftY`). `land()` cộng độ cao vào `pos.y` rồi để rơi tự nhiên.

### Bí kỹ theo đường tu

`PATH_ART` (`balance.ts`), xử lý ở `combat/PathArts.ts`. Mỗi đường bảy chiêu, trong đó một chiêu theo cả đường và đạo (`dao`: tiên hoặc ma). Chiêu đầu được tặng khi chọn đường (`learnGifts`). `fits()` quyết định ai học được chiêu nào. Mang tối đa 4 chiêu. Mỗi đường còn một nhát kết riêng cho chuỗi chém.

Luyện chiêu: `MASTERY`, trọng 1 đến 5, tốn điểm ngộ tính từ cấp (`insight`), hành động `train` và `forget`.

### Biến chiêu

Bảng dưới là tên của người cầm kiếm, binh khí khác có tên và chiêu riêng cho Q. Số liệu ở `MOVES`, `MOVE`, `MOVE_ATTACKS`; luật chọn là hàm thuần `pickMove`. Biến chiêu đang hồi hoặc thiếu nội lực thì ra chiêu gốc.

| Phím | Tên | Nội lực | Hồi chiêu |
|---|---|---|---|
| W + Q | Phá Sơn Kiếm | 14 | 3s |
| S + Q | Hồi Long Trảm | 18 | 3.5s |
| A / D + Q | Toàn Phong Trảm | 14 | 3s |
| S + E | Kim Thiền Thoát Xác | 14 | 4s |
| Chuột trái x2, Q | Khai Thiên Trảm | 22 | 5s |
| Nhảy, chuột trái | Lạc Nhạn Kích | 0 | 1s |
| Né, chuột trái | Hồi Thân Kiếm | 0 | 0.8s |
| S + R | Kiếm Liên Hộ Thân | 26 | 13s |
| A / D + R | Nhất Kiếm Khai Sơn | 32 | 10s |
| Nhảy, Q | Thiên Ngoại Phi Tiên | 18 | 5s |
| Né, Q | Ảnh Kiếm Truy Hồn | 16 | 4s |
| Chuột trái x2, ô có Dẫn Lôi | Lôi Đình Trảm | 22 | 6s |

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

Chỉ gặp trong bí cảnh: Kiếm Tu Ma Hóa (`swordsman`), Đồng Giáp Vệ (`monk`), và bốn Boss `iceQueen`, `shadowKing`, `arrowSage`, `earthSage`. Số liệu ở `ENEMIES`.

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

### Cấp và nhiệm vụ

- `core/level.ts`: cấp suy ra từ tu vi, `realm * 10 + bậc`, **không lưu riêng**. Đầy bậc 10 mới được đột phá.
- `core/quests.ts`: chuỗi `CHAPTERS`, việc hằng ngày, lệnh săn. Nhận bằng `act({ t: 'claim' })`, bị từ chối khi tu vi đã đầy để khỏi mất thưởng. Chỉ thêm bước vào cuối `CHAPTERS`, vì bản lưu ghi số thứ tự.
- `tests/pace.test.ts` mô phỏng cả chặng tới Chân Tiên và báo lỗi nếu nhanh dưới 2 giờ hoặc chậm quá 10 giờ. Chỉnh nhịp bằng `CAVE.tu`, `TOWER.tu`, `roadTu` (`hero.ts`); bài mô phỏng cũng chặn việc cày đường chính hay tháp nhanh hơn 2 giờ.

### Bí cảnh

20 nơi ở `CAVES` (`core/cave.ts`), mỗi nơi có thể trỏ `site` sang một mặt bằng của `core/sites.ts`, không có thì dùng khu gốc `area`, kèm ánh sáng riêng (`world/caveLooks.ts`; sương và màu của nhóm `PLAIN` được `thin` làm mỏng và sáng lên) và luật riêng (`rule`: hệ, máu, tốc độ, `hazard`, `burst`...). Mã nơi chỉ gồm chữ thường, tối đa 8 ký tự, vì `database.rules.json` kiểm tra. Tai ương và xác nổ do từng máy tự áp lên người chơi của mình và không bao giờ hạ gục.

### Độ khó và khổ luyện

`HARD`, `BOSS_EDGE`, `GRIT` ở `core/cave.ts`, áp trong `caveFoe` (trừ Thiên Yêu, bang chiến, Song Tu Cảnh). Nhân vật vừa sức thường thua vài lần mới qua. Mỗi lần thua gửi `act({ t: 'fail', c, p })`: thêm một tầng khổ luyện (công +8%, chịu đòn −4%, tối đa 10) và chút tu vi theo quãng đường đã đi; qua được thì hết tầng. Đổi số thì đo lại bằng `auto.mjs do`.

### Treo máy

`game/AutoPilot.ts`, phím Z. Lái qua `input.pilot` nên mọi luật chiến đấu giữ nguyên; người chơi chạm phím chạy là nhường. Tắt trong võ đài và Tiên Thành.

- Tab ẩn: `engine/backstage.ts` gõ nhịp bằng Worker, gọi `Game.behind()` thay cho `frame`. Đồng hồ nào chỉ nằm trong `frame` thì sẽ đứng khi tab ẩn (từng làm bảng Bại Trận không hiện); đặt nó vào `behind`.
- Linh khí (`FLOW` ở `core/hero.ts`): đánh liên tục quá nhanh thì tu vi từ việc đánh còn 8%, nghỉ là hồi. Chạy ở máy chủ. `tests/pace.test.ts` chặn cả hai phía.

### Bản đồ phím M

`ui/MapPanel.ts`, ảnh khu chụp từ trên cao bằng `world/mapShot.ts` (tắt sương và phần làm mờ rồi trả lại, giữ một ảnh cho mỗi khu). Bấm một chỗ thì `auto.walk` tự chạy tới theo `routeOn` (`core/sites.ts`). Đi một mình thì thế giới dừng khi mở, trừ lúc treo máy. Tab Thiên Hạ là bức họa 13 màn. Không mở được trong võ đài và tháp.

### Mặt bằng và cảnh

Làm lại toàn bộ ngày 26/12/2026. Mặt bằng (đường đi, bãi đánh, điểm hiện, tượng nghỉ, cổng) ở `core/sites.ts`, hàm thuần, máy chủ cũng đọc. `areas/WildLands.ts` đắp cảnh lên mặt bằng theo `Theme`: ba màn chính (`MAIN`), mười màn hành trình, bí cảnh và Tiên Thành cùng một bộ dựng. Vật thể lấy từ `src/assets/scene/*.glb`, dựng bằng `tools/map/build_kit.py` (Blender), vật liệu gắn theo tên mảng trong `world/kit.ts`.

- Số hiệu trận cũ không được đổi vì bản lưu ghi theo số hiệu; trận mới mang số mới.
- Tọa độ phải nằm trong ±200 (x, z) và −60..120 (y), vì gói tin mạng kẹp số.
- Nạp cảnh bí cảnh luôn qua `Game.loadCave`, đừng so `world.area.id`: mọi nơi có `site` đều mang mã `wild`.
- Bài thử tự chơi (`tools/harness/bot.js`) lấy đường đi từ `core/sites.ts`.
- Camera cao (`TILT`, `distance` 8.6). Lăn chuột hoặc chụm hai ngón đổi `settings.reach`. Vật nằm giữa camera và người chơi mờ đi nhờ `nearFade: 'cut'` và uniform `uHero`. Nhà đặc mới phải khai bán kính và chiều cao ở `BULK` (`WildLands.ts`) để camera không lọt vào trong; mọi thứ cao quá 1.8 m khác được `fadeTall` (`materials.ts`) tự bật mờ, kể cả bản sao phóng to. `fadeTall` phải chạy sau khi mọi vật đã vào khu và trước lần vẽ đầu; nó bỏ qua mặt đất và sàn. Thêm cảnh xong thì chạy `gocnhin.mjs che <màn>`.
- Mẫu nặng rút gọn lúc nạp bằng `lighter` (`kit.ts`), phải có cờ `'Prune'`, bỏ cờ là mỗi tòa tháp ở xa còn nguyên 60 nghìn tam giác. Bản điện thoại hiện vẽ khoảng 350 đến 790 nghìn tam giác mỗi khung.
- Chừa trống chỗ camera đứng ở điểm vào màn (`keep` sau `nodes[0]`).
- Đang chạy bài kiểm thử thì đừng sửa `src/`: Vite nạp lại trang và bài hỏng oan. Máy chủ dev chạy lâu, sửa nhiều thì `link.ts` bị nạp hai bản, bài `pk mang` hỏng; khởi động lại là hết.
- Bóng đổ: `normalBias` 0.12 và `bias` −0.001. Hạ xuống là áo trắng nổi lốm đốm.

### Mặt đất và chân", ngay sau mục "### Mặt bằng và cảnh":**

### Mặt đất và chân

- Độ cao đi được chỉ có một nguồn: `Footing` (`world/footing.ts`). Mặt nào người chơi giẫm lên thì vừa vẽ vừa khai (`disc`, `tri`, `ribbon`) trước khi gọi `settle()`, và đặt `userData.walk` cho lưới để `matdat.mjs` đo được. Đừng viết công thức độ cao riêng cho `heightAt`.
- Vật bày ngoài lối đi lấy độ cao bằng `k.after((soil) => ...)`, vì trên vách dốc lưới đất lệch công thức `ground` cả mét. `k.height` chỉ đúng ở gần lối đi.
- Vật đặc rải ngoài đường phải qua `settle` (bề ngang lấy từ `girth`), công trình khai thân chắn ở `BODY` và mặt trước ở `FRONT` (`kit.ts`).
- Công trình đứng ngoài lối đi phải có `pad` đắp đủ dưới mọi chân đế, nhất là khu có vực (`rim: 'cliff'`). `gatehouse(i, id, scale)` tự đắp dưới từng trụ cổng, `flanks` đắp hai hông đại điện, `behind` cho nền phẳng dưới cả điện. Khu có vách (`rim: 'wall'`) phải chừa sân phẳng trước thềm, không thì vách mọc lên vùi đồ bày ở đó. `matdat.mjs` báo hỏng khi chân đế hở quá 0,8 m, bỏ qua nhà trên `isle` và đại điện Tiên Thành (hai góc hở khuất sau bảo tháp).
- Khu có cầu mà cần nước bên dưới thì đặt `streams: true`. Cầu ván tự bớt võng để cách mặt nước nửa mét.
- Bàn chân: `CharacterModel.sole` là độ cao mũi và gót đo lúc nạp mẫu. `sunk` và `level` (xoay cổ chân) nằm trong `applyPose` nên chạy cả ở tick mô phỏng lẫn lúc vẽ. `plant` (hạ hông, co gối theo mặt bậc) chỉ chạy ở `interpolatePose`, tức chỉ là hình. `plant` hạ hông bao nhiêu thì ghi vào `sag` để `offsetCloth` hạ áo choàng theo. Góc trong `level` phải đổi liên tục theo độ cao cổ chân, chọn nghiệm gần nhất là bàn chân lật cả trăm độ trong một khung. Clip không chạm đất thì thêm vào `OFF_FEET`.
- Khối trong `build_kit.py` phải kín để `outward` tự lật mặt ra ngoài. Vật liệu đá, sơn, gỗ chỉ vẽ một mặt, lộn mặt là nhìn xuyên. Dựng lại: `blender -b --factory-startup -P tools/map/build_kit.py -- <thư mục tạm> [tên mẫu...]` rồi `node tools/blender/pack.mjs <thư mục tạm> src/assets/scene`.

### Hành trình 13 màn

Ba màn chính, rồi mười màn `m*` là bí cảnh một người có `story: 1..10` trong `core/cave.ts` (`STORY_IDS`, nằm ngoài `CAVE_IDS`). Bố cục ở `core/sites.ts`, cảnh dựng bằng `areas/WildLands.ts`, phản diện ở `core/villains.ts`.

- `storyShut` quyết định màn nào mở: phá đảo trước, đi lần lượt, đủ cảnh giới. Máy chủ xét lại trong `act({ t: 'clear' })`.
- "Tiếp Tục" qua `Game.carryOn`: đã phá đảo thì vào màn kế, thiếu cảnh giới thì mở Thiên Hạ Đồ và nói lý do. Nút đi tiếp ở mọi bảng lấy từ `onward()`.
- Trạng thái `spoils` là lúc hiện bảng Qua Màn hoặc Bại Trận. Ở ba màn chính bảng hiện 2.4 giây sau khi cổng mở (`boardT`).
- `rage` trong định nghĩa trùm: bộ đòn khi còn nửa máu, `call` là quân được gọi. `tint` trong kiểu dáng nhuộm cả mẫu.
- Loại địch mới phải thêm vào **cuối** `EnemyKind`, vì gói tin gửi số thứ tự.

### Người giao việc

`core/npcs.ts` (hàm thuần, mười người), `game/Folk.ts` (dựng người trong khu, đẩy người chơi ra khỏi thân), `ui/FolkPanel.ts` (bảng nói chuyện, dấu trên đầu). Trưởng lão trong thành trùng tên với `ELDERS` (`net/town.ts`) và do `Town` dựng.

- Tiến độ ở `quest.folk`: `s` là số việc đã xong, `on` là đang làm. Có mục nghĩa là đã gặp.
- Nhận bằng `act({ t: 'meet', w })`, lĩnh thưởng bằng `act({ t: 'claim', q: 'n:<id>' })`. Chỉ thêm việc vào **cuối** danh sách `errands`.
- Thưởng tu vi tính theo `Npc.realm`, nên giúp người cũ ở cảnh giới cao không nhanh hơn đi bí cảnh. `tests/pace.test.ts` đã gồm các việc này.

### Đạo tu, linh căn, thiên phú

Dữ liệu thuần ở `core/build.ts`: 4 con đường (kiếm, pháp, thể, linh), linh căn theo `seed`, thẻ thiên phú mỗi lần đột phá, tỷ lệ độ kiếp và đan dược. `Progress` kế thừa `Build`. Màn chọn nhân vật dùng khu `stage` (`world/areas/SelectStage.ts`). Trang phục ghép mảnh ở `entities/regalia.ts`; `CINCH` (`CharacterModels.ts`) thắt eo lúc nạp GLB.

### Hiệu ứng ngoài

`src/vendor/vfx` là mã của 00GameDevs (MIT, giữ `LICENSE`), không sửa tay. Dùng qua `spells.show(id, x, z, yaw)`, cấu hình ở `fx/Showpiece.ts`. Bộ gốc kèm PointLight, phải gỡ vì số đèn cố định.

## Tỷ thí qua mạng

`ui/DuelPanel` → `Game.openDuel` → `net/link.ts` (Firebase Realtime Database, đăng nhập ẩn danh, chỉ tải khi vào võ đài) → `game/Duel.ts` (điều phối) → `entities/RemoteFoe.ts` (người khác). Gói tin ở `net/wire.ts`, quyền ghi ở `database.rules.json`.

- **Người bị đánh phân xử.** Máy người đánh thấy trúng thì gửi `h`; máy kia áp đỡ, gạt, né của chính mình rồi trả `o`. Nhờ vậy gạt theo mắt nhìn vẫn chuẩn dù có độ trễ. Không máy nào được trừ máu người khác.
- Mọi hàm đọc gói tin phải chịu được dữ liệu rác và kẹp số. Vẫn có thể gian lận bằng cách tự sửa máu của mình, vì không có máy chủ chạy luật chơi.
- `Mirror.record()` bọc `startAttack`, `spells.*`, `spells.forms`, `vfx.ring`; `Mirror.wearRig()` bọc `rig.play`, `playFor`, `stop` và tự bọc lại khi `Player` đổi bộ xương (đổi nhân vật, mẫu tải muộn). Chiêu mới dùng các hàm này thì đối thủ tự thấy. Chiêu giữ lâu (`rune` không có thời hạn, `dome`) không truyền được, nên bị khóa ở `SKILLS` trong `Duel.ts`.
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
- **Đánh trúng khi tỷ thí** (số ở `PK`): trúng đòn không cho miễn thương mà đặt `Player.sore`, đòn tới trong lúc đó vẫn trúng nhưng còn `graze` và không khựng thêm. Nhát cận chiến lướt theo người đang khóa (`Player.cling`), chạy đuổi nhanh hơn `hunt`. Né, hồi sinh vẫn là `invuln`.
- **Trận có giờ:** luật thuần ở `core/bout.ts`, thẻ trận ở `pk/<phòng>/meta`. Chỉ chủ phòng (`meta.h`) ghi được; chủ phòng đi thì người ngồi chỗ nhỏ nhất nhận. Mọi máy tự tính giai đoạn từ thẻ và giờ máy chủ (`link.now()`), đừng dùng đồng hồ máy. Thể lệ chỉ đổi được giữa hai trận. Máy chủ chưa có luật mới thì `Duel.phase` là `free`, đánh không giờ như trước.
- `flags` trong gói trạng thái: `FLAG.out` (đứng ngoài xem), `FLAG.ready` (muốn đấu lại), từ bit `TAG_BIT` trở lên là số hiệu trận. Cờ mới phải nằm dưới `TAG_BIT`.
- **Kết giới:** `collision.ring` (bán kính 17) giữ người trong sân, `fx/ArenaWall.ts` vẽ. Đừng nới: mép sân từ 17,2 trở ra có chỗ sụp gần 6 m. Hình người khác đi qua `RemoteFoe.footing` nên không thấp hơn mặt đất.
- **Người xuất chiến:** `entities/fighter.ts`, khóa `than-kiem-luc.xuatchien`, tách khỏi nhân vật chính. Lúc vào và rời võ đài có quãng `duel` là null mà thân vẫn là người xuất chiến, nên `save()` còn xét `started`. Chỗ nào ghi bản lưu hoặc gửi sổ cũng phải xét cả hai.
- Đổi nhân vật là đổi `rig` tại chỗ (`Player`, `RemoteFoe.wear`). `Mirror.wearRig` kiểm lại mỗi khung; giữ tham chiếu `rig` cũ là đối thủ thôi thấy động tác.

## Nhiều người một khung

Tiên Thành, Bí Cảnh, động phủ dùng chung Firebase của võ đài, luật ở nhánh `town` và `cave` trong `database.rules.json`. Luật đã có trên máy chủ thật (26/12/2026); bản dev dùng máy giả lập.

- `game/Town.ts` + `net/town.ts`: tối đa 5 người một thành, thẻ tu sĩ, chat, chặn, báo xấu, mời tỷ thí và bí cảnh. Người rời đi vẫn để lại thân ngồi thiền (`Mirror.ts`).
- `game/Cave.ts` + `core/cave.ts`: tối đa 3 người. **Trưởng đội (`meta.h`) chạy AI của địch**, thành viên chỉ dựng theo gói tin và tự phân xử đỡ, gạt, né cho mình, rồi gửi sát thương về trưởng đội. Trưởng đội rời thì người khác nhận quái. `meta.n` đổi là cả đội đi lại từ đầu.
- `game/Estate.ts` + `areas/Homestead.ts` + `ui/HomePanel.ts`: động phủ dùng lại lớp `Town` với khu `home`. Không có mạng thì dùng nối kết giả `ALONE`. Sổ bằng hữu chỉ lưu trên máy (`than-kiem-luc.banbe`).
- Link mời: `?bicanh=mã`, `?nha=mã`. Mã động phủ có dạng `t` và 16 chữ số hex.

## Sổ tu sĩ (máy chủ giữ nhân vật)

- Mọi thay đổi tài sản đi qua hàm thuần `act(hero, action, now, strict)` trong `core/hero.ts`. Máy khách gọi `Player.do(a)`, `Ledger` (`net/realm.ts`) xếp hàng gửi, máy chủ (`server/realm.ts`) chạy lại đúng hàm đó và quyết định. **Không cộng đá, tu vi, đồ bằng đường khác.**
- `strict` là phía máy chủ: có giới hạn nhịp hạ địch, nhịp mở rương, và từ chối mật lệnh.
- Bản dev chạy máy chủ ngay trong Vite ở `/so`, dữ liệu ở `node_modules/.cache/so-tu-si`. Đường `/so/__chin` chỉ để kiểm thử: cho cây chín ngay.
- Bản build đọc `LIVE` trong `net/realm.ts`, đang trỏ tới Worker `than-kiem-luc-so-tu-si` (từ 26/12/2026). Để trống thì chơi ngoại tuyến. Sửa `server/` hoặc `core/hero.ts` (và những gì nó dùng) thì đưa cả hai lên: `npx wrangler deploy -c server/wrangler.jsonc` rồi mới tới hosting, vì máy chủ chạy lại cùng hàm `act`.
- Hạn mức miễn phí 100.000 lượt gọi mỗi ngày dùng chung cho cả tài khoản Cloudflare, có cả máy chủ của ReadBook. Đừng hạ `EVERY`, `IDLE` trong `net/realm.ts`.
- `core/items.ts`: sáu ô trang bị, nguyên liệu, đan, cây trồng, công trình, linh thú, pháp bảo. `core/tower.ts`: thẻ chúc phúc.

## Tông môn, đạo lữ, sư đồ

Luật và số liệu ở `core/ties.ts` (hàm thuần), máy chủ ở `server/social.ts`, giao diện ở `ui/SocialPanel.ts` (mục Đạo Hữu ở menu chính và bảng tạm dừng) và nút Ngỏ lời trên thẻ tu sĩ.

- Máy chủ giữ mọi quan hệ. `Hero.ties` chỉ là bản chép để `heroMods` và `tuSpeed` tính chỉ số; `Bonds.refresh` đối chiếu lại mỗi lần gọi.
- Việc quan hệ đi qua `/soc` (`Ledger.social`), làm ngay và cần mạng. Chỉ học kỹ năng tông môn là `act({ t: 'sart' })`.
- **Không bao giờ gọi `act()` trên sổ người khác**: nó dời `seen` và làm họ mất tu vi bế quan. Quà cho người khác bỏ vào `acc.gifts`, họ nhận ở lần đồng bộ của mình. `robbed` là ngoại lệ, đã được chừa.
- Mọi lần đọc sổ ở máy chủ qua `Realm.load`, vì sổ cũ thiếu mục mới. Trong `Bonds` xét đủ điều kiện rồi mới sửa, vì cuối lượt luôn ghi.
- Thân mật chỉ tăng khi cả hai máy cùng khai một bí cảnh trong 5 phút (`clear.w`, `Bonds.together`).
- Không cho rút quỹ tông môn và không cho tặng đá: sổ mới lập nhận được tối đa 5000 đá nên sẽ thành chỗ bơm đá.
- `CAVES.tinh` (Song Tu Cảnh) có `duo: true`: nằm trong `ALL_CAVE_IDS` nhưng không trong `CAVE_IDS`. Hai người dùng chung một mã phòng, `openCave({ how: 'pair' })` tự chọn người dẫn.
- Chat tông môn hỏi máy chủ 10 giây một lần, chỉ khi đang mở bảng và vừa thao tác trong 5 phút, để giữ hạn mức.
- `clear` và `kill` khai bậc cao hơn mức mình tới được thì được thưởng theo bậc cao nhất của mình, để đồ đệ đi cùng sư phụ vẫn có phần.

## Tranh hạng, chợ, bang chiến

Luật ở `core/rank.ts`, `core/market.ts`, `core/war.ts` (hàm thuần), máy chủ ở `server/rank.ts`, `server/market.ts`, `server/war.ts`, giao diện ở `ui/RankPanel.ts` và `ui/MarketPanel.ts`.

- Đấu trường: máy chủ ghép cặp và giữ điểm. Hai bên khai kết quả lệch nhau thì trận bỏ. Hai người chỉ gặp nhau tính điểm `samePair` trận mỗi ngày.
- Thiên Yêu: mỗi phòng đánh Boss của mình, máy chủ giữ máu chung và chặn khai quá `raidCap`.
- Chợ: hàng rời túi lúc rao, tiền về qua `post`. Sổ dưới một ngày tuổi chưa được buôn bán, giá nguyên liệu có sàn và trần, mỗi ngày có hạn mức. Đừng nới các chặn này: chúng chống bơm đá từ sổ mới.
- Thân yêu cầu gửi máy chủ đã có `id` và `key`, nên không đặt trường nào của lệnh trùng hai tên đó.
- Đăng nhập Google: `net/google.ts` và `server/google.ts` (tự kiểm chữ ký, không tin máy khách). Nút tự ẩn khi Firebase chưa bật.
- Đường chỉ có ở bản dev: `/so/__do` sửa thẳng sổ, `/so/__gio` vặn giờ máy chủ, `/so/__chin` cho cây chín.

## Cảm giác đánh

- Đỡ hoặc gạt xong bấm chuột trái là Phản Kiếm (`COUNTER`, `riposte`), không áp dụng khi tỷ thí.
- Vùng báo đòn vẽ bằng `VfxSystem` (`warnFan`, vòng, vệt), `EnemyFactory.begin` tự gọi cho mọi đòn cận chiến.
- Tiếng đánh thật ở `src/assets/sounds`, nguồn và giấy phép trong `NGUON.md`. Chưa tải xong thì dùng tiếng tổng hợp.
- Mỗi khu có `Tone` riêng (tương phản, màu vùng tối, màu vùng sáng).

## Va chạm

- Mọi dịch chuyển ngang phải qua `Actor.moveBy()`: chia nhỏ quãng đường, đẩy khỏi vật cản, giữ trong biên, bám mặt đất. **Không** gán thẳng `pos.x` hoặc `pos.z`.
- Vật cản tĩnh thêm bằng `addCircle` / `addBox`; kết giới Boss nằm trong `collision.dynamic`.

## Bản lưu

`localStorage`: `than-kiem-luc.save`. Tự lưu mỗi 10 giây, khi dọn xong trận, mua nâng cấp, đổi khu vực, tạm dừng, ẩn tab. "Tiếp Tục" đưa về đầu khu vực đã lưu. Trường `avatar` không bắt buộc: bản lưu cũ thiếu trường này dùng dung mạo mặc định. Mẫu dung mạo có sẵn khai báo ở `PRESETS` (`Avatar.ts`). Đổi cấu trúc `Progress` theo kiểu không tương thích thì tăng `version` và cập nhật `parseProgress`.

Thiết lập có hai trường không bắt buộc: `follow` (0 tắt, 1 vừa, 2 nhanh, thiếu là 1) và `flip` (đảo chiều nhìn lên xuống). Khóa riêng của võ đài: `than-kiem-luc.xuatchien` (người xuất chiến), `than-kiem-luc.thele` (thể lệ đã chọn).

## Mở rộng

**Kẻ địch mới**: thêm vào `EnemyKind` (`types.ts`), khai báo ở `ENEMIES` (`balance.ts`), ngoại hình ở `rigStyles.ts`, rồi đặt vào `spawns` của khu vực. Hành vi riêng thì kế thừa `Enemy` và nối vào `createEnemy`. Windup tối thiểu 0.4 giây, đòn `danger` tối thiểu 0.7 giây (test kiểm tra).

**Đòn mới**: thêm tư thế vào `clips.ts` (u: 0→1 windup, 1→2 active, 2→3 recovery) rồi tham chiếu qua `clip`.

**Tuyệt kỹ mới**: thêm `SkillId`, khai báo `SKILLS`, xử lý trong `SkillSystem`, biểu tượng ở `icons.ts`, phím ở `InputManager`.

**Biến chiêu mới**: thêm `MoveId`, khai báo `MOVES`, luật trong `pickMove`, xử lý trong `MoveSystem.start`, thêm vào danh sách trong `tools/harness/combat.mjs`.

**Màn mới kiểu hành trình hoặc bí cảnh**: thêm mặt bằng vào `SITES` (`core/sites.ts`), `Theme` trong `WildLands.ts`, rồi trỏ `site` tới.

**Khu vực mới**: viết `buildX(): Area` trong `world/areas/`, thêm `AreaId`, đăng ký ở `WorldBuilder`, đặt tên ở `AREA_NAMES`, nối `portalTo` từ khu trước, thêm vào danh sách trong `tests/world.test.ts` để được fuzz va chạm.
