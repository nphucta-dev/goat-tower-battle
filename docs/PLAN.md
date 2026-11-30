# Milestones
- [x] 00 Bootstrap (2026-11-30): workspace, scripts, skeleton routes, shared contracts, lockfile; npm ci/check:env/lint/typecheck/build và 8 smoke tests đạt; Edge E2E dev và production mỗi chế độ 1/1, ảnh QA tại docs/qa/00-bootstrap. Cảnh báo/giới hạn ghi trong STATUS.md.
- [x] 01 Core (2026-11-30): core/SQLite migrations/CRUD/mock/dedup/streak/winner/auto-next; lint/typecheck/build và 30 unit/smoke/integration đạt, Edge dev/production mỗi chế độ 1/1. Chi tiết và giới hạn trong STATUS.md; 02 chưa bắt đầu.
- [x] 02 Playable (2026-11-30): dashboard CRUD/mock/config, WS snapshot/reconnect/slow-client, hai camera độc lập và renderer bounded placeholder; 35 unit/integration, lint/typecheck/build và production E2E 4/4 đạt. QA screenshot/video tại docs/qa/02-playable; art chính thức/connector thật chưa triển khai.
- [ ] 03 Visual: separated assets, approved UI, single/combo/break/victory animations, no shake/no animated background/no gift strip; screenshots/video + owner review.
  - 03A (2026-11-30): đã tích hợp đủ 6 asset rời, gồm hai PNG chibi do owner cung cấp; nhân vật tĩnh, giữ tỷ lệ và quay vào nhau. Bệ và gạch dùng chung camera/rebase từng phe, khớp điểm tiếp xúc có bù alpha. Đã có QA 1080×1920 và 390×693; **chờ chủ dự án nghiệm thu giao diện**, quyền asset chưa xác minh độc lập. Không bắt đầu 03B/04. Xem STATUS và docs/qa/03a-visual.
- [ ] 04 TikFinity: provider + fixtures + mapping; test offline/reconnect, record live unknowns.
- [ ] 05 Release: regression, performance/soak, OBS local source, Windows readme; report results.
- [ ] 06 Live smoke: real authorized LIVE if available, verify connector, audio and display; otherwise mark blocked.
