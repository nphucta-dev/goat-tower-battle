# Backend và SQLite 05A

`runBackend({ full, output })` và `runDatabase({ full, output })` trả object JSON và ghi lần lượt `backend-results.json`, `database-results.json` vào thư mục `output`. Hai module không tự chạy khi import. Node 24 chạy TypeScript source trực tiếp; `@goat/shared` phải được build trước. Không thêm dependency.

Skill đã tham khảo: `C:/Users/ASUS/.agents/skills/performance-optimization/SKILL.md` (đo trước, xác định phạm vi metric); router dự án `.agents/skills/router/SKILL.md`. Không sao chép mã/asset bên ngoài.

## Backend

- Pipeline fixture synthetic trong tiến trình: JSON parse → `normalizeTikfinity` thật (gồm schema validation) → `GameEngine.ingest` thật → snapshot `engine.state()` → JSON serialization. Fixture có nhãn trong input; không kết nối TikTok hoặc TikFinity thật.
- Rate 0/1/10/25/50/95/125 message/s; mỗi mức chạy riêng trên disk WAL/FULL và memory control. Full warmup 10s, đo 30s, lặp 3 lần; quick warmup 100ms, đo 1s, lặp 1 lần. Tổng thời gian full backend danh định khoảng 28 phút. Không suy ra maximum throughput từ mức cao nhất.
- Scheduler giữ deadline xác định, ghi độ trễ lịch gửi và actual rate. Generator cùng tiến trình nên không tương đương nguồn tải độc lập khi event loop bị nghẽn. Không có application queue bất đồng bộ ở bài này; backlog 0 chỉ trong phạm vi xử lý đồng bộ. Mức 125/s ở đây không đi qua provider rate limiter. Overload protection phải được đối chiếu suite WebSocket riêng.
- Warmup dùng ID/streak namespace riêng, rồi reset/start round bên ngoài khoảng đo. Ledger và thống kê warmup giữ nguyên, correctness đối chiếu delta; không xóa dữ liệu warmup để làm trống DB.
- Vòng fixture 16 message: single build hai phe; cumulative 1→2→5→5 final; 3 out-of-order; duplicate ID; unmapped; invalid JSON; finalized cumulative6 quarantine; attack; build10; MOCK source mismatch; super build hai phe. Rate thấp có thể chưa đủ một vòng; coverage đầy đủ xuất hiện ở rate≥25 trong quick và các mức full đủ message.
- Oracle số gạch tính bằng số học độc lập từ rule amount/action/team, clamp theo target; không gọi `applyGift` để suy expected. Mỗi message assert status, quantity delta, brick delta; kết thúc assert round/winner/source, ledger/revision, gift/applied quantity, MOCK statistics tách biệt. Combo no-new-quantity vẫn có ledger và revision mới; duplicate không tạo ledger/revision.
- `validationStandalone` và `gameCoreStandalone` gọi schema và pure core thật ở microbenchmark riêng. Chúng không phải thời gian tách bên trong ingest. `engineIngest` bao gồm validation/core/transaction/presentation; không báo core bên trong ingest hoặc validation bên trong ingest bằng số 0.
- CPU, ELU, event loop histogram 1ms và memory thuộc **tiến trình Node runner** chứa generator + engine + instrumentation; không phải process backend HTTP độc lập hoặc tổng ứng dụng. Memory peak lấy mẫu sau message, idle có start/end; không phải continuous OS peak. Event loop metric là độ trễ histogram Node, không phải request latency.

## Instrumentation chỉ trong runner

`instrumentStore` bọc method của đúng instance `GameStore`/`DatabaseSync` tạm, khôi phục trong finally. Không sửa source production, không thêm timer/listener hoặc protocol production. `prepare` được bọc bằng Proxy và gọi native method bằng đúng receiver. Không cache prepared statements để làm đẹp production path.

