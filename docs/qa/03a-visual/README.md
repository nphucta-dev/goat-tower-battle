# QA 03A — nhân vật và tiếp xúc gạch–bệ

Ngày 2026-11-30. Build production local, Edge headless, dữ liệu MOCK, SQLite memory. Chưa nghiệm thu hình ảnh bởi chủ dự án; không có phiên OBS/TikTok thật.

- `overlay-1080x1920.png`, `overlay-390x693.png`: cùng trạng thái 3/3 gạch, hai nhân vật tĩnh, đúng tỷ lệ, không overflow. Chụp từ trang `/overlay` thực tế bằng Playwright.
- `pedestal-0-bricks-1080x1920.png`, `pedestal-1-bricks-1080x1920.png`, `pedestal-10-bricks-1080x1920.png`: kiểm tra bệ khi không có gạch, viên đầu đặt lên bệ và bệ rời viewport khi camera nâng theo tháp.
- `pedestal-after-break-1080x1920.png`: xây Messi lên 10.003, phá về 3 qua mốc rebase; Ronaldo vẫn 3, camera/bệ riêng không di chuyển.
- `pedestal-contact.json`: mẫu khoảng cách landmark đáy kính–mặt bệ trước/trong/sau xây và sau phá; ngưỡng test ≤0,5 px. Đo vị trí sprite, không phải pixel diff hình học bề mặt.
- `character-report.json`, `characters-contact-sheet.png`: định dạng, alpha và preview hai PNG owner cung cấp. Manifest giữ nguồn/hash/quyền chưa xác minh. Viền sáng mảnh và crop chạm biên ảnh gốc được giữ nguyên.
- Các ảnh dashboard/burst và `gameplay-demo.webm`, `frame-sample.json` do bộ regression Playable ghi lại trên renderer hiện tại; không phải animation mới của 03B. Frame sample ngắn headless không thay thế benchmark OBS hoặc soak test.
- `contact-sheet.png`, `alpha-report.json`, `background-report.json`: kiểm tra bốn asset generated của đợt trước; `regression-*` giữ capture lịch sử đợt đầu. QA00/01/02 được giữ nguyên.

Lệnh: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (35/35), `npm.cmd run test:e2e` (build + 6/6). Test `visual-assets.spec.ts` xác nhận tải đủ sáu texture, scale đồng nhất, header/chibi tĩnh và tiếp xúc bệ. Regression đã RED trên source cũ với sai lệch 39,8717 px tại 3 gạch trước khi sửa.

Sau review, chạy riêng `visual-assets.spec.ts` đạt 2/2 với kiểm tra pixel viewport Ronaldo không đổi khi Messi xây. Capture desktop đợi hai animation frame sau snapshot để Phaser render đầy đủ texture/text trước khi lưu ảnh.

Đối chiếu với `references/approved-ui.png` để chủ dự án nghiệm thu bố cục, không sử dụng ảnh reference nguyên khối trong runtime. 03B chưa triển khai.
