# SQLite milestone 01

Driver: `node:sqlite` bundled Node 24.12.0 (SQLite 3.50.4 trên máy đã test); ExperimentalWarning vẫn hiện thật. Không thêm SQLite npm package. DB mặc định `data/goat-tower-battle.sqlite`; thư mục data và `*.sqlite*` được .gitignore. Chỉ seed từ config/defaults.json khi DB mới, không ghi đè cấu hình đã lưu khi restart.

`GameStore` mở foreign_keys, WAL và synchronous=FULL, busy timeout 1000 ms. Migrations nằm trong `apps/server/src/db/migrations.ts`, phiên bản hiện tại **2**. Mỗi migration + seed chạy transaction; theo dõi bằng PRAGMA user_version và schema_migrations. Không downgrade, reset hoặc tự xóa DB; version mới hơn server sẽ báo lỗi và đóng connection.

Migration 2 chuẩn hóa các số visual cũ vượt giới hạn an toàn, giữ cấu hình hợp lệ, bổ sung tỷ lệ mặc định 115 VNĐ thực nhận/xu nếu thiếu. Thay đổi được audit `settings.safety-upgrade` kèm before/after và tăng revision trong cùng transaction. Không xóa round/event/streak/dedup hoặc reset thống kê.

| Table | Vai trò |
| --- | --- |
| settings | Singleton JSON settings được shared schema kiểm tra |
| core_meta | Revision và current_round_id bền vững |
| gift_rules | Rule JSON + archived; unique partial index gift_id khi enabled và chưa archived |
| rounds | Snapshot round, source/status/winner, target/initial/bricks và deadline auto-next; check clamp/status |
| event_ledger | Thứ tự commit, source+event_id UNIQUE để dedup, round FK, kết quả và rule snapshot |
| streak_state | PK source/user/key, round nguồn, gift identity, cumulative lớn nhất và finalized |
| pending_streaks | Ngữ cảnh bảo thủ cho combo thiếu key; không đoán delta; blocked khi đi qua pause/round boundary |
| session_stats | Hai bộ mock/tikfinity: giftQuantity/appliedQuantity, coin coverage và wins riêng |
| audit_log | Sửa config/rule, thao tác round/reset/restore/import và auto-next |
| schema_migrations | Phiên bản và thời gian migration |

JSON được bind vào prepared statements, không ghép input vào SQL. Các tên table history là whitelist nội bộ. Generated columns và check/unique/foreign-key constraints bảo vệ state chính. Mỗi unique event dùng BEGIN IMMEDIATE: đọc dedup → cập nhật streak/round/winner/stats → insert ledger → tăng revision → COMMIT. Nếu bất kỳ bước nào lỗi thì ROLLBACK toàn bộ; retry cùng event ID vẫn áp dụng được sau khi lỗi đã hết. Duplicate trả kết quả duplicate, không thêm ledger hoặc tăng revision.

Mutations chạy đồng bộ trên Node event loop, không có await trong transaction hoặc bản state in-memory riêng. Hai event đến cùng lúc được xử lý theo thứ tự commit; event sau winner được ignored. Timer server chỉ gọi tick kiểm tra FINISHED có deadline (100 ms); RUNNING không có timeout. Deadline được lưu, phục hồi trước khi listen để round quá hạn được mở tiếp đúng một lần. Tắt autoNext hoặc stop/reset hủy deadline; bật lại không hồi tố một deadline đã bị hủy.

History đọc theo trang, chưa có tác vụ xóa history/dedup tự động. Đây là lựa chọn giữ an toàn identity trong milestone 01; chưa chốt chính sách retention để tự xóa dữ liệu. Pending context có thể được dọn sau final đáng tin đã ledger, còn event identity luôn nằm trong ledger.

Khi server được dừng bình thường: ngừng timer/listen/WS, đóng các HTTP connection, gọi `sqlite.backup` tạo/cập nhật `<databasePath>.backup.sqlite`, rồi đóng DB. Backup được kiểm thử mở lại và giữ settings. Nếu bị kill cưỡng bức/mất điện thì hook shutdown không chạy; không tuyên bố có backup mới trong trường hợp đó. Không commit DB, backup, WAL/SHM hoặc nội dung ledger cá nhân.

Đường dẫn có thể override bằng biến `GOAT_DB_PATH` trước khi start, phục vụ test/local operator; không nhận đường dẫn qua API. Browser regression dùng `:memory:` và integration test dùng DB tạm riêng, không thay đổi DB operator. Tests kiểm tra restart với settings/rules/round/dedup/streak/wins, PRAGMA integrity_check, unique gift IDs và trigger giả lập lỗi ledger sau khi score/winner đã được tính để xác minh rollback.