- `statementPrepare`: sqlite prepare thật, tách khỏi execution.
- `dedupLookup`, `streakLookup`/`streakUpdate`, `giftRuleQuery`, `roundRead`/`roundUpdate`, `statsRead`/`statsUpdate`, `settingsQuery`, `ledgerInsert`, `auditWrite`, `metadataQuery`: execution của lệnh SQL thật do production method gọi.
- `begin`, `commit`, `rollback`: sqlite exec thật. `transactionIncludingCommit` bao gồm BEGIN, callback, COMMIT và nested SQL. Các stage lồng nhau **không cộng lại** thành total.
- Series có count/min/max/mean toàn bộ mẫu, nearest-rank P50/P95/P99 từ reservoir xác định tối đa 30.000 mẫu mỗi series. Dưới 100 mẫu có ghi chú tail percentile ít ý nghĩa; không bỏ outlier. Giới hạn payload/queue/rate của production giữ nguyên.
- Load loop giới hạn 15s quá duration; query/seed DB giới hạn 120s mỗi nhóm, ingest DB30s. SQLite production busy timeout1s giữ nguyên. Finally đóng DB trước khi xóa thư mục `goat-benchmark-*` vừa tạo trong system temp; kiểm tra absolute path trước recursive cleanup. Không truy cập DB operator.

## SQLite

- Mỗi size1k/10k/100k và mỗi loại storage có một DB mới, migration/schema thật. Không chạy1m mặc định để giới hạn tài nguyên.
- Disk kiểm tra `journal_mode=wal`, `synchronous=2` (FULL). Memory control vẫn `synchronous=2`; SQLite in-memory trả `journal_mode=memory`, không ghi nhãn WAL. Không checkpoint chủ động giữa các phép đo; WAL autocheckpoint mặc định hiện tại được ghi lại. Bytes DB/WAL lấy trước close; memory dùng logical page count × page size riêng.
- Seed dùng prepared inserts10.000 row/transaction, `EventResult` JSON shape, 50% nguồn mỗi loại, overall80% applied/10%ignored/10%unmapped; 100 synthetic users, streak mỗi5message, audit mỗi20message, catalog default10rule với ID quà synthetic. Thống kê seed cập nhật một lần. Seed không replay engine, không dùng để suy per-gift latency; một round không mô phỏng toàn lịch sử nhiều round. Source/status có tương quan có chủ đích, được ghi trong output.
- Query warmup2 lần mỗi operation ngoài đo. Full30/quick5 mẫu đọc; full300/quick32 message ingest thật theo combo1→2→5→5. Ingest + transaction/COMMIT đo sau seed. Kiểm tra integrity và oracle score/stats/ledger/revision cuối mỗi size.
- Query plan lấy SQL bằng wrapper từ **method production thực sự được gọi**: `GameStore.history/rules/settings/json` và `TikfinityProvider.unmapped/stats/incomeComplete`. Không gọi `connect()` trên provider. EXPLAIN dùng placeholder representative bindings; nó không chạy query và không nằm trong latency.
- Query history source/deep offset, JSON aggregate provider stats/unmapped, rules sort, dedup/streak PK được ghi SQL + `EXPLAIN QUERY PLAN`, danh sách scan/index/temp B-tree/JSON extraction. `fullScans` là scan không có `USING INDEX`; scan bằng index vẫn có thể O(N), phải đọc plan và latency thực tế.
- Deep offset dùng offset `size-50` với source filter chỉ có nửa ledger, có thể trả rỗng; nó đo chi phí skip/scan đến offset đó. Không nhầm số row returned với số row đọc.
- `prepareOnlyDuplicateLookup` vs `executeOnlyDuplicateLookup` dùng cùng SQL actual dedup. Chi phí settings/rules lặp lại trong ingest thấy qua SQL count + prepare count; public query benchmark gồm prepare/JSON parse/schema validation thật.

Chỉ đề xuất index/cache/worker/polling cho milestone sau khi đối chiếu số liệu thật. Không kết luận SQLite là bottleneck chỉ do synchronous API; không thay schema/index/durability trong05A.
