# Trạng thái dự án

## 2026-11-30 — hoàn thành 01 Game Core

**Hiện tại: milestone 01 đã triển khai và kiểm chứng. Tiếp theo: 02 Playable, chưa bắt đầu.** Báo cáo 00 bên dưới giữ làm lịch sử nghiệm thu. Không đổi docs/GAMEPLAY.md, PRODUCT.md, ART.md, ARCHITECTURE.md, config/defaults.json hoặc Phaser 3.90.0; không thêm dependency và không sửa package-lock.

### Công việc hoàn thành

- Core TypeScript độc lập rendering: hai phe, snapshot target/initial, IDLE/RUNNING/PAUSED/FINISHED/STOPPED, build/break clamp, không timeout trận, winner theo thứ tự commit và một lần tăng wins.
- SQLite file-backed WAL/synchronous FULL, migrations version 1, constraints/unique indexes, settings/rules/rounds/event ledger/streak/pending context/stats/audit. Backend đọc state từ DB; mỗi unique event gói điểm/winner/stats/streak/dedup/ledger/revision trong một BEGIN IMMEDIATE transaction, không queue async không giới hạn.
- Dedup source+event ID; cumulative streak source/user/key, count lệch thứ tự/final lặp, quà pause/stop/finished và timestamp trước start không cộng bù. Thiếu key thì pending hoặc quarantine nếu không đủ tin cậy; pending đi qua pause/round boundary không được đoán. Timestamp UTC chuẩn hóa millisecond tránh so sánh ISO khác precision sai.
- Auto-next lưu deadline, kiểm tra bằng tick riêng (100 ms trên server), phục hồi round FINISHED quá hạn trước khi listen. Target/initial mới chỉ dùng trận kế; tắt autoNext/stop/reset hủy deadline. RUNNING không có giới hạn thời gian.
- API gameplay settings, rule CRUD/bật-tắt/order/archive, restore có xác nhận, reset có xác nhận và audit, lịch sử/events phân trang, config export/import atomic. Mặc định 10 rule (5/phe), số rule động; đã test import 200 rule, không khóa số lượng vào 10. Chỉ chọn effect/sound key có trong defaults hiện có.
- Mock provider seed/ID riêng, ép source=mock, không cho client giả source live/coin. Mock/tikfinity có gift stats và wins riêng, không cộng vào một nhóm thật. Không connector/live call; chọn mode tikfinity chỉ lưu cấu hình và chặn mock. Coin/revenue không suy đoán; chưa có tính doanh thu ước lượng.
- Giữ guard localhost/Origin/Host/WS Bootstrap; thêm JSON boundary, payload 16 KiB (config import 1 MiB), HTTP connection cap 128, query paging max 100. WS vẫn bootstrap status read-only; game WS/overlay score sync thuộc 02.
- Skeleton chỉ sửa hai câu trạng thái SQLite/Core cho đúng hiện trạng; không thêm UI điều khiển, art, animation hay camera. Browser QA 01 dùng DB memory, giữ nguyên 8 ảnh nghiệm thu 00.

### File đã tạo

- `apps/server/src/core/round.ts`, `core/engine.ts`, `core/errors.ts`.
- `apps/server/src/db/migrations.ts`, `db/store.ts`, `providers/mock.ts`, `api/core.ts`.
- `tests/unit/core.test.ts`, `engine.test.ts`, `store.test.ts`, `mock.test.ts`; `tests/integration/core-api.test.ts`.
- `docs/CORE-IMPLEMENTATION.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/qa/01-core/README.md` và 8 ảnh dev/production admin/game/overlay 1080×1920/390×693.

File đã sửa: `packages/shared/src/index.ts`, `apps/server/src/server.ts`, `apps/server/src/index.ts`, `apps/web/src/pages/AdminPage.tsx` (text), `tests/unit/server.test.ts`, `tests/e2e/bootstrap.spec.ts` (thư mục ảnh), `playwright.config.ts` (DB memory cho QA), `package.json` (thêm nhóm unit/integration), `README.md`, `BAT_DAU.md`, `docs/STATUS.md`, `docs/PLAN.md`, `docs/SOURCES.md`.

Output local không commit: dist/node_modules có sẵn; DB QA riêng `data/qa/01-shutdown.sqlite`, backup/WAL/SHM, fixture DB tạm trong temp. Tất cả là dữ liệu synthetic; không có token/cookie/live/PII thật. Không xóa/reset Git hoặc DB; không init Git vì workspace vẫn chưa có repository.

### Kiểm thử thực tế

Môi trường giữ Node v24.12.0, npm.cmd 11.6.2, Windows x64, SQLite 3.50.4 và dependency đã khóa từ 00.

