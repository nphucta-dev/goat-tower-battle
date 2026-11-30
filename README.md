# GOAT Tower Battle V1.0

03C: game/overlay dùng tiếng Anh, admin tiếng Việt; HUD co font theo điểm, sáu SFX tự tổng hợp. Chạy như dưới, mở `/overlay` tại **127.0.0.1:3001**, bấm **ENABLE AUDIO** trong tab muốn phát. Chỉ một tab cùng origin/profile có quyền phát; đóng tab đó hoặc rời trang để nhả quyền. Không bật đồng thời Edge preview và OBS/profile khác. Dashboard có Master/SFX/Mute, victory toggle, nghe thử và lưu SQLite. Preview admin cần dừng bằng nút Dừng nghe thử để nhả quyền. QA mới: [03c-final](docs/qa/03c-final/README.md). Chưa nghiệm thu nghe/nhìn trên OBS thật; không triển khai TikFinity.

Nền tảng 03B: bố cục 03A đã được chủ dự án nghiệm thu; renderer có xây/combo/siêu xây, phá kính và cúp/confetti. Dashboard CRUD/mock, WebSocket snapshot và presentation sau commit, hai camera độc lập. Chưa triển khai connector thật; quyền thương mại asset chưa xác minh. Xem [STATUS](docs/STATUS.md), [PLAN](docs/PLAN.md), [API](docs/API.md) và [Database](docs/DATABASE.md).

## Chạy trên Windows

Cài Node.js **24.x** và npm **11.x**. Môi trường đã kiểm chứng: Node 24.12.0, npm 11.6.2, Windows x64. Dùng PowerShell:

```powershell
cd D:\goat-tower-battle
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run check:env
npm.cmd run dev
```

`npm.cmd` chạy được khi ExecutionPolicy chặn `npm.ps1`; không cần thay đổi chính sách toàn máy. `.npmrc` bật engine-strict, save-exact và tắt lifecycle scripts của dependency; bộ dependency này đã build/test với cấu hình đó. `npm ci` cài đúng `package-lock.json`.

Mở các địa chỉ sau, cùng dùng một cổng:

| URL | Nội dung hiện tại |
| --- | --- |
| http://127.0.0.1:3001/admin | Dashboard điều khiển, cấu hình, mapping, mock và lịch sử |
| http://127.0.0.1:3001/game | Phaser 3.90.0, canvas 1080×1920, điều hướng |
| http://127.0.0.1:3001/overlay | Canvas giữ tỷ lệ 9:16, không điều hướng |
| http://127.0.0.1:3001/api/status | JSON kiểm tra runtime, milestone 03B, providerConnected=false |
| http://127.0.0.1:3001/api/state | State/round/wins/revision do server quyết định |

Server chỉ bind `127.0.0.1`; không mở cho LAN. `localhost:3001` được chấp nhận trong Host/Origin, nhưng dùng `127.0.0.1` để tránh khác biệt IPv6. Không cấu hình host `0.0.0.0`. Không cần `.env`, tài khoản, cookie TikTok hay token. `/ws` gửi full `game.snapshot`, không nhận lệnh client; handshake cần Origin local, tối đa 32 kết nối và payload 16 KiB. HTTP mutations thiếu Origin và request có Host/Origin ngoài local trả 403. POST/PATCH yêu cầu JSON, tối đa 16 KiB; config import tối đa 1 MiB. API/test examples trong docs/API.md.

Dev dùng Vite middleware + HMR trên cùng server. Node chỉ watch `apps/server/src`, `packages/shared/dist`, `config` để tránh khởi động lại vì cache Vite/ảnh QA. Khi sửa `packages/shared/src`, **dừng dev rồi chạy lại `npm.cmd run dev`** để build shared; không có compiler watch riêng. Dừng bằng **Ctrl+C**. Nếu cổng 3001 đang dùng, dừng phiên dự án cũ rồi chạy lại; không tự diệt các tiến trình khác.

Để chạy bản build:

```powershell
npm.cmd run build
npm.cmd start
```

`start` phục vụ `apps/web/dist` và chạy `apps/server/dist`, không bật Vite. Cần build trước lần start đầu tiên và sau khi sửa source.

## Kiểm tra

```powershell
npm.cmd run check:env
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:unit
npm.cmd run test:integration
npm.cmd run build
npm.cmd run test:e2e
```

