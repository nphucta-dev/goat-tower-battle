# Query evidence 05B

SQLite file WAL/FULL, mean ms; sample count/P50/P95/P99 và EXPLAIN nằm trong database-results.json. Không suy bottleneck từ tên công nghệ.

| Event rows | Provider stats | Unmapped | History source |
| --- | --- | --- | --- |
| 1000 | 0.228 | 0.145 | 0.418 |
| 10000 | 0.113 | 0.081 | 0.249 |
| 100000 | 0.220 | 0.140 | 0.396 |

Projection đã thay GROUP/JSON trên ledger trong các query P1. Trade-off ghi/index, readpressure thực, event-loop idle/load và target còn thiếu phải đối chiếu comparison.md ở QA05B; không tái dùng kết luận P1 của baseline như kết quả mới. Deep offset vẫn tuyến tính theo số hàng bỏ qua. Các module không nằm trong scope không được coi là đã đo.
