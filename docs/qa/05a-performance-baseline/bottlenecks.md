# Bottleneck evidence 05A

Các số sau là mean ms của query thực tế, cùng schema, DB file WAL/FULL. Không cộng các span lồng nhau.

| Event rows | Provider stats | Unmapped | History source |
| --- | --- | --- | --- |
| 1000 | 2.066 | 2.851 | 0.999 |
| 10000 | 31.115 | 34.331 | 13.263 |
| 100000 | 300.501 | 348.278 | 130.394 |

| Ưu tiên | Evidence/module | Điều kiện/ảnh hưởng | Đề xuất và rủi ro | Mốc |
| --- | --- | --- | --- | --- |
| P1 | database-results queries/plans; TikfinityProvider.stats/unmapped + useProviderController | JSON aggregate/scan tăng theo ledger; polling1s có thể chặn eventloop khi history lớn. Đây là evidence query, chưa là end-to-end dashboard100k thử tải | Đo API với largeledger, cache/aggregate theo revision; cân nhắc index đúng plan. Rủi ro stale data/migration/write amplification; giữ atomicity |05B |
| P2 | GameStore.history source/deepoffset + useAdminController | Source filtering/deep offset tăng chi phí; REST batch theo revision có thể lặp aggregate; không suy từ SQLite đồng bộ rằng mọi ingest chậm | Đánh giá indexed/keyset pagination và tách read cadence; giữ API/history semantics, không xóa ledger/dedup |05B |
| P2 cần đối chiếu frame | renderer-results per scenario/dashboard | Chỉ kết luận CPU/GPU khi có evidence; headless WebGL không đại diện OBS | So sánh cùng scene headed, xem longframe/tween/particle correlation; không giảm chất lượng để làm đẹp số |05C |
| P3 | GameStore.rules JSON order/tempBtree + statementPrepare | Hiện10rule; chi phí nhỏ phải so với ingest và queries lớn trước | Cache prepared statements/rules có invalidationtransaction; chưa tối ưu trong05A |05B |
| P2 functional/source | Overview recent dùng m.events phụ thuộc historySource/offset | Hoạt động gần đây là3row trên trang lịch sử hiện tại, không luôn là mới nhất | Tách recent/querycache ở yêu cầu sau; không redesign trong05A |05B/05F |

05D: hiển thị metric với scope/clock/sample count rõ.05E: stress/stability lâu hơn và recovery; không suy từ short run.05F: headed/OBS và release trên Windows. Không xác nhận GPU bottleneck hoặc kiến trúc mới từ suy đoán. P0 chỉ ghi nếu oracle/ledger/security thất bại thực tế; xem correctness-results và regression.