| Lệnh / kiểm tra | Kết quả cuối |
| --- | --- |
| TDD: `node --test tests/unit/core.test.ts`, store/engine/mock và integration tương ứng | Đã quan sát RED trước code; GREEN sau triển khai. Test bug keyless pause và timestamp precision có RED→GREEN riêng |
| `npm.cmd run lint` | Exit 0, không lỗi/warning lint |
| `npm.cmd run typecheck` | Exit 0, strict shared/server/web/tests/config tools |
| `npm.cmd test` | Exit 0, **30/30**: 28 unit/smoke (tính cả parent/subtests), 2 integration; không skipped/cancelled |
| `npm.cmd run test:integration` | Exit 0, **2/2**, HTTP/socket/DB thật |
| `npm.cmd run build` | Exit 0; shared/server/web, giữ Phaser 3.90.0 |
| `npm.cmd run test:e2e` | Exit 0, **1/1** Edge production, tự build/start/teardown, DB memory |
| `$env:QA_DEV='1'; npm.cmd run test:e2e` | Exit 0, **1/1** Edge dev/HMR, tự teardown |
| QA dev file DB + local HTTP mock, dừng cưỡng bức đúng cây tiến trình QA, mở lại `startServer` trên cùng DB, `close()` và đọc backup | Phục hồi RUNNING, Messi=10/Ronaldo=0, revision=3; backup đọc được, PRAGMA integrity_check=ok |

Coverage hành vi: build 1/10/100/10.000, **10.000 unique event xây riêng lẻ**, break quá số gạch, 100 HTTP gifts đồng thời chia hai phe rồi replay 100, hai winner candidate đồng thời chỉ có một win, no timeout sau clock +1 năm, combo 1/2/5/5 và 5/2/7/7, user/key/source isolation, unknown/disabled/archive, pause/stop/finish-window/round boundary, timestamp không fraction và nhiều chữ số fraction, reset/restore confirmation, auto-next fake clock đúng ranh giới + timer server thật, import 200 rule và invalid import rollback, source/coin spoof rejection, restart settings/rules/round/streak/dedup/wins, SQLite failed-ledger trigger rollback cả score/winner/streak/stats/revision, migration idempotence/WAL/backup/integrity và unique enabled gift mapping.

Browser chỉ kiểm tra skeleton/admin status, navigation, một canvas/WebGL/Phaser3.90.0, tỷ lệ và không overflow ở 1080×1920/390×693, không warning/error browser console và không request ngoài local. Đã mở ảnh QA kiểm tra. Không suy ra overlay đã sync core hoặc đạt visual gate.

### Lỗi đã phát hiện và sửa

- Keyless final đáng tin ban đầu bị giữ nhầm trạng thái quarantine; điều chỉnh cho đi qua các guard bình thường rồi mới tính.
- Pending keyless đi qua pause/round có thể cộng toàn count: thêm pending context bảo thủ/blocked và test regression, không suy đoán streak identity.
- Review độc lập tìm lỗi ISO string precision (`...00Z` lọt vào round start `...00.500Z`): normalize timestamp ở shared boundary; test RED→GREEN cho cả event thường và keyless pending. Không còn Critical/Important được review ghi nhận sau bản sửa.
- Import JSON 200 rules vượt limit 16 KiB: tách hạn mức import 1 MiB, giữ 16 KiB cho event/settings/rule mutations, test cả import hợp lệ và quá 1 MiB.
- Typecheck bắt seed bị suy luận thành UUID template type: khai báo options seed là string. Lint bắt type-only import, regex control character, error handler arity: sửa bằng import type, character-code validation và giữ 4 tham số Express error handler. Không hạ rule lint/strict hoặc bỏ test.

### Giới hạn và bước tiếp theo

- Chỉ 00/01. Chưa có official UI, animation, camera đôi, game WS snapshot/reconnect hoặc connector TikFinity/OBS/LIVE thật; các payload live trong unit test là fixture nội bộ, không phải bằng chứng feed thật.
- History được phân trang, ledger/dedup giữ bền vững; chưa bật policy tự xóa retention vì chưa chốt thời hạn. Không tự thêm giá trị retention rồi xóa dữ liệu. Hiện không có 30 phút soak hoặc benchmark FPS/core throughput chính thức.
- SQLite ExperimentalWarning và bundle Phaser ~1.20 MB minified/319 KB gzip vẫn như 00; không che warning. NO_COLOR/FORCE_COLOR warning chỉ ở runner terminal.
- Integration đã kiểm chứng shutdown `server.close()` tạo backup. PTY của công cụ không chuyển được Ctrl+C thành Windows console signal trong lần QA thủ công; đã dọn đúng cây tiến trình QA, không coi đó là kiểm chứng Ctrl+C tương tác. Kill cưỡng bức không đảm bảo chạy backup hook; khả năng phục hồi SQLite sau forced stop đã được kiểm tra riêng.

