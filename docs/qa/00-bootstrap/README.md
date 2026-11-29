# QA Bootstrap 00 — 2026-11-30

Ảnh tự chụp bằng Playwright/Microsoft Edge headless, profile tạm, localhost. Hai bộ `dev-*` và `production-*` cùng kiểm tra source/runtime skeleton:

- `*-admin.png`: 1280×900, trạng thái Node/SQLite thực, focus link bàn phím.
- `*-game.png`: 1280×900, Phaser placeholder có điều hướng.
- `*-overlay-1080x1920.png`: canvas chuẩn 1080×1920, không điều hướng.
- `*-overlay-390x693.png`: canvas scale giữ tỷ lệ 9:16, không overflow ngang.

Mỗi chế độ E2E đạt 1/1; kiểm tra một canvas, `data-phaser-version=3.90.0`, WebGL, API trạng thái, điều hướng và không lỗi/warning console hay request ngoài local. Đã mở ảnh để xác minh canvas thực sự vẽ frame/chữ placeholder.

Đây là QA kỹ thuật milestone 00. Chưa dựng art trong approved-ui, chưa có gameplay/camera/animation/audio; các ảnh này không chứng minh visual gate hoặc hiệu năng của game hoàn chỉnh. Không dùng ảnh references làm runtime.

Chạy lại bằng các lệnh trong README root; ảnh sẽ được ghi đè theo từng chế độ. Lỗi và kết quả bàn giao chi tiết trong docs/STATUS.md.
