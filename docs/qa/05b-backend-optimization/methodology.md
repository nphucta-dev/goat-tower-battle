# Phương pháp 05B

Baseline code `5df5b65446305f38e0ec86fb1f891a3eff3ccdbc`. SHA256 QA05A và working tree lúc bắt đầu nằm trong `baseline-protection.json`. Năm file QA05A đã có sửa đổi trước nhiệm vụ; không sửa lại hoặc gán chúng cho phép đo 05B. Raw supervised 05A được giữ nguyên. Mỗi phép đo mới có run ID, clock, cấu hình, mode và hash riêng; không ghép cohort khác phiên thành PASS toàn bộ.

## Tải đọc production còn thiếu ở 05A

`readpressure.ts` chạy emitted production server/web, SQLite file QA riêng WAL/FULL, Edge headless thật. Seed 100k chia MOCK/TIKFINITY, provider session hiện tại được đọc từ API trước seed để thống kê không rỗng. Seed qua kết nối SQLite thứ hai, đóng trước interval; trigger INSERT của v3 cập nhật aggregate trong cùng transaction. Không mở hoặc migrate DB operator, không dùng fixture flag để bỏ guard memory và không kết nối TikFinity. Các receipt đều synthetic, không chứng nhận thu nhập thật.

Mỗi điều kiện idle/overlay-only/overview/statistics/history/mapping có 3 lượt, warm-up 10s (idle), đo 30s. Cùng target 10 MOCK/s, gửi tuần tự có timeout: blocking làm giảm tốc độ gửi thực; phải công bố planned, sent, committed, presentation, lost và unsent slots. Không giả cả hai phiên đều đạt target. Overlay foreground; Admin thực chạy ở tab nền, chịu chính sách timer của browser. Request, CPU, RSS, histogram Node bao gồm server + generator + probe. Đọc query/seed/screenshot nằm ngoài interval.

Đính chính scope visibility theo bằng chứng: `bringToFront()` chọn overlay nhưng trong Edge headless cả hai page có thể vẫn `visibilityState=visible`. Probe độc lập và các window after đầu tiên đều xác nhận overlay **visible**, Admin **visible**; vậy Admin thực sự tiếp tục poll các view được chọn, không phải lợi ích giả do ẩn toàn bộ Admin. Raw before cũ chưa ghi field visibility, nên không tự thêm field đã đo vào file đó; request counters của before chứng minh Admin đã chạy. Browser UI foreground và Page Visibility là hai khái niệm khác nhau. Hidden-browser pause được kiểm riêng trong E2E bằng fault injection property, không áp dụng thủ thuật đó trong benchmark.

Đồng thời dùng `monitorEventLoopDelay` resolution 1 và 10ms, đối chiếu idle và loaded cùng phương pháp. Không trừ hai P95 hoặc thay resolution để làm đẹp số. P95 thấp có thể che block dài ở P99/max. Protocol ping RTT và HTTP-request→presentation dùng cùng Node clock; không phải latency vật lý từ TikTok hoặc tới màn hình/loa.

## Database, hot path và WebSocket

Giữ các module 05A và số mẫu/thời lượng full tương ứng. `--output` là đường dẫn output chính xác, không tự thêm quick; `--only=database,backend,websocket` chọn cohort backend, không ngụ ý renderer full đã đo. Report công bố scope và các module bị loại. Quick chỉ kiểm smoke/oracle, không thay full.

`database.ts` vẫn seed hình dạng/ phân bố cũ; v3 INSERT triggers đảm bảo aggregate không rỗng. Oracle độc lập ở `tests/fixtures/provider-oracle.ts` giữ SQL cũ; kiểm quantityDelta, team rule snapshot, pending/quarantine, nguồn/session, missing coin, coverage, mapping/archive/import, restart và rollback. Không có cache doanh thu theo revision; coverage và tỷ lệ tiền đọc hiện tại mỗi lần gọi.

Phép đo migration bổ sung dùng DB v2 thật, backfill v3 một transaction, so hash dữ liệu gốc và oracle trước/sau. First query sau mở DB chỉ gọi **first observed read**, không khẳng định OS cold cache đã bị xóa. Warm reads và reads sau ingest đo riêng. Báo thời gian migration/startup/reopen và DB/WAL size; không tính seed vào ingest latency.

## Quyết định và phạm vi

- Giữ durability WAL/FULL, ledger UNIQUE(source,event_id), transaction và presentation sau COMMIT.
- Không dùng TTL cache cho thống kê tiền: tải liên tục sẽ invalidation liên tục, coverage còn có thể đổi mà không tăng gameplay revision. Hai projection bền vững bằng trigger giải quyết chi phí GROUP/JSON theo ledger; catalog lọc mapping hiện tại khi đọc, nên không cần cache mapping stale.
- Source-history index phục vụ WHERE source + sequence DESC + LIMIT/OFFSET. Không thay API phân trang; deep offset vẫn có chi phí tuyến tính theo offset.
- Không thêm rules/settings cache, worker, broker hoặc đổi WebSocket architecture khi chưa có evidence cần thiết. Không giảm 100 message/s rate limit hay validation để đạt số đẹp.
- Admin giữ 3 timer hiện có, 1 WS; status 1s độc lập aggregate. Dữ liệu ít đổi tối đa 15s, stats/history/recent khoảng 2s + tick, catalog tối đa 5s + tick khi view hiện. Mutation local invalidates ngay; browser hidden ngừng dữ liệu không thiết yếu, status/WS vẫn hoạt động. Request timeout 5s, abort/epoch loại response cũ; cache chỉ giữ một slot/resource.

Chưa đo OBS/TikTok LIVE/latency vật lý/soak dài hạn; không coi headless là nghiệm thu môi trường phát sóng. Không thay graphics, camera, audio architecture hoặc gameplay.

Lượt after đầu tiên thất bại ở setup (0window), giữ trong `failed-readpressure-setup/` và log tương ứng. Tái hiện18request rồi block đồng bộ6,5s làm socket keep-alive timeout5s bị dùng lại và ECONNRESET; control1request không lỗi. Sửa runner chỉ đóng setup connections trước seed; measured HTTP vẫn dùng default keep-alive. RED/GREEN tái hiện nằm ở keepalive-seed-reproduction-18.json/keepalive-seed-green.json. Không retry mutation hoặc bỏ qua lỗi, không sửa timeout/security backend. Lượt mới có runID/output riêng.
