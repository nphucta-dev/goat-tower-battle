# Milestone 01 — kế hoạch và quyết định triển khai

Nguồn luật: GAMEPLAY.md; phạm vi: prompts/01-CORE.md. Không sửa defaults, frontend, renderer hay connector thật.

1. RED/GREEN core thuần TypeScript: snapshot target/initial, state machine, build/break clamp, winner duy nhất, không deadline trận.
2. RED/GREEN SQLite: migrations/WAL/constraints, settings/rules/rounds/ledger/streak/stats/audit; transaction commit/rollback, restart và backup.
3. RED/GREEN engine: xử lý đồng bộ theo thứ tự gọi (Node single event loop), event identity theo source+id, streak theo source+key, ignored/quarantine có ledger và không hồi tố. Auto-next có deadline bền vững, clock inject được cho tests.
4. RED/GREEN API/mock: strict schemas, JSON 16 KiB, pagination, confirmations, localhost guards giữ nguyên. Không nhận normalized live event từ HTTP. Mock ép source=mock, seed xác định và ID riêng; thống kê và thắng theo source.
5. Lint/typecheck/unit/integration/build và regression browser skeleton. Review, sửa lỗi, cập nhật STATUS/PLAN/README/API/Database.

Quyết định để làm rõ phần đặc tả chưa mô tả chi tiết:

- SQLite đồng bộ + transaction BEGIN IMMEDIATE tuần tự hóa mutations; không tạo queue async không giới hạn. Backend đọc state từ DB, không giữ bản điểm riêng trong renderer.
- Source của round cố định lúc start; không đổi provider khi RUNNING/PAUSED. API mock từ chối nếu cấu hình không phải mock. Không có connector TikFinity ở mốc này.
- Streak được gắn với round lúc thấy lần đầu (kể cả pause/finished). Mọi cumulative đã thấy đều được tiêu thụ ngay cả khi ignored, ngăn đợt cũ cộng vào trận mới. Event timestamp trước start không tác động round mới. Identity/dedup không bị xóa theo pagination/history.
- Thiếu streak key: non-final chờ; chỉ final có finalTrusted=true và event ID ổn định mới tính; final không đủ danh tính thì quarantine. Không suy đoán coin.
- Target/initial lưu cho trận kế; autoNext tắt hủy deadline, bật không hồi sinh round đã STOPPED/IDLE. Auto-next kiểm tra deadline persisted; không có timer giới hạn trận RUNNING.
- History được phân trang, chưa tự xóa ledger/dedup. Không thêm chính sách retention xóa dữ liệu chưa được chốt.
- API/WS bootstrap giữ phục vụ skeleton; WS game synchronization thuộc mốc 02.

Kết quả: cả 5 bước hoàn tất, 30/30 unit/smoke/integration, lint/typecheck/build và Edge dev/production đạt; bảng lệnh, file và giới hạn trong STATUS.md. Review tìm lỗi precision timestamp, đã sửa bằng canonical UTC và regression RED→GREEN. Keyless pending qua pause/round dùng pending context chỉ để quarantine, không giả lập identity hoặc cộng delta suy đoán. Import có body cap 1 MiB riêng, không cố định số rule; API khác 16 KiB.
