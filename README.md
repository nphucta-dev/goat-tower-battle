# GOAT Tower Battle V1.0

05B đã tối ưu backend/SQLite và tải dữ liệu Admin; [báo cáo QA05B](docs/qa/05b-backend-optimization/README.md) có full before/after,58unit/integration và20E2E, cùng các target chưa đạt/trade-offCOMMIT. Schema v3 cần backup trước khi chủ dự án dùng với DB thật. Những phép đo trong nhiệm vụ chỉ chạy trên DB QA, không tự migrate dữ liệu operator.

03D Visual Polish đã thêm kính thoi pseudo-3D, bệ đồng phẳng và điện/beam/pulse theo kỹ năng; giữ camera/gameplay/TikFinity/audio hiện có. [QA03D](docs/qa/03d-polish/README.md) có ảnh1080/mobile và6video effect. Chờ chủ dự án nghiệm thu visual; không tự xác minh quyền thương mại asset/reference.

Milestone04: provider TikFinity local, mapping Gift ID thủ công, combo/dedup qua Game Core, thống kê tách MOCK và dashboard kết nối. Đã kiểm thử bằng WebSocket fixture offline; **chưa kiểm chứng payload thực tế của TikFinity Desktop1.7.0 hoặc TikTok LIVE**. Số phiên bản1.7.0 do chủ dự án cung cấp. Profile hiện tại chỉ nhận payload flat được tài liệu hóa, không tự đoán cấu trúc phiên bản khác. Xem [QA04](docs/qa/04-tikfinity/README.md).

Game/overlay tiếng Anh, admin tiếng Việt; giữ renderer/asset/camera/gameplay03B và sáu SFX03C. Bố cục03A đã được nghiệm thu; quyền thương mại/likeness/logo của asset chưa xác minh độc lập. Audio phải được kích hoạt bằng **ENABLE AUDIO** trên `/overlay`; nút ẩn sau khi hoạt động và xuất hiện lại khi bị chặn. Chỉ bật một tab/profile/OBS phát audio; Web Lock chỉ chia sẻ trong cùng origin/profile. Dashboard có Master/SFX/Mute, victory, nghe thử và lưu SQLite. Dừng nghe thử admin để nhả quyền. Victory được ưu tiên trong giới hạn4voice. Xem [STATUS](docs/STATUS.md), [PLAN](docs/PLAN.md), [API](docs/API.md) và [Database](docs/DATABASE.md).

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
| http://127.0.0.1:3001/api/status | JSON runtime, milestone04; providerConnected chỉ phản ánh WebSocket local |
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

`npm test` chạy cả unit và integration; hai script riêng cho phép chạy theo nhóm. E2E dùng Microsoft Edge đã cài trên Windows, profile tạm của Playwright, không dùng profile cá nhân. E2E tự mở server, không tái sử dụng server cũ; mặc định cổng3001, có thể đặt `$env:QA_PORT='3019'` khi cổng đó đang dùng. `test:e2e` luôn build trước, dùng SQLite memory và mock TikFinity WebSocket ở cổng ngẫu nhiên, không chạm DB operator hoặc ứng dụng TikFinity thật. QA mới ở [docs/qa/04-tikfinity](docs/qa/04-tikfinity/README.md); giữ nguyên QA các mốc trước. Bỏ biến tùy chọn sau kiểm thử bằng `Remove-Item Env:QA_PORT`.

Để kiểm tra dev thay vì production:

```powershell
$env:QA_DEV = '1'
npm.cmd run test:e2e
Remove-Item Env:QA_DEV
```

Có thể dùng Chrome đã cài bằng `$env:PLAYWRIGHT_CHANNEL = 'chrome'`; bỏ biến bằng `Remove-Item Env:PLAYWRIGHT_CHANNEL`. Trong sandbox Windows hạn chế quyền quản lý tiến trình, cần chạy lệnh E2E với quyền công cụ cho phép dọn cây tiến trình test; đây không phải yêu cầu chạy PowerShell Administrator trên Windows thông thường.

## Cấu trúc

```text
apps/server/src/       Core, SQLite, API, mock/TikFinity providers, localhost guards
apps/web/src/          React admin, Phaser PlayScene/FX/audio, styles
packages/shared/src/   Types + Zod schemas cho defaults/rule/status
tests/unit/            Core/dedup/streak/transaction/schema và HTTP/WS smoke
tests/integration/     API đồng thời, CRUD, persistence/restart và auto-next timer
tests/e2e/             Playwright regression và dashboard/provider
tests/fixtures/        Payload TikFinity synthetic, không có dữ liệu LIVE thật
scripts/               Kiểm tra môi trường và mock-tikfinity.mjs offline
config/defaults.json   Giữ nguyên cấu hình được cung cấp
docs/                  Luật, thiết kế, kiến trúc, nghiệm thu, bàn giao và ảnh QA
references/            Tài liệu/ảnh/video tham chiếu, không nằm trong runtime bundle
prompts/               Phạm vi triển khai từng milestone
```

