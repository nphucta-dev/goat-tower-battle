# Nguồn tham khảo

## 03D — 2026-12-02

Owner cung cấp tower-angle-reference.png (nội dungSVG, đã đọc/render qua Edge) và tower-effects-reference.mp4 (HEVC19,957s, đã decode bằng FFmpeg). Frame/crop và phân tích ở docs/qa/03d-polish/README.md. Chỉ học hình học và chuyển động, không lấy pixel/nhân vật/UI/màu/layout của video vào runtime; quyền thương mại/phân phối reference chưa xác minh. Không thay đổi sáu PNG03A, đã kiểm hash khớp manifest, kể cả hai chibi.

GlassTextures.ts là source mới tạo texture Canvas2D bằng gradient/refraction/bevel theo projection xác định, không chỉnh bitmap cũ hoặc tải asset ngoài. TowerEnergy.ts vẽ đường điện/beam/ring/pulse/trail trên Graphics pool có sẵn. Manifest assets/03d ghi kích thước, pivot, alpha, lifecycle và quyền chưa xác minh của reference/asset cũ; không tự nhận nghiệm thu thương mại. QA video do canvas.captureStream/MediaRecorder tạo, clip audio dùng WebAudio destination, không microphone.

Skill dùng: router, phaser-core3.90, create-game-assets, performance-optimization (nguồn/hash/Apache-2.0 ghi ở các mục trước), Impeccable local polish/craft-floor (không có binary context cục bộ, dùng tài liệu dự án; không tải binary mới), Superpowers/TDD/systematic-debugging/verification/requesting-code-review như các mục trước. Review độc lập chỉ đọc. Không thêm dependency, đổi engine hoặc phân phối nội dung skill.

## Các nguồn đã ghi ở milestone trước
- UI/animation: ảnh do người dùng cung cấp và ảnh AI từ cuộc trao đổi; reference only, không phải asset tách lớp. Không suy diễn quyền thương mại hình ảnh cầu thủ/logo.
- Kiến trúc tham khảo: https://github.com/mashupsolution/tu-tien-online ; không thấy license cấp repo khi phân tích trước đó, không sao chép code hay art.
- GameDev skills tùy chọn: https://github.com/gamedev-skills/awesome-gamedev-agent-skills ; kiểm tra upstream license, skill content, pinned revision và tương thích Phaser 3 trước khi cài; chỉ chọn skill cần thiết (phaser-core nếu phù hợp, create-game-assets, performance-optimization, audio-design). Không bắt buộc skill để bootstrap. Không dùng skill Phaser 4 cho API Phaser 3.
- Codex: https://developers.openai.com/learn/codex ; https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex
- TikFinity: https://tikfinity.zerody.one/tiktok/dapi ; https://tikfinity.zerody.one/ ; local event WebSocket ws://localhost:21213/.
- Phaser: https://docs.phaser.io/ ; React: https://react.dev/ ; Node: https://nodejs.org/ ; Playwright: https://playwright.dev/ ; OBS: https://obsproject.com/ . Verify docs matching installed versions.

## Bootstrap 00 — 2026-11-30

Dependency lấy từ npm registry chính thức, khóa phiên bản bằng package-lock.json. Không chạy create-project hay tải/chạy script bên ngoài; `.npmrc` tắt dependency lifecycle scripts. License dưới đây đọc từ package metadata đã cài; license đầy đủ đi kèm trong node_modules. SQLite dùng bản bundled Node, không thêm native SQLite npm package.

| Dependency | Phiên bản | License |
| --- | --- | --- |
| phaser | 3.90.0 | MIT |
| react / react-dom | 19.3.1 | MIT |
| vite | 8.4.0 | MIT |
| @vitejs/plugin-react | 6.3.0 | MIT |
| express | 5.3.0 | MIT |
| ws | 8.23.1 | MIT |
| zod | 4.6.7 | MIT |
| typescript | 5.9.3 | Apache-2.0 |
| eslint / @eslint/js | 10.16.0 / 10.0.1 | MIT |
| typescript-eslint | 8.74.0 | MIT |
| @playwright/test | 1.65.1 | Apache-2.0 |
| @types/node / express / ws / react / react-dom | 24.19.4 / 5.0.6 / 8.18.2 / 19.3.3 / 19.3.0 | MIT |

