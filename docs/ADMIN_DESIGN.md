# GOAT Tower Battle — Admin Dashboard Design

**Milestone:** 04B – Admin Dashboard Redesign  
**Baseline:** `70a38f08eeb8b6e97ea03eb170de378cd7708513` (04-FIX)  
**Scope:** `/admin` only. Design specification proposed for implementation; not evidence of completed development.

## 1. Mục tiêu và tài liệu tham chiếu

Thiết kế lại trang quản trị thành trung tâm vận hành livestream: đẹp, rõ, nhẹ, thuận tiện thao tác trong nhiều giờ. Ưu tiên điều khiển trận và trạng thái nguồn hơn các cấu hình ít dùng. Thay bố cục một trang cuộn dài bằng dashboard có sidebar và các khu vực chức năng.

- Ảnh tham chiếu: `references/admin-dashboard-reference.png`.
- Đọc `AGENTS.md`, `docs/STATUS.md`, `docs/PLAN.md` và source admin hiện tại trước khi sửa.
- Ảnh là mockup thiết kế, không phải giao diện chạy thật; các số liệu minh họa không được hardcode vào production. Nếu ảnh và tài liệu mâu thuẫn, ưu tiên nghiệp vụ, accessibility và quy chuẩn trong tài liệu này.
- Không dùng ảnh mockup làm background hoặc một ảnh thay cho UI. Dựng React components và CSS thực tế.
- Giữ nguyên Phaser 3.90.0, game/overlay, đồ họa 03D, Game Core, SQLite, provider và API hiện có.

## 2. Visual system

Phong cách Dark Gaming SaaS / Esports Control Center, nền navy gần đen, bề mặt phẳng, viền mảnh, điểm nhấn cyan/ruby. Không lạm dụng glow, gradient, glassmorphism, shadow hoặc animation. Sử dụng icon outline nhất quán, có nhãn hoặc accessible name.

| Token | Giá trị |
| --- | --- |
| Background | `#080E19` |
| Surface | `#111B2B` |
| Elevated surface | `#182438` |
| Border | `#253247` |
| Primary / Messi | `#22D3EE` |
| Ronaldo / destructive accent | `#FB7185` |
| Success | `#34D399` |
| Warning | `#FBBF24` |
| Text primary | `#F1F5F9` |
| Text secondary | `#94A3B8` |

Dùng CSS variables scoped cho admin. Font Inter local nếu có nguồn phù hợp, nếu không system font; không CDN. H1 26–30px, H2 18–20px, body 14–15px, metadata 12–13px, KPI 26–32px, score 36–44px; font số tabular. Kiểm tra contrast WCAG AA (4.5:1 text thường, 3:1 text lớn và thành phần UI cần phân biệt). Không chỉ dùng màu để phân biệt trạng thái.

### Spacing và component

- Spacing scale 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40px.
- Card radius 12–16px, padding 24px desktop / 16px mobile, gap giữa card 24px desktop / 16px mobile.
- Button/input min-height 44px, radius 8–10px; label cách input 8px; field gap 16px.
- Button group sử dụng flex/grid, gap tối thiểu 12px (8px với action trong bảng), wrap đúng; không dính cạnh, không overlap, không cắt chữ.
- Nhóm thao tác khác nhau cách 20–24px. Tách STOP/RESET khỏi nhóm START/PAUSE/RESUME khi đủ chỗ. RESET/Archive/Restore/Import giữ xác nhận hiện có.
- Checkbox và nhãn cùng hàng, căn giữa, có vùng chạm đủ lớn. Slider hiển thị giá trị; focus ring dễ thấy; hover, disabled, active, loading có trạng thái rõ ràng.
- Primary cyan với text tối có contrast tốt; secondary nền elevated; destructive viền đỏ/nền đỏ trầm, không dùng đỏ cho mọi action.
- Transition 120–180ms, tắt chuyển động không cần thiết với `prefers-reduced-motion`.