**Blocker milestone 01: không còn.** Bước tiếp theo khi được yêu cầu: `prompts/02-PLAYABLE.md`, nối admin/WS/renderer vào core và giữ backend là nguồn state duy nhất. Hướng dẫn chạy/mock/API trong README và docs/API.md.

## 2026-11-30 — hoàn thành 00 Bootstrap

Thực hiện `prompts/00-BOOTSTRAP.md`; chỉ milestone 00. Mốc tiếp theo: **01 Core, chưa bắt đầu**. Không thay đổi luật/gameplay/art hoặc `config/defaults.json`. Chưa có runtime asset tách lớp, animation code, camera hai phe hoặc phiên TikFinity/OBS thật.

### Đã làm

- npm workspaces `apps/server`, `apps/web`, `packages/shared`; scripts dev/build/start/typecheck/lint/test/test:e2e và check:env, TypeScript strict, npm lockfile, engine Node 24/npm 11. Dependency lifecycle scripts tắt bằng .npmrc.
- Server Express chỉ listen `127.0.0.1:3001`; Host/Origin/remote-address guards, API `/api/status`, WS `/ws` read-only, payload tối đa 16 KiB, tối đa 32 WS clients, không có queue sự kiện nghiệp vụ. API chưa triển khai trả 404; không có mutation/game engine/provider chạy ngầm.
- SQLite bundled Node được probe bằng truy vấn thật trên `:memory:` rồi đóng; chưa tạo file DB/tables/migrations của milestone 01.
- Shared Zod schemas/types cho defaults, rule, team, round status và bootstrap HTTP/WS status; đọc/validate config gốc khi server khởi động. Không tự gán gift ID.
- React skeleton `/admin`, Phaser 3.90.0 skeleton `/game` và `/overlay`, canvas 1080×1920 giữ tỷ lệ. Không import references vào runtime, không dữ liệu người xem/quà giả, không âm thanh hoặc animation.
- Một server phục vụ Vite + HMR ở dev và static build ở production. Cleanup khi dừng server; README Windows và BAT_DAU cập nhật.

### File đã tạo

