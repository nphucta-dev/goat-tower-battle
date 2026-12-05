# Bottleneck sau tối ưu 05B

| Ưu tiên | Bằng chứng | Kết luận và giới hạn |
| --- | --- | --- |
| P1 đã giảm | DB100k stats300,501→0,220ms; catalog348,278→0,140ms; historysource130,394→0,396ms,30mẫu/case | Projection và index loại tổng hợp JSON lặp trên ledger. Không đồng nghĩa mọi read là O(1): catalog phụ thuộc số Gift ID và mapping, deepOFFSET vẫn tuyến tính. Seed catalog hữu hạn, chưa stress hàng triệu Gift ID độc nhất. |
| P1 readpressure đã giảm | Admin requests giảm87,7–93,3%; HTTP ingest maxwindowP95 với Admin601→tốiđa18,41ms; AdminloopP99max595,07→16,39ms | Cùng target10MOCK/s, before bị blocking nên chỉ gửi2737 còn after4500. Cả hai afterpagevisible, không đạt kết quả bằng ẩn toàn bộ Admin. |
| P1 còn chưa đạt target | Fullcorefile maxcaseP95 5,697→13,504ms; worstcase50/s rep2 COMMITP95 12,398ms, maxCOMMIT210,648ms | Regression thật phải giữ trong báo cáo; chưa đạt tham chiếu≤5ms. LedgerINSERT gồm trigger P95≈0,099ms ở case đó, memorymaxP95≈1,062ms. Không đủ bằng chứng quy toàn bộ tail cho trigger; cần thí nghiệm paired I/O/COMMIT cùng điều kiện trước khi chọn sửa tiếp. Không giảm FULL/WAL hoặc transaction. |
| P2 timer nền | Idle calibration200wait/target: yêu cầu1/10ms thựcmean≈15,42/15,57ms;20ms≈31,10ms; ELU≈0,7% | Hỗ trợ effective scheduling/timerfloor, không phải nativequery Windows timer resolution. Targeteventloop10ms chưa đạt; không trừ idle hoặc đổi resolution để PASS. |
| P2 write amplification | DB100k ingestP95 1,847→2,354ms; logical1m DB tăng≈2,98%; migrationstartup1m≈11,735s | Trade-off được giữ vì primaryreadpressure cải thiện lớn và correctness/atomicity được bảo toàn. Không gọi mọi metric đều tốt hơn. |
| Mạng giữ ổn định | /ws RTT P95 0,202ms,fixture-provider0,376ms,824mẫu mỗi hướng | Trong target5ms. Chênh lệch nhỏ không chứng minh có tối ưu protocol; server/sync/PresentationGate không đổi.125/s bị rate-limit ngắt, không đạt throughput125. |
| Chưa đo | OS-cold disk, OBS/TikTok LIVE,physicaldisplay/speaker,soak8–12h,perprocessGPU/VRAM | Không thay bằng số0 hoặc khẳng định ổn định dài hạn. ColdSQLiteconnection đã đo riêng, OSfilecache không flush. |

Không triển khai05C–F/06. Đề xuất05C chỉ dựa evidence hiện có: đo headed/OBS và active-effect frames trước khi chỉnh renderer; không giảm chất lượng03D hoặc suy GPU là nguyên nhân từ tên hiệu ứng. COMMITtail còn lại là rủi ro backend được công bố, không sửa bằng thay kiến trúc hoặc tắt durability trong milestone này.