Skill đã dùng:

- `.agents/skills/router`, `.agents/skills/phaser-core`: nguồn/revision/hash giữ nguyên trong `skills-lock.json`, upstream commit `c6ca6c41c839b68319ffc08430b99ab768debc32`. [LICENSE upstream tại revision này](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/c6ca6c41c839b68319ffc08430b99ab768debc32/LICENSE) là Apache-2.0. `phaser-core` mặc định hướng tới Phaser 4 nhưng nêu rõ hỗ trợ giữ 3.90; chỉ dùng lifecycle/config tương thích Phaser 3 và đối chiếu [source v3.90.0](https://github.com/phaserjs/phaser/tree/v3.90.0). Không nâng engine.
- Superpowers: `using-superpowers`, `verification-before-completion`, `systematic-debugging`, `requesting-code-review`; skill cục bộ, tham chiếu [obra/superpowers](https://github.com/obra/superpowers). License MIT được kiểm tra ở cache Superpowers 7.0.2. Dùng kiểm chứng, truy nguyên lỗi watch/teardown và review bootstrap; không áp dụng workflow worktree/commit vì thư mục chưa có Git repository.
- Ponytail 5.3.3: skill cache `ponytail/ponytail`, MIT (DietrichGebert, 2026); ưu tiên standard library và phạm vi 00. Không đưa skill vào bundle runtime.
- `browser-testing-with-devtools`: hướng dẫn cục bộ, không có DevTools MCP trong phiên; browser QA thực hiện bằng Playwright/Edge profile tạm. Chưa xác minh license riêng của bản skill cục bộ, không phân phối thêm nội dung skill.
- `create-game-assets`, `performance-optimization`, `audio-design`, Impeccable: chưa dùng ở bootstrap vì chưa sản xuất art/audio hoặc tối ưu gameplay. Không đọc thêm nội dung các skill này.

API được đối chiếu với [Node 24.12.0 SQLite](https://nodejs.org/download/release/v24.12.0/docs/api/sqlite.html), [Vite guide](https://vite.dev/guide/) và typings Vite 8.4.0 đã cài (`server.ws.server`). TypeScript 5.9.3 nằm trong peer range `<6.1.0` của typescript-eslint đã chọn; không lấy TypeScript 7 latest ngoài range.

Không thêm asset bên ngoài. Frame/chữ placeholder là code mới của dự án, font hệ thống Segoe UI/Arial không được đóng gói. Bốn ảnh references giữ nguyên, không được import hoặc phục vụ làm game runtime. Ảnh QA tự chụp skeleton local, không có dữ liệu cá nhân/live.

## Game Core 01 — 2026-11-30

Không cài dependency/skill mới, không đổi package-lock hoặc phiên bản engine. Core/store/provider/API/tests là code mới trong dự án, dùng Zod qua shared và `node:sqlite` bundled Node. SQLite DatabaseSync, transaction/PRAGMA, prepared statements và backup đối chiếu [Node 24.12.0 SQLite API](https://nodejs.org/download/release/v24.12.0/docs/api/sqlite.html); không lấy code từ repo game tham chiếu.

Skill dùng: Superpowers `test-driven-development` (cache 7.0.2, MIT), `systematic-debugging`, `verification-before-completion`, `requesting-code-review` (review độc lập read-only) và Ponytail 5.3.3 (MIT), cùng guide TDD cục bộ `C:/Users/ASUS/.agents/skills/test-driven-development/SKILL.md` (chưa xác minh license riêng, không phân phối thêm nội dung). Nguồn/quyền các bộ skill đã ghi tại mục 00. Không dùng skill đồ họa/âm thanh, không tạo art hoặc nhập asset mới. Fixture source=tikfinity trong unit test được tạo synthetic nội bộ, không lấy từ tài khoản hoặc feed thật.

## Playable 02 — 2026-11-30

Không thêm dependency hoặc asset bên ngoài. Placeholder chibi/background/glass là geometry/text do source mới tạo; không sao chép code/art từ repo tham chiếu, không dùng approved-ui làm runtime. QA WebM được quay local bằng canvas.captureStream/MediaRecorder của Edge, không có dữ liệu live/cá nhân.

Skills: phaser-core và performance-optimization trong .agents/skills (upstream/hash/license Apache-2.0 ghi trong lock và mục00); Superpowers TDD/debug/verification, dispatching-parallel-agents cho dashboard/renderer độc lập và review read-only (MIT); Impeccable cục bộ cho Operate/craft-floor (không phân phối nội dung skill, license riêng bản local chưa xác minh). Không dùng skill/audio hoặc sản xuất official art. Tỷ lệ115VNĐ/xu là yêu cầu được chủ dự án xác minh trong prompt02, không suy ra từ tên quà/coin giả hoặc nguồn bên ngoài.

## 03A — 2026-11-30, partial / chưa được duyệt

Bốn PNG mới do built-in image_gen tạo theo brief owner; `approved-ui.png` chỉ làm tham chiếu style cho nền/HUD, không làm runtime composite. Glass/pedestal là asset nguyên khối mới, achromatic để tint hai phe. Raw sources, full prompts và generation filenames ở references/generated-03a; manifest/hashes/alpha/sizes ở apps/web/public/assets/03a/manifest.json. Normalization chỉ crop/resize; raw source giữ nguyên metadata, không coi derivative còn giữ chữ ký C2PA hợp lệ của original.

**Quyền sử dụng chưa được xác minh:** không đảm bảo quyền thương mại với reference, likeness/logo hoặc output AI. Asset hiện chờ owner review. Hai request chibi public figures bị tool từ chối, không có character asset được ship; owner cần cung cấp PNG và nguồn/quyền. Không lấy code/art từ repo khác; không dùng emoji hoặc khối hình học làm nhân vật chính thức.

Skills đã dùng: create-game-assets/phaser-core local, source/revision/hash và Apache-2.0 trong skills-lock và mục00; system imagegen theo built-in mode; Impeccable local context/craft-floor theo art direction đã chốt. Không cài skill hoặc dependency mới; Pillow12.2.0 đã có trong môi trường dùng cho QA và normalize deterministic, không dùng để vẽ nhân vật/thay thế tool bị chặn. Không tạo âm thanh/animation nâng cao.

## 03A — bổ sung nhân vật và sửa tiếp xúc bệ, 2026-11-30

Chủ dự án cung cấp trực tiếp `apps/web/public/assets/03a/messi-chibi.png` và `ronaldo-chibi.png`. Cả hai PNG RGBA 1086×1448 có alpha thật; source bytes được giữ nguyên, không crop/vẽ lại/lật ảnh. Runtime chỉ thu nhỏ đồng nhất hai trục; Messi nhìn phải, Ronaldo nhìn trái ngay trong ảnh gốc. SHA256, alpha, kích thước, nguồn owner-supplied và ghi chú chất lượng được lưu trong manifest. Chưa có thông tin tác giả/công cụ tạo hoặc giấy phép; quyền likeness/logo/thương mại **chưa được xác minh độc lập**. Các ảnh generated của đợt trước và approved-ui không bị thay đổi.

Đợt này dùng create-game-assets/phaser-core cho QA và tích hợp Phaser 3.90.0; systematic-debugging, TDD, verification-before-completion và requesting-code-review cục bộ cho lỗi tiếp xúc và review read-only. Nguồn/quyền skill xem các mục trước; không đóng gói nội dung skill vào game. Không tạo ảnh mới bằng imagegen, không thêm dependency. Contact sheet là ảnh kiểm tra QA bằng script Pillow có sẵn, không phải sửa asset nhân vật.

## 03B — 2026-11-30

Chủ dự án nghiệm thu **bố cục 03A**, không xác nhận quyền thương mại. Sáu PNG runtime (kể cả hai chibi owner cung cấp) giữ nguyên SHA256. Kính được trình diễn với alpha/tint và contour phản chiếu bằng Phaser Graphics; không sửa bitmap nhân vật/nền.

Texture phụ shard/spark/confetti/cup là vector tự dựng trong `BattleEffects.makeTextures`, bake qua API Phaser 3.90.0 vào texture nhỏ runtime; không tải ảnh/code từ repo khác, không dùng emoji. Cúp dùng màu vàng và các mảng highlight, không dùng gradient WebGL khi bake bằng Canvas. Đây là đồ họa hiệu ứng mới của source dự án, không tự suy ra quyền likeness/logo của các PNG từ nó. Thông tin asset cũ trong manifest và mục03A vẫn giữ trạng thái quyền chưa xác minh.

Skills dùng: phaser-core và performance-optimization tại `.agents/skills` (nguồn/hash/Apache-2.0 đã ghi ở mục00), TDD/systematic-debugging/verification-before-completion/requesting-code-review cục bộ (nguồn/license xem các mục trước). Review độc lập chỉ đọc source/ảnh; không phân phối nội dung skill. API lifecycle/TweenManager/cameraFilter/Graphics bake được đối chiếu typings và source Phaser đã cài. Không cài dependency, không đổi lockfile/engine. Video WebM quay canvas local bằng MediaRecorder trong Edge; frame PNG trích từ WebM bằng video/canvas của browser, có nén video, không phải ảnh asset mới hoặc dữ liệu live.

## 03C — Audio và UI

Audio được tự tổng hợp trong apps/web/src/audio.ts bằng sine partial, noise seed cố định và envelope decay; không tải/copy sample hoặc nhạc ngoài. Sáu soundKey: build_single/build_combo/build_super/break_small/break_large/victory. Source mới của dự án, không có giấy phép asset bên thứ ba cần suy đoán; không thay đổi tình trạng quyền likeness/logo của PNG đã có. Video gameplay-with-audio.webm ghi canvas + MediaStreamAudioDestinationNode, không ghi microphone/hệ thống hoặc dữ liệu live.

Skill audio-design trong .agents/skills (nguồn/hash/license Apache-2.0 theo skills-lock và mục00) dùng cho bus/gain/headroom/concurrency. Không đóng gói skill vào runtime, không cài dependency. Web Audio/Web Locks dùng API browser có sẵn. Chưa đo LUFS/true peak hay thử OBS thật; quyền hình ảnh thương mại vẫn chưa xác minh độc lập.

## 04 — TikFinity, 2026-12-01

- [TikFinity Event API chính thức](https://tikfinity.zerody.one/de/tiktok/dapi) công bố endpoint ws://localhost:21213/ và envelope event/data, dẫn payload tới TikTok-Live-Connector. [Trang English](https://tikfinity.zerody.one/tiktok/dapi) phụ thuộc client rendering trong lần kiểm tra này. Không chạy script tải về hoặc dùng dịch vụ ngoài để nhận quà.
- [README SDK tag v1.1.9](https://github.com/zerodytrash/TikTok-Live-Connector/blob/v1.1.9/README.md) mô tả legacy flat gift fields/groupId/repeatCount/repeatEnd. Dùng làm tham chiếu schema, không copy code hoặc cài SDK. Nhánh SDK hiện tại có thay đổi cấu trúc, không dùng ngầm thay profile. **Không có bằng chứng TikFinity1.7.0 dùng SDKv1.1.9**, không dùng số phiên bản SDK làm số phiên bản app.
- Owner xác nhận Desktop1.7.0 qua hội thoại. Không tìm thấy listener/process để kiểm chứng app trong môi trường QA và không có raw payload sanitized của phiên bản này. Chưa xác nhận diamondCount là xu mỗi quà trong1.7.0: mặc định trustCoins=false, không tự tính doanh thu. Đọc tài liệu không được coi là TikTok LIVE đã test.
- `tests/fixtures/tikfinity.ts` và `scripts/mock-tikfinity.mjs` là dữ liệu synthetic tự viết (marker fixture:true, ID99000001 và người gửi fixture), **không phải tên/ID quà thật đã xác minh**. Chỉ dùng DB memory và thu nhập null. Không nhập quà giả vào productionDB. Không lưu/tải tài khoản, cookie, token, avatar hoặc chat TikTok.
- Không thêm dependency, không đổi package-lock/Phaser3.90.0 hoặc PNG/audio assets. Sửa provider/API/dashboard và điều phối audio hiện có bằng source mới. Skill TDD/systematic-debugging/verification-before-completion/requesting-code-review cục bộ, cùng phaser-core3.90; nguồn/quyền skill xem các mục trên. Reviewer độc lập chỉ đọc source/test; không commit/push hoặc phân phối nội dung skill. Quyền thương mại của asset cũ vẫn chưa được xác minh.
