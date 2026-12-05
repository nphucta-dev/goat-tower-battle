# Review 05B

Read-only review theo yêu cầu 05B trên working tree HEAD `5df5b65446305f38e0ec86fb1f891a3eff3ccdbc`. Không merge/commit/push.

- Không phát hiện lỗi production quan trọng ở backfill/trigger, SQL semantics, source guard, atomicity, recent activity hoặc audio save fence trong vòng review.
- P2 phát hiện: runner còn mặc định ghi QA05A và chấp nhận explicit output vào baseline. Đã bổ sung regression RED rồi sửa default05B/chặn đích baseline, kể cả thư mục con; report CLI cùng dùng guard. RED/GREEN runner lưu trong QA này.
- Review nghi ngờ Admin tab nền có thể bị ẩn hoàn toàn trong benchmark. Đã kiểm thực tế: Edge headless trả cả hai page visible; các window after ghi visibility thật và vẫn có REST polling. Không suy Page Visibility từ bringToFront. Before chưa lưu field này; giữ nguyên raw, có counters cho thấy polling hoạt động.
- Hàng recent nguồn cũ có thể còn hiện dưới nhãn nguồn mới nếu API lỗi: đã RED rồi source-tag kết quả, E2E mới đạt trong bộ20case.
- Audio save cần fence/invalidate GETsettings đang chạy: root controller nhận callback audioSaved; giữ AudioPanel/audio engine, có E2E held response sau PATCH kiểm slider và backend cùng43.
- Bảo vệ baseline: 208file trong manifest đã đối chiếu SHA256, không mismatch trong vòng review. Năm QA05A dirty files có trước task được giữ nguyên.

Giới hạn review: không thay thế oracle/migration/regression thực tế; full benchmark sau sửa đang được kiểm riêng. Không kiểm chứng TikFinity payload thật, LIVE, OBS, OS timer resolution tuyệt đối hoặc soak dài hạn.