## 3. Dashboard shell

Desktop: sidebar 240–256px cố định/sticky, header 64–72px, vùng nội dung linh hoạt có `min-width: 0`, padding 24–32px. Có thể thu gọn sidebar thành icon rail; mobile dùng drawer có overlay, đóng bằng Escape và trả focus. Header có breadcrumb/tên mục, trạng thái backend, nguồn cấu hình, trạng thái trận, link Mở game và Mở overlay (giữ route `/game`, `/overlay`). Không mount Phaser trong admin.

Sidebar gồm thương hiệu GOAT TOWER / Control Center; nhóm Vận hành: Tổng quan, Trận đấu, TikFinity, Mapping quà, Thử nghiệm, Lịch sử, Thống kê; nhóm Hệ thống: Âm thanh, Cấu hình, Sao lưu. Active item rõ bằng nền/viền và nhãn, keyboard navigation, aria-current phù hợp. Điều hướng nội bộ bằng state/hash hoặc cơ chế sẵn có; không thêm router dependency chỉ để đổi tab. Có thể lưu mục đang chọn, mặc định Tổng quan. Sidebar không che nội dung, không gây scroll ngang toàn trang.

Giữ controller/state dùng chung ở dashboard shell hoặc hook cấp phù hợp; không nhân đôi ProviderPanel controller, polling, socket, audio ownership giữa các trang. Chuyển menu không disconnect, reset game, mất source hoặc tạo listener dư. Điều hướng không làm mất draft đang nhập mà không có cảnh báo phù hợp.

## 4. Tổng quan — bố cục tham chiếu chính

Thứ tự từ trên xuống ở desktop:

1. Topbar và tiêu đề Tổng quan; trạng thái server, nguồn, mở game/overlay.
2. KPI grid 4 card: Tổng quà, Doanh thu dự toán, Trận đã đấu (chỉ nếu có số liệu thực; nếu không dùng tổng trận thắng), TikFinity. Xu đã xác minh và phạm vi thống kê đặt trong card phù hợp hoặc trang Thống kê. Luôn phân biệt MOCK với TIKFINITY; không có số liệu dùng `—` / `Chưa có dữ liệu`.
3. Grid chính: trái (khoảng 2/3) Trận hiện tại; phải (khoảng 1/3) Nguồn sự kiện và kết nối. Trên màn hẹp xếp một cột.
4. Card trận: trạng thái, mục tiêu, hai score card Messi/Ronaldo, tiến độ riêng từng phe, số trận thắng, nguồn của trận đang hiển thị, nút Bắt đầu / Tạm dừng / Tiếp tục / Dừng trận / Reset. Progress clamp 0–100%, score không bị clamp sai, trường thiếu dữ liệu không chia cho 0. Các nút theo guard backend.
5. Card nguồn: MOCK/TIKFINITY active, thông báo loading/success/error cạnh nút, socket local, LIVE chưa xác minh, kết nối/ngắt kết nối phù hợp. Có link tới TikFinity chi tiết. Nguồn cấu hình cho trận tiếp theo tách khỏi nguồn của trận cũ.
6. Hoạt động gần đây: danh sách sự kiện thực từ backend theo nguồn/phạm vi rõ ràng, nhãn xây/phá, phe, delta, thời gian. Không tạo lịch sử hoặc biểu đồ giả. Có link tới Lịch sử.

Mockup có thể hiển thị các số minh họa và nhãn trạng thái, nhưng code production chỉ đọc backend. Performance Monitor (RTT, FPS, CPU, RAM, latency) thuộc milestone 05; không hiển thị số giả hay triển khai telemetry mới trong 04B.

## 5. Các khu vực chức năng