`npm test` chạy cả unit và integration; hai script riêng cho phép chạy theo nhóm. E2E dùng Microsoft Edge đã cài trên Windows, profile tạm của Playwright, không dùng profile cá nhân. Dừng server dev/start trước khi chạy vì E2E tự mở server tại cổng 3001, không tái sử dụng server cũ. `test:e2e` luôn build trước khi kiểm tra, dùng SQLite memory để không đụng DB operator. Ảnh và video từng hiệu ứng lưu tại [docs/qa/03b-animation](docs/qa/03b-animation/README.md); bộ QA các mốc trước được giữ nguyên.

Để kiểm tra dev thay vì production:

```powershell
$env:QA_DEV = '1'
npm.cmd run test:e2e
Remove-Item Env:QA_DEV
```

Có thể dùng Chrome đã cài bằng `$env:PLAYWRIGHT_CHANNEL = 'chrome'`; bỏ biến bằng `Remove-Item Env:PLAYWRIGHT_CHANNEL`. Trong sandbox Windows hạn chế quyền quản lý tiến trình, cần chạy lệnh E2E với quyền công cụ cho phép dọn cây tiến trình test; đây không phải yêu cầu chạy PowerShell Administrator trên Windows thông thường.

## Cấu trúc

```text
apps/server/src/       Core thuần, SQLite migrations/store, API CRUD, mock provider, local guards
apps/web/src/          React admin, Phaser bootstrap scene, styles
packages/shared/src/   Types + Zod schemas cho defaults/rule/status
tests/unit/            Core/dedup/streak/transaction/schema và HTTP/WS smoke
tests/integration/     API đồng thời, CRUD, persistence/restart và auto-next timer
tests/e2e/             Playwright browser smoke
scripts/               Kiểm tra môi trường bằng Node standard library
config/defaults.json   Giữ nguyên cấu hình được cung cấp
docs/                  Luật, thiết kế, kiến trúc, nghiệm thu, bàn giao và ảnh QA
references/            Bốn ảnh tham chiếu, không nằm trong runtime bundle
prompts/               Phạm vi triển khai từng milestone
```

Dependency và phiên bản chính xác nằm trong package.json của từng workspace và package-lock.json; nguồn/quyền trong [SOURCES](docs/SOURCES.md). TypeScript strict áp dụng cho server, web, shared, tests và config công cụ. `skipLibCheck` chỉ bỏ kiểm tra nội bộ declaration của dependency, không bỏ strict source.

## Lưu dữ liệu và giới hạn hiện tại

- SQLite tạo `data/goat-tower-battle.sqlite`, WAL, migrations; settings/rules/round/ledger/dedup/wins được giữ sau restart. Ctrl+C chạy backup trước khi đóng. Config defaults chỉ seed DB mới; sửa cấu hình đã lưu qua API. Node 24.12.0 vẫn phát `ExperimentalWarning` thật cho `node:sqlite`.
- Build có cảnh báo chunk Phaser khoảng 1.20 MB minified, 319 KB gzip; engine được lazy-load khi mở game/overlay. Chưa đo FPS/soak và chưa kiểm thử OBS/TikTok thật.
- Ảnh `approved-ui.png` là thiết kế chính thức; skeleton hiện tại chỉ để kiểm tra renderer. Chưa có asset chính thức hoặc âm thanh; đã có camera hai phe và trình diễn bounded tối đa 2 giây. Không có dữ liệu người xem/quà giả.
- Milestone 00–02 được triển khai. Chưa kết nối TikFinity thật; renderer pool 20 khối mỗi phe, HUD giữ điểm server, reconnect/reset snap và hủy tween cũ. Chưa tự xóa lịch sử/dedup theo retention chưa chốt. Các lệnh và kết quả thực tế được ghi trong STATUS; không suy ra các kiểm thử milestone 03–06 đã đạt.

Tỷ lệ dự toán `revenueVndPerCoin` mặc định **115 VNĐ thực nhận/xu**, sau chiết khấu, không trừ thêm 70%. Chỉ tính từ coin live đáng tin; mock không có thu nhập thật. Migration 2 chuẩn hóa thông số visual cũ vượt ngưỡng và ghi audit, không xóa lịch sử/dedup.
