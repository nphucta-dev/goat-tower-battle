# 03D Visual Polish Pass — Implementation Plan

**Goal:** Kính pseudo-3D theo ảnh góc, chuyển động/điện theo video, giữ nhận diện GOAT.
**Architecture:** Chỉ renderer/FX; snapshot và presentation gate hiện có. Texture Canvas tạo một lần khi đổi brick step, không tạo sprite/Graphics theo frame hoặc quà.
**Tech Stack:** TypeScript strict, Phaser3.90.0, Canvas2D, Playwright Edge, FFmpeg có sẵn.
**Spec:** Yêu cầu03D của owner, docs/ART.md và hai reference mới; không triển khai milestone khác.

## Constraints

40brick thường trực,2drop,120particle; dùng lại4Graphics lane hiện có +1Graphics trophy, tối đa6lightning chính/12nhánh/2beam toàn game. Batch≤2s. Static chibi/background/HUD, camera riêng zoom1/no shake/parallax/giftbar. Backend/database/TikFinity/audio không đổi. Không commit/push.

## Tasks và kiểm chứng

- [x] Trích frame video và render ảnh góc thực chấtSVG; ghi time/geometry/provenance, không copy nhân vật/UI/màu video.
- [x] Test browser trước: geometry mới, drop gap, energy thay đổi theo thời gian và hai camera riêng. Chạy thấy fail trước implementation.
- [x] Tạo texture glass/plinth có gradient truyền sáng, bevel/reflection theo hình thoi và mặt đứng, neo tiếp xúc cùng mặt phẳng. Tích hợp PlayScene, giữ brick step/camera/score.
- [x] Dùng Graphics có sẵn cho lightning phân nhánh/beam/outline/pulse/ring/trail/impact, phân cấp effectKey và soundKey không đổi. Reduced motion tắt điện/particle/drop, đổi media khi đang chạy dọn ngay.
- [x] Regression single/combo/super/break/victory/reset/reconnect/auto-next/simultaneous/burst10.000; tiếp xúc0/1/3/10/rebase, object count ổn định, config step20/45/80, reduced motion tại runtime, maxParticles0 không tạo particle.
- [x] Lint/typecheck/unit/integration/build/EdgeE2E; xem ảnh1080/390 và video từng effect, đo rAF sample có giới hạn thay vì khẳng định FPS/OBS thật. Cập nhật ART/STATUS/PLAN và manifest/SOURCES.

## Review focus

Geometry đổi phải khớp bệ theo cả mặt phẳng, không chỉ debug anchor; drop không lẫn với thân tháp; queued snapshot net-zero vẫn phát effects; reset/reconnect không sót lightning; reduced motion đổi giữa batch; particle0 không tắt luật/âm thanh; config step20/80 vẫn đúng mặt đứng và deadline.