| Mục | Nội dung và hành vi |
| --- | --- |
| Trận đấu | Score, target, wins, nguồn trận/nguồn cấu hình, trạng thái, winner, auto-next, START/PAUSE/RESUME/STOP/RESET. Dùng chung controller với Tổng quan. |
| TikFinity | Endpoint local, source switch, socket status, LIVE chưa xác minh, connect/disconnect, operator version, trust diamondCount, received/gifts/errors/duplicates/unmapped/unsupported, retry, lỗi gần nhất, catalog chưa mapping 50 mục/trang và gán rule thủ công. Cảnh báo quan trọng luôn thấy; giải thích dài có thể thu gọn. |
| Mapping quà | Bảng tên rule/ID, phe, Gift ID, build/break, amount, order, enabled, thao tác. Tìm kiếm/lọc phía client theo phe, hành động, enabled, mapping. Thêm/sửa bằng modal/drawer hoặc form rõ ràng. Giữ effectKey, soundKey, mọi trường, validation, mock per-rule, archive và restore. Không xóa vĩnh viễn. |
| Thử nghiệm | MOCK test center: chọn rule, số lượng, gửi đơn, gửi hai rule cùng lúc, combo 1→2→5→5; quick actions theo phe nếu phù hợp. Chỉ gửi khi cấu hình MOCK, round MOCK RUNNING, backend đồng bộ và không bận. Không tự đổi nguồn/start. |
| Lịch sử | Lọc nguồn, phân trang sự kiện, thời gian, quà/rule, delta, trạng thái, lý do, lịch sử trận. Loading/empty/error, bảng scroll nội bộ. |
| Thống kê | Tách MOCK/TIKFINITY, số quà/xu/doanh thu dự toán, Messi/Ronaldo/chưa gán phe theo phạm vi API. Nếu thiếu coin/coverage thì giữ null; không quy đổi gạch thành xu. Giá 115 VND/xu là mặc định ước tính có thể chỉnh, không phải xác nhận doanh thu. |
| Âm thanh | Master/SFX slider, % giá trị, mute, victory toggle, lưu, trạng thái audio; 6 nút nghe thử có nhãn tiếng Việt, grid 3 cột desktop/2 hoặc 1 mobile; nút Dừng nghe thử tách riêng. Giữ Web Audio/Web Locks và quyền phát hiện tại. |
| Cấu hình | Target, initial bricks, auto-next, celebrationMs, revenueVndPerCoin, cameraMs, singleDropMs, comboStepMs, maxBatchMs; giữ input/validation hiện có, đơn vị rõ, phân nhóm card. |
| Sao lưu | Export JSON, chọn file, nhập JSON, xác nhận import, phản hồi rõ. Chỉ cấu hình/rules như API cũ; không xóa ledger hoặc dữ liệu operator. |

## 6. Ràng buộc nghiệp vụ và dữ liệu

04-FIX là baseline bắt buộc: `ProviderPanel.tsx` nhận response POST chính thức; active/loading/success/error; epoch chống stale read; khóa thao tác liên tiếp; status polling độc lập thống kê; `AdminPage.tsx` phân biệt configured source và round source. Giữ cơ chế HTTP 409 khi RUNNING/PAUSED/pending auto-next, hiển thị hướng dẫn Dừng trận, không tự dừng/reset. Chọn lại nguồn hiện tại có phản hồi. Không thay source của round lịch sử. Source switch và connect/disconnect là hai thao tác khác nhau.

Không thay backend, schema, SQLite migrations, dedup, transaction, presentation event, audio semantics, localhost guards hoặc endpoint TikFinity `ws://127.0.0.1:21213/`. Socket connected không đồng nghĩa LIVE verified. Không xác nhận `diamondCount` thay operator. Không sửa score từ frontend. Không tự tạo dữ liệu giả, không tăng polling rate, không gửi dữ liệu người dùng lên overlay. Không dùng dữ liệu thật của operator để chạy test thay DB isolated.

## 7. Responsive và accessibility

