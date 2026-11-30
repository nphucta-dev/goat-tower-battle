# Milestones
- [x] 00 Bootstrap (2026-11-30): workspace, scripts, skeleton routes, shared contracts, lockfile; npm ci/check:env/lint/typecheck/build và 8 smoke tests đạt; Edge E2E dev và production mỗi chế độ 1/1, ảnh QA tại docs/qa/00-bootstrap. Cảnh báo/giới hạn ghi trong STATUS.md.
- [x] 01 Core (2026-11-30): core/SQLite migrations/CRUD/mock/dedup/streak/winner/auto-next; lint/typecheck/build và 30 unit/smoke/integration đạt, Edge dev/production mỗi chế độ 1/1. Chi tiết và giới hạn trong STATUS.md; 02 chưa bắt đầu.
- [x] 02 Playable (2026-11-30): dashboard CRUD/mock/config, WS snapshot/reconnect/slow-client, hai camera độc lập và renderer bounded placeholder; 35 unit/integration, lint/typecheck/build và production E2E 4/4 đạt. QA screenshot/video tại docs/qa/02-playable; art chính thức/connector thật chưa triển khai.
- [ ] 03 Visual: separated assets, approved UI, single/combo/break/victory animations, no shake/no animated background/no gift strip; screenshots/video + owner review.
  - [x] 03A: chủ dự án xác nhận nghiệm thu bố cục trong yêu cầu tiếp tục từ `b079123` (2026-11-30). Sáu asset rời; nguồn/quyền thương mại vẫn chưa xác minh độc lập. QA03A giữ nguyên tại docs/qa/03a-visual.
  - [ ] 03B: đã triển khai single/combo/super, crack/shards, cúp/confetti; metadata sau commit, pool40brick+2drop+120particle, batch≤2s. Lint/typecheck/build,39 unit/integration và7 Edge E2E đạt;5 video effect + ảnh1080/mobile tại docs/qa/03b-animation. **Chờ chủ dự án review animation**, chưa làm03C/audio hoặc TikFinity.
- [ ] 04 TikFinity: provider + fixtures + mapping; test offline/reconnect, record live unknowns.
- [ ] 05 Release: regression, performance/soak, OBS local source, Windows readme; report results.
- [ ] 06 Live smoke: real authorized LIVE if available, verify connector, audio and display; otherwise mark blocked.
