# Read pressure trước tối ưu

Lệnh đã chạy: `node scripts/benchmark/readpressure.ts --full --output=docs/qa/05b-backend-optimization/before-readpressure --production-root=qa05b-readpressure-baseline --size=100000`.

Run `05b-readpressure-7782fe95-848a-43b6-9200-d2554c4bfd99`, 03/12/2026 07:37:49–07:50:25 Asia/Bangkok. Bản emitted server/web được build trước khi sửa backend/Admin và giữ tại cây `qa05b-readpressure-baseline`. SHA256 nằm trong JSON; bản runner thực tế nằm trong `readpressure-runner.ts.txt`. Đây là phép đo mới QA05B, không ghi đè QA05A. Source và Node harness dùng cùng process; không coi HTTP ingest là core-only latency hoặc send→presentation là độ trễ vật lý màn hình.

100.000 ledger synthetic, 50.000 event thuộc phiên provider hiện tại; 10.000 quà chưa mapping; 50 hàng history source đầu tiên. Fixture lịch sử không replay score. DB tạm dùng WAL/FULL; không bật fixture-mode TikFinity, không kết nối provider. Quà trong cửa sổ đo đi qua API MOCK bình thường, COMMIT thật, snapshot/presentation WS thật và overlay/Admin production bằng Edge headless. Mỗi điều kiện idle/overlay/overview/statistics/history/mapping có 10s ổn định không phát quà và 30s đo, lặp 3 lần. Browser overlay ở foreground; Admin chịu chính sách background timer của browser.

API warm mean (10 mẫu): provider stats 286,444ms; unmapped 274,053ms; history source 131,013ms. Lần đầu quan sát lần lượt 293,309/281,252/126,283ms; không khẳng định là cold OS cache.

Overlay-only gửi đủ 300/300 slot ở mỗi lần; Admin chỉ gửi 148–156/300 slot, vì generator cùng event loop bị synchronous read chặn. Các slot chưa gửi được ghi riêng; không tuyên bố đạt 10 quà/s khi mở Admin. Tổng thực gửi 2.737 = committed = presentation nhận; không lost/rejected/timeout/disconnect. Ledger cuối 102.737, integrity_check `ok`; từng cửa sổ đối chiếu chính xác revision, thống kê và điểm hai phe.

Admin ingest HTTP P95 cao nhất 600,911ms. Loop resolution 1ms có P95 khoảng 16ms nhưng P99 khoảng 583–595ms khi mở Admin; idle P95 khoảng 16,1ms và P99 khoảng 16,5ms. Không trừ idle percentile hoặc kết luận toàn bộ 16ms do blocking; tails chứng minh các đợt chặn riêng. Chi tiết đủ mean/P50/P95/P99/count trong raw JSON. Các cửa sổ idle có zero event được gán correctness `null`, không PASS giả.

Kiểm tra runner: self-check thống kê, empty-values và từ chối zero-event/lost-event thực chạy khi vào suite; smoke 1k đủ 6 cửa sổ và 100/100 event; ESLint riêng file đạt. Typecheck riêng tools thời điểm này còn lỗi trong `tests/unit/read-models.test.ts` do trường `finalTrusted` của test đang được root hoàn thiện; không có lỗi runner sau khi đổi type state.

Harness thử đầu tiên đặt bản capture trong `.qa05b-readpressure-baseline`: Express sendFile từ chối dot-directory, dừng ở trang overlay sau idle smoke. Đã đổi tên capture thành `qa05b-readpressure-baseline` và chạy lại smoke thành công. Đây là lỗi setup harness, không phải lỗi production game hoặc số liệu pass. Lượt setup đó bị dừng bằng Ctrl+C; một thư mục QA tạm còn lại được xác minh đường dẫn tuyệt đối dưới system TEMP, tên `goat-readpressure-8WsyDc`, rồi xóa riêng ngày 04/12. Không đụng DB/operator. Các lượt hoàn tất tự close server/browser/socket và xóa DB tạm trong finally.

Tên condition `idle-no-browser` nghĩa là không có trang overlay/Admin; browser process vẫn đang mở nhưng chưa có trang đo. Control vẫn có ping WS, timer server và generator kiểm tra lịch, vì vậy đây là idle của harness đồng nhất, không phải process Node trống tuyệt đối.

Chưa đo 1m/OBS/TikTok LIVE, GPU, độ trễ loa/màn hình hoặc CPU riêng process server; CPU/RAM là scope server+generator+instrumentation.
