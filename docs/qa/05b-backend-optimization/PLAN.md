# 05B — Kế hoạch và tiến độ

Baseline: `5df5b65446305f38e0ec86fb1f891a3eff3ccdbc`. Chỉ QA SQLite tạm; không chạy migration trên DB operator, không commit/push.

- [x] Đọc yêu cầu và tài liệu, xác nhận HEAD; lưu SHA256 toàn bộ QA05A và danh sách 5 file đã sửa từ trước.
- [x] Bổ sung output/provenance/scope runner; default05B và chặn cả explicit output vào QA05A. RED/GREEN guard đã chạy.
- [x] Tái hiện production readpressure ledger100k18windows trước sửa; overlay-only và overlay + Admin.
- [x] Regression RED aggregate/backfill/rollback, Admin polling/recent/source error; bổ sung audio stale-read và COMMIT fault.
- [x] Tối ưu P1: projection trigger/backfill atomic, SQL oracle cũ, index history/mapping/audit/round.
- [x] Đo full75oracle records của cohortbackend/database/WebSocket; before/after readpressure18windows và migration1m. Eventloop calibration idle/resolution1/10/20 riêng, không đổi Windows settings hoặc trừ quantiles.
- [x] Lint/typecheck/build,58unit/integration và20E2E exit0; mở ảnh overlay1080/390 thật. Tooling cuối đã chạy lại sau helper/typeannotation/rateguardtests.
- [x] Review, cập nhật STATUS/PLAN/ARCHITECTURE/API/README, đủ artifacts và báo trade-off/target chưa đạt.

Hoàn tất kỹ thuật05B ngày05/12/2026. Không đồng nghĩa đạt mọi performancebudget: corefilemaxP95 và eventloopP95 còn vượt target; xem README/comparison/bottlenecks. Không OBS/LIVE hoặc soak. DB operator và baselineQA05A được giữ nguyên; không commit/push hoặc triển khai05C–F/06.
