# Kế hoạch 05A

Baseline b26bb4f605f7a6b298bdb5aa7cd42f2a9ef37e24. Đọc yêu cầu attachment 5383c883-fbf3-4def-b6de-69a149d8ae13/Pasted text.txt. Không05B–F/06, không đổi durability/rate limit/graphics/audio/gameplay/dependency, không DB operator.

- [x] Workspace sạch ban đầu, đúng baseline, đọc AGENTS và tài liệu/API/architecture/gameplay/admin; khảo sát pipeline. Dùng Superpowers/Performance Optimization/Ponytail; phân công độc lập theo skill dispatching-parallel-agents.
- [x] Thu thập Windows hardware tối thiểu, không tài khoản/serial. Có browser và TikFinity đang chạy, không can thiệp tiến trình operator. Production build đạt.
- [x] Backend/DB runner: measured stages ngoài production, memory và file FULL/WAL, sizes1k/10k/100k, plans/queries/correctness.
- [x] WebSocket fixture runner: transportRTT/multi-client/reconnect/bounded overload100msg/s, không applicationping production.
- [x] Renderer/dashboard runner: bounded opt-in milestones browserclock, A..P, routes/viewport, querycounts/resources, không physicaldisplay/audio claims.
- [x] Root quick/full runner và environment, scriptsnpm, tests instrumentoff/bounds.
- [x] Chạy quick sau build, sửa lỗi. Chạy full từng module tuần tự để không tranh tài nguyên; durations thực tế ghi trong JSON. Không chạy regression song song full measurement.
- [x] Analyze metrics + unavailable/not-tested, bottlenecks có evidence, regression toàn bộ, docsSTATUS/PLAN/QA reports và Windows instructions. Không commit/push.

Phân công file: backend05a sở hữu backend.ts/database.ts, ws05a sở hữu websocket.ts, renderer05a sở hữu renderer.ts và opt-in browser hooks. Root sở hữu runner/environment/package/tests/reportdocs. Không chạy phép đo nặng đồng thời. Full matrix renderer chọn toàn A..P ở overlay1080, quan trọng A/J/L lặp3; game390 A/J/L lặp3; overlay390/game1080 idle/burst để kiểm cảroutes/viewports, công bố subset thay vì giả đã đo toàn tích88windows. Quick hỗ trợ matrix rộng với cửa sổ ngắn, không thay fullbaseline.