| Kích thước kiểm thử | Bố cục |
| --- | --- |
| 1920×1080, 1440×900 | Sidebar đầy đủ, KPI 4 cột, main grid 2/3 + 1/3 |
| 1366×768 | Sidebar đầy đủ hoặc thu gọn, topbar wrap hợp lý, nút không dính |
| 768×1024 | Sidebar thu gọn/drawer, KPI 2 cột, content 1 cột |
| 390×844 | Drawer, KPI 1–2 cột theo không gian, nội dung 1 cột, action wrap |

Breakpoints đề xuất: desktop ≥1200px, tablet 768–1199px, mobile <768px; điều chỉnh theo layout thực tế. Kiểm tra 320px nếu khả thi. Dùng semantic nav/main/section, label liên kết input, heading đúng cấp, role status/alert phù hợp, focus visible, dialog focus management, không phụ thuộc hover. Bảng rộng scroll bên trong `.table-scroll` với nhãn truy cập; toàn trang không overflow ngang.

## 8. Hiệu năng và triển khai

React/TypeScript/CSS hiện tại; tách component theo trách nhiệm khi có ích. Không thêm GSAP, Lenis, ReactBits, UI kit lớn hoặc CDN chỉ để làm admin đẹp. Ưu tiên CSS, tránh render chart/animation liên tục, không thêm game preview canvas. Không tăng frequency polling hoặc số WebSocket; tránh duplicate controller; cleanup timer/listener khi unmount thực sự. Sử dụng skills impeccable / superpowers / ponytail nếu đã cài và phù hợp, không bắt buộc cài thêm.

Đề xuất tổ chức code: giữ `AdminPage.tsx` làm controller/shell, các view/component nhỏ cho Overview, Battle, Provider, Mapping, Test, History, Stats, Audio, Settings, Backup; chỉ tách khi giảm phức tạp. `admin.css` chứa token, layout và component styles scoped. Không ép cấu trúc thư mục mới nếu source hiện tại phù hợp hơn.

## 9. Nghiệm thu

- Tất cả menu truy cập được, sidebar active/thu gọn/drawer, keyboard và focus hoạt động.
- Kiểm tra spacing button bằng screenshot và bounding boxes tại các viewport; nút không overlap, không dính sát, không bị cắt. Checkbox/label đúng hàng. Không overflow ngang trang.
- Kiểm tra loading, success, error, empty, disabled; HTTP 409 gần nút; đổi nguồn hai chiều, rapid clicks, stale polling, stats lỗi, reload/restart, giữ round history.
- Test START/PAUSE/RESUME/STOP/RESET, mock đơn/combo/hai phe, CRUD/restore/archive, mapping, audio preview/save/ownership, import/export. Chuyển menu nhiều lần không phát sinh socket/timer dư hoặc replay.
- Chạy `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:e2e`. Dùng DB memory/temp riêng và cổng QA nếu cần; không kill tiến trình operator. Cập nhật navigation/selector test nhưng giữ assertions hồi quy.
- QA: `docs/qa/04b-admin-redesign/` chứa screenshot desktop/mobile từng mục, kết quả test, report visual audit; mở ảnh thực tế để review. Cập nhật `docs/STATUS.md`, `docs/PLAN.md` với trạng thái và giới hạn thật.
- Chỉ làm 04B; không triển khai 05/06; không tự commit/push. Báo cáo tiếng Việt. LIVE thật, OBS, payload TikFinity 1.7.0 và performance soak vẫn chưa được nghiệm thu.

## 10. Câu lệnh ngắn bổ sung cho Codex

Đọc `docs/ADMIN_DESIGN.md` và `references/admin-dashboard-reference.png` cùng prompt 04B đã giao. Bám sát visual hierarchy, layout, spacing và quy tắc trong tài liệu. Mockup là ảnh tham chiếu, không dùng làm runtime background. Nếu ảnh chứa số liệu mẫu hoặc chi tiết không phù hợp nghiệp vụ, ưu tiên dữ liệu backend và quy chuẩn tài liệu. Giữ nguyên toàn bộ 04-FIX/03D và chạy regression trước khi báo hoàn thành.