Dependency và phiên bản chính xác nằm trong package.json của từng workspace và package-lock.json; nguồn/quyền trong [SOURCES](docs/SOURCES.md). TypeScript strict áp dụng cho server, web, shared, tests và config công cụ. `skipLibCheck` chỉ bỏ kiểm tra nội bộ declaration của dependency, không bỏ strict source.

## Lưu dữ liệu và giới hạn hiện tại

- SQLite tạo `data/goat-tower-battle.sqlite`, WAL, migrations; settings/rules/round/ledger/dedup/wins được giữ sau restart. Ctrl+C chạy backup trước khi đóng. Config defaults chỉ seed DB mới; sửa cấu hình đã lưu qua API. Node 24.12.0 vẫn phát `ExperimentalWarning` thật cho `node:sqlite`.
- Build có cảnh báo chunk Phaser khoảng 1.20 MB minified, 319 KB gzip; engine được lazy-load khi mở game/overlay. Chưa đo FPS/soak và chưa kiểm thử OBS/TikTok thật.
- Ảnh `approved-ui.png` là tham chiếu, không phải background runtime. Asset tách rời gồm sân vận động, hai chibi, kính, bệ và HUD; quyền thương mại chưa xác minh. Background/nhân vật tĩnh;40brick thường trực +2drop +120particle, batch tối đa2s, hai camera độc lập, không shake/zoom out/parallax/gift bar.
- Đã triển khai00–03C và04 ở mức fixture/offline. Chưa thử TikFinity1.7.0 thật, TikTok LIVE hoặc OBS; chưa triển khai05/06. Không tự xóa history/dedup khi chưa có retention được duyệt. Kết quả từng mốc ghi trong STATUS.

Tỷ lệ dự toán `revenueVndPerCoin` mặc định **115 VNĐ thực nhận/xu**, sau chiết khấu, không trừ thêm 70%. Chỉ tính từ coin live đáng tin; mock không có thu nhập thật. Migration 2 chuẩn hóa thông số visual cũ vượt ngưỡng và ghi audit, không xóa lịch sử/dedup.

## Kết nối TikFinity trên Windows

