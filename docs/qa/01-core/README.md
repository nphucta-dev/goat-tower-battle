# QA milestone 01 — 2026-11-30

Kết quả cuối: lint/typecheck/build đạt; npm test **30/30** (28 unit/smoke tính parent/subtests và 2 integration). Test API có SQLite/socket thật, 100 concurrent gifts rồi replay, winner candidates đồng thời, persistence/restart, CRUD/import 200 rule, payload/Origin guards và server auto-next timer. Unit test chạy thêm 10.000 unique gifts, cumulative/final/pause/round boundaries, failure trigger transaction rollback và timestamp precision regression. Chi tiết trong docs/STATUS.md.

8 ảnh browser regression bằng Playwright/Edge profile tạm, DB memory và localhost:

- `dev-admin.png`, `production-admin.png`: 1280×900, trạng thái runtime và text giới hạn Core/API.
- `dev-game.png`, `production-game.png`: 1280×900, canvas skeleton và điều hướng.
- `dev-overlay-1080x1920.png`, `production-overlay-1080x1920.png`: canvas portrait chuẩn.
- `dev-overlay-390x693.png`, `production-overlay-390x693.png`: scale portrait/mobile, không overflow.

Mỗi chế độ đạt 1/1, một canvas WebGL/Phaser 3.90.0, không error/warning browser console hoặc request ngoài local. Đã mở ảnh xác minh render. 8 ảnh 00 được giữ nguyên. Đây không phải ảnh giao diện chính thức hay bằng chứng core đã đồng bộ lên overlay; không có FPS/soak/OBS/TikTok thật trong mốc này.

QA Windows thủ công trên DB riêng `data/qa/01-shutdown.sqlite`: local API xây 10 gạch, forced stop riêng cây tiến trình test, mở lại khôi phục đủ state/revision; `server.close()` tạo backup đọc được với integrity_check=ok. Công cụ PTY không truyền Ctrl+C thành console signal, nên không báo thao tác Ctrl+C tương tác đã pass. Các DB QA là synthetic và bị Git ignore; không xóa/ghi đè DB operator.