- Root: `package.json`, `package-lock.json`, `.npmrc`, `.node-version`, `tsconfig.base.json`, `tsconfig.tools.json`, `eslint.config.mjs`, `playwright.config.ts`.
- `apps/server/`: `package.json`, `tsconfig.json`, `src/server.ts`, `src/index.ts`.
- `apps/web/`: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/styles.css`, `src/game/BootstrapScene.ts`, `src/pages/AdminPage.tsx`, `src/pages/GamePage.tsx`.
- `packages/shared/`: `package.json`, `tsconfig.json`, `src/index.ts`.
- Tests/scripts: `tests/unit/shared.test.ts`, `tests/unit/server.test.ts`, `tests/e2e/bootstrap.spec.ts`, `scripts/check-environment.mjs`.
- QA: `docs/qa/00-bootstrap/README.md` và 8 PNG: `dev-admin`, `dev-game`, `dev-overlay-1080x1920`, `dev-overlay-390x693`, cùng 4 ảnh tiền tố `production-` tương ứng.
- Output local được ignore: node_modules và dist trong từng workspace. Không có .env/DB/token được tạo. Thư mục chưa có Git repository, không init/reset/commit.

File tài liệu đã sửa: `README.md`, `BAT_DAU.md`, `docs/STATUS.md`, `docs/PLAN.md`, `docs/SOURCES.md`. Các tài liệu nguồn luật/thiết kế, prompts, config và references giữ nguyên.

### Phiên bản thực tế

Windows win32 x64, Node **24.12.0**, npm.cmd **11.6.2**, Git **2.51.0.windows.2**, SQLite bundled **3.50.4**. Phaser **3.90.0**, React/React DOM **19.3.1**, Vite **8.4.0**, plugin React **6.3.0**, Express **5.3.0**, ws **8.23.1**, Zod **4.6.7**, TypeScript **5.9.3**, ESLint **10.16.0**, typescript-eslint **8.74.0**, Playwright **1.65.1**. Types và license chi tiết trong SOURCES/package-lock. `phaser-core` đã kiểm tra hỗ trợ giữ 3.90; không dùng API renderer Phaser 4.

### Lệnh và kết quả thực tế

| Lệnh | Kết quả |
| --- | --- |
| `node --version`, `npm.cmd --version`, `git --version` | Các phiên bản trên; npm.ps1 bị ExecutionPolicy chặn, npm.cmd chạy được |
| `npm.cmd install ... --ignore-scripts` | Cài dependency + workspace links và khóa package-lock; không chạy lifecycle scripts |
| `npm.cmd ci --ignore-scripts --no-fund --no-audit --prefer-offline` | Exit 0, cài lại 204 packages từ lockfile |
| `npm.cmd ls --depth=0` | Exit 0, không missing/invalid peer dependencies |
| `npm.cmd run check:env` | Exit 0, Node24/win32/x64/SQLite3.50.4/Phaser3.90.0 |
| `npm.cmd run lint` | Exit 0, không lỗi/warning lint |
| `npm.cmd run typecheck` | Exit 0, shared/server/web cùng tests/config tools strict |
| `npm.cmd test` | Exit 0, **8/8** (gồm test cha và 5 HTTP/WS subtests + 2 schema tests) |
| `npm.cmd run build` | Exit 0, build shared/server/web; còn warning bundle Phaser lớn |
| `npm.cmd run test:e2e` | Exit 0, **1/1**, production qua `npm start`; Edge/WebGL, ba route, 1080×1920 và 390×693, không lỗi/warning browser console, không request ngoài local |
| `$env:QA_DEV='1'; npm.cmd run test:e2e` | Exit 0, **1/1**, cùng smoke trên `npm run dev`, HMR kết nối và server ổn định |
| `npm.cmd audit --omit=dev --json` | Exit 0, 0 advisory của runtime dependency tại thời điểm kiểm tra; không phải audit toàn bộ toolchain |

Smoke test mở socket thật: xác nhận listen address `127.0.0.1`, truy vấn SQLite thật, từ chối Host/Origin ngoài local và Origin null, mutations thiếu Origin, WS thiếu/sai Origin/Host, path sai, lệnh client và payload vượt 16 KiB. Browser test tự khởi động/tắt server, kiểm tra canvas duy nhất/Phaser version/WebGL/tỷ lệ/overflow và điều hướng. Đã mở ảnh QA để kiểm tra render; chỉ nghiệm thu skeleton, **chưa đạt visual gate mốc 03**.

### Lỗi phát hiện và cách xử lý

- `tsx` không chạy trong sandbox (`uv_os_get_passwd ENOMEM`): bỏ dependency này, dùng type stripping của Node 24; TS chỉ dùng cú pháp erasable, import .ts được tsc rewrite sang .js khi build.
- ESLint 9 được npm báo hết hỗ trợ: chọn ESLint 10 tương thích typescript-eslint; không chọn TypeScript 7 latest vì ngoài peer range. ESLint bắt thiếu import URL trong script môi trường; đã thêm `node:url`, rerun lint đạt.
- Playwright production lần đầu assertions đạt nhưng teardown bị sandbox Windows chặn quản lý cây tiến trình; đã xác minh và dừng đúng server QA do phiên đó tạo. Các lần E2E cuối chạy bằng quyền công cụ cho phép teardown, tự thoát exit 0, không để server cũ giữ cổng.
- Dev test lần đầu không chạy vì cổng QA cũ còn giữ; sau đó phát hiện Node watch theo dependency Vite/cache gây restart và ERR_CONNECTION_REFUSED. Giới hạn watch vào source server, shared/dist và config; dev E2E chạy lại đạt.
- Vite 8 cảnh báo `server.hmr.server` deprecated: đổi sang `server.ws.server` theo typings cài thực tế; dev E2E không còn cảnh báo này.
- Review độc lập read-only theo Superpowers: không phát hiện Critical/Important. Minor về shared không tự compile khi sửa src đã ghi cách restart dev trong README; không thêm watcher phụ ở bootstrap.

### Cảnh báo và giới hạn còn lại

- `node:sqlite` trên Node 24.12.0 phát ExperimentalWarning thật; không tắt/che warning.
- Phaser lazy chunk 1,195.90 kB minified / 319.21 kB gzip, Vite báo vượt 500 kB. Không nâng ngưỡng để che warning hoặc tối ưu engine ngoài scope.
- Terminal QA có warning NO_COLOR/FORCE_COLOR do môi trường runner; browser console không có warning/error. Không phải lỗi runtime game.
- Chưa test FPS/soak, SQLite persistence, luật/dedup, camera/animation, CRUD/mocks, reconnect state, TikFinity, OBS hay LIVE thật. Chưa sản xuất asset/audio, chưa đạt art acceptance.

**Blocker mốc 00: không còn.** Bước tiếp theo khi có yêu cầu: thực hiện `prompts/01-CORE.md`, giữ backend là nguồn trạng thái duy nhất; chưa triển khai mốc đó trong phiên này.