1. Chạy dự án theo phần trên và mở `/admin`. Dừng/reset trận trước khi đổi nguồn; RUNNING, PAUSED hoặc đang chờ auto-next đều chặn đổi nguồn.
2. Mở TikFinity Desktop trên cùng máy. Chủ dự án báo phiên bản1.7.0; môi trường QA chưa có app/payload thật để xác minh. [Event API chính thức](https://tikfinity.zerody.one/de/tiktok/dapi) công bố `ws://localhost:21213/`; ứng dụng dùng IPv4 `ws://127.0.0.1:21213/`. Không có hướng dẫn menu1.7.0 đã được kiểm chứng trong phiên này.
3. Có thể chạy `Test-NetConnection 127.0.0.1 -Port 21213` để kiểm tra listener. Thành công chỉ chứng minh TCP local, chưa xác minh TikTok LIVE hay payload tương thích.
4. Trong mục **Kết nối TikFinity**, chọn **Chọn TIKFINITY**, kiểm tra trường phiên bản rồi bấm **Kết nối TikFinity**. Dashboard phân biệt trạng thái socket local và **LIVE: chưa xác minh**; mất kết nối tự retry, giữ nguyên nguồn TIKFINITY. **Ngắt kết nối** không tự đổi sang MOCK.
5. Giữ tùy chọn xác nhận `diamondCount` tắt cho tới khi đối chiếu ý nghĩa xu mỗi quà trên phiên bản thực. Khi thiếu coinValue, dữ liệu lỗi hoặc có khoảng ngắt, thu nhập hiển thị **Thiếu dữ liệu**. Không suy coin từ tên quà hoặc số gạch; bật xác nhận không hồi tố quà cũ.
6. Quà có Gift ID chưa mapping được giữ trong lịch sử, kể cả trước START. Chọn rule rồi **Gán Gift ID**; không tự chọn phe hoặc cộng bù lịch sử. Giữ10rule mặc định, có thể CRUD/bật tắt/sắp xếp động. Quà mới chỉ tác động đúng trận RUNNING theo luật core.

Không cần mật khẩu, cookie hoặc token TikTok. Milestone04 không yêu cầu phát LIVE hay gửi quà thật. Profile `legacy-flat-v1` dựa [tài liệu connector v1.1.9](https://github.com/zerodytrash/TikTok-Live-Connector/blob/v1.1.9/README.md), **không phải chứng nhận TikFinity1.7.0 dùng SDK này**. Payload khác profile bị loại an toàn và tăng bộ đếm lỗi; cần mẫu sanitized để kiểm chứng trước sử dụng thực tế. Overlay không nhận username/userId, ledger hoặc thống kê doanh thu.

## Demo TikFinity fixture offline

Fixture tự viết, Gift ID và người gửi synthetic; không phải quà/TikTok LIVE thật. Chỉ dùng DB memory riêng, không đổi DB đang lưu của operator. Nếu cổng21213 đã có ứng dụng khác, không chạy mock server vào cổng đó.

Terminal1:

```powershell
cd D:\goat-tower-battle
node scripts/mock-tikfinity.mjs
```

Terminal2:

```powershell
cd D:\goat-tower-battle
$env:GOAT_DB_PATH = ':memory:'
$env:GOAT_TIKFINITY_FIXTURE = '1'
$env:GOAT_PORT = '3019'
npm.cmd run dev
```

Mở `http://127.0.0.1:3019/admin`, chọn TIKFINITY và kết nối; dashboard ghi **FIXTURE OFFLINE**, overlay ghi **TEST MODE**, doanh thu luôn null. Gift ID xuất hiện trong danh sách chưa mapping để gán thủ công. Dừng hai terminal bằng Ctrl+C, bỏ ba biến trước khi chạy bình thường:

```powershell
Remove-Item Env:GOAT_DB_PATH,Env:GOAT_TIKFINITY_FIXTURE,Env:GOAT_PORT
```

Fixture mode hoặc endpoint test khác mặc định bị từ chối nếu DB không phải `:memory:`. Provider thường từ chối envelope có `fixture:true`; fixture không đi vào thống kê/doanh thu production. Automated integration/E2E tự tạo WebSocket server local cổng ngẫu nhiên nên không cần chạy script demo này.

## Backup, migration v3 và khôi phục trên Windows (05B)

Trước khi áp dụng build05B vào dữ liệu thật, xuất cấu hình và tạo backup SQLite nhất quán. Export JSON chỉ chứa settings/rules, không thay backup DB. Không copy riêng file `.sqlite` khi backend đang chạy: receipt đã commit có thể còn trong WAL.

Node24 có online backup đọc được toàn bộ snapshot đã commit, kể cả WAL. Lệnh sau **do operator chủ động chạy**; không khởi tạo GameStore hoặc chạy migration trên DB nguồn. Đổi tên đích mỗi lần, không ghi đè backup cũ:

```powershell
cd D:\goat-tower-battle
New-Item -ItemType Directory -Path backups -Force | Out-Null
node --input-type=module -e "import { DatabaseSync, backup } from 'node:sqlite'; import { existsSync } from 'node:fs'; if(existsSync(process.argv[2])) throw Error('Backup target already exists'); const db=new DatabaseSync(process.argv[1],{readOnly:true,timeout:1000}); try { await backup(db,process.argv[2]); } finally { db.close(); }" data/goat-tower-battle.sqlite backups/goat-pre05b.sqlite
node --input-type=module -e "import { DatabaseSync } from 'node:sqlite'; const db=new DatabaseSync(process.argv[1],{readOnly:true}); try { console.log(db.prepare('PRAGMA integrity_check').get(),db.prepare('PRAGMA user_version').get()); } finally { db.close(); }" backups/goat-pre05b.sqlite
```

Chỉ tiếp tục khi command exit0 và integrity_check=`ok`. Lưu backup ở nơi riêng, không commit/upload DB hoặc thông tin người tặng. Dừng backend bằng Ctrl+C, chạy kiểm thử/build, rồi `npm.cmd start`: constructor tự chạy migrationv3 một transaction trước khi mở HTTP. Ledger/rules/history/streak/audit/revision được giữ; backfill và index làm lần mở đầu lâu hơn. SQLite vẫn WAL/synchronous=FULL. Nếu lỗi, migration rollback và server không tiếp tục với schema dở dang; giữ lỗi và backup để điều tra, không xóa DB để chạy lại.

Khôi phục: dừng mọi kết nối backend tới DB trước. Lưu riêng bộ DB/WAL/SHM hiện tại; đặt bản backup đã kiểm tra vào đúng đường dẫn, không để WAL/SHM của DB khác bên cạnh bản khôi phục. Nếu quay lại build05A thì dùng backup schema v2; build cũ từ chối schema mới. Không mở backup bằng GameStore chỉ để kiểm tra, vì điều đó có thể chạy migration trên bản backup.

## Benchmark 05B tách khỏi QA05A

Sau build, luôn chỉ rõ output mới. Đường dẫn `--output` là chính xác, không tự thêm thư mục quick. Không chạy các lệnh benchmark mặc định05A trong khi nghiệm thu05B.

```powershell
npm.cmd run build
node scripts/benchmark/run.ts --only=database,backend,websocket --output=docs/qa/05b-backend-optimization/quick-check
node scripts/benchmark/run.ts --full --only=database,backend,websocket --output=docs/qa/05b-backend-optimization/after
node scripts/benchmark/migration.ts --full --million --output=docs/qa/05b-backend-optimization/migration-check
node scripts/benchmark/readpressure.ts --full --size=100000 --output=docs/qa/05b-backend-optimization/readpressure-check
```

Mỗi output giữ runID/hash/cấu hình riêng; không gộp các module khác phiên để tuyên bố full PASS. Full backend/WebSocket có warmup10s/measure30s và nhiều repetition, mất hàng chục phút. Chạy tuần tự, không cùng E2E hoặc benchmark khác. Ctrl+C yêu cầu runner chính dừng sau module hiện tại để cleanup, không dừng tức thì. Script chỉ tạo/xóa DB QA tạm đã kiểm tra đường dẫn; không cần mở TikFinity, LIVE hoặc gửi quà thật.
