# QA04 — TikFinity offline và hồi quy00–03C

Ngày2026-12-01, baseline `2e6a59e`, Windows x64, Node24.12.0/npm11.6.2, Microsoft Edge headless production WebGL, Phaser3.90.0 giữ nguyên. Không commit/push. Không dùng DB operator; integration/E2E dùng SQLite memory và mock WebSocket loopback ở cổng ngẫu nhiên. Server E2E dùng3019 vì3001 đang có listener; không dừng tiến trình của operator.

## Kết quả đã chạy

| Lệnh | Kết quả |
| --- | --- |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0, gồm tests/config TypeScript strict |
| `npm.cmd test` | Exit0,44/44 unit/smoke/integration |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0, build production +9/9 Playwright Edge, khoảng1,6phút |
| Smoke script demo bằng Node child process/WS client | Exit0; mock-tikfinity.mjs phát gift có marker fixture:true tại loopback21213, helper đã đóng |
| `git diff --check` | Exit0, có nhắc LF/CRLF của Git trên Windows |

Build nằm trong script test:e2e và đã chạy thật. Log ở [e2e-results.txt](e2e-results.txt). Warning còn lại: node:sqlite experimental, Phaser chunk khoảng1,214MB minified/325KB gzip, NO_COLOR/FORCE_COLOR của runner. Không hạ giới hạn để bỏ cảnh báo. Lỗi được sửa trong vòng kiểm thử: select mapping dùng locator role/label chính xác; khai báo optional qaAudioContexts của harness phải nhất quán để typecheck; catalog chưa mapping phải gồm receipt ignored trước START; operator disconnect sau nhận dữ liệu phải đánh dấu coverage thiếu.

## Bao phủ

- Adapter yêu cầu ID/user/time đáng tin, profile legacy flat; thiếu group/final cho streak bị loại, nested/unsupported payload không đoán. Fixture marker bị từ chối ở mode thường. Unit test coin opt-in xác minh20xu→2.300VNĐ ở tỷ lệ115, per actor team kể cả kỹ năng phá clamp; missing coin và gap cho tổng null. Đây là receipt synthetic, không phải doanh thu thật.
- Mock TikFinity WebSocket thực sự mở local và provider kết nối tới nó: source exclusion, connect/disconnect/reconnect, unknown Gift ID trước START, mapping thủ công, combo1→2→5→5final chỉ tổng5, duplicate, count cũ, hai người cùng quà và hai phe, reconnect trong combo. Kiểm quà lúc pause/stop/finished/auto-next và timestamp trận cũ; payload invalid/unsupported/oversize không cộng điểm. Public presentation sau commit không chứa username.
- Dashboard browser chọn source, connect, map Gift ID mới nhận, nhận điểm10, đếm duplicate/error, ngắt vẫn giữ TIKFINITY rồi chọn MOCK khi đã dừng; kiểm không overflow390px. Không giả LIVE CONNECTED. Rule CRUD/restore/import/export và lịch sử được hồi quy bằng suite dashboard hiện có.
- Overlay ẩn AUDIO ENABLED sau kích hoạt; suspend AudioContext thật rồi kiểm nút ENABLE AUDIO xuất hiện và resume ẩn lại. Victory ưu tiên khi pool4voice đầy, không vượt4. Regression sáu soundKey, volume/mute, khóa giữa tab, reset/reconnect không phát lại âm thanh. Ghi canvas+Web Audio stream, không microphone.
- Hai HUD kiểm0/1/999/10,000/100,000/1,000,000; font đo thực≤152px theo tolerance cho vùng150px. Đã mở ảnh1080 và390 để kiểm bằng mắt, gồm Ronaldo1,000,000; số/BRICKS không chạm viền/nguyệt quế. Hai camera độc lập, xây/phá hai phe, single/combo/super, burst10.000, net-zero build/break, reset/reconnect/victory/auto-next, tiếp xúc bệ và cap40brick+2drop+120particle được hồi quy.

## Ảnh và video

- [provider-dashboard.png](provider-dashboard.png), [provider-mobile.png](provider-mobile.png): dashboard fixture, phiên bản1.7.0 do operator khai, socket local và LIVE chưa xác minh.
- [hud-1000000-1080.png](hud-1000000-1080.png), [hud-1000000-390.png](hud-1000000-390.png), [hud-ronaldo-1000000-390.png](hud-ronaldo-1000000-390.png): số lớn hai phe; các file hud-0/1/999/10000/100000 còn lại cùng thư mục.
- [overlay-1080x1920.png](overlay-1080x1920.png), [overlay-390x693.png](overlay-390x693.png): runtime responsive. Ảnh bootstrap production-overlay có thể còn nút ENABLE AUDIO vì chưa cấp quyền; đây là trạng thái cần giữ nút.
- [gameplay-with-audio.webm](gameplay-with-audio.webm): demo có audio track tổng hợp. single-build/combo-build/super-build/break/victory.webm và frame PNG là hồi quy hiệu ứng hiện có, không phải TikFinity LIVE.
- effect-budgets.json:40normal brick,2drop,72particles quan sát trong burst,195objects. frame-sample.json:89rAF interval ngắn sau burst, mean≈16,66ms/p95≈17,10ms. Không phải benchmark OBS, GPU hoặc soak dài. pedestal-contact.json: gap landmark0px ở các mẫu; không thay asset/anchor/camera.

## Nguồn, giới hạn và việc cần nghiệm thu

[TikFinity Event API](https://tikfinity.zerody.one/de/tiktok/dapi) công bố endpoint ws://localhost:21213/ và envelope event/data. Profile đã test dựa [README TikTok-Live-Connector v1.1.9](https://github.com/zerodytrash/TikTok-Live-Connector/blob/v1.1.9/README.md), không chứng minh TikFinity Desktop1.7.0 dùng SDK/schema này. **Owner báo1.7.0; chưa có app/listener hoặc payload sanitized thực để xác minh.** Default trustCoins=false; ý nghĩa diamondCount mỗi quà trên phiên bản thật vẫn chưa được xác minh. LIVE luôn unverified, không suy từ socket.

Mọi dữ liệu quà/provider trong QA đều synthetic, marker fixture:true, ID/user tự đặt và DB memory. Fixture coin/income API luôn null; unit test công thức tách riêng không tạo doanh thu production. Không có quyền truy cập TikTok, không LIVE, không tặng quà và không kiểm OBS thật. Cần kiểm profile bằng payload sanitized/version thực khi có sẵn; không cần phát LIVE/gửi quà để hoàn thành fixture milestone. Không tự xóa history/dedup để làm coverage đầy đủ. Lịch sử dài hiện dùng SQL tổng hợp khi đọc, chưa chạy soak/benchmark quy mô dài.

Chủ dự án vẫn cần nghiệm thu nghe/nhìn trên thiết bị/OBS và quyền thương mại asset; không tự coi QA offline là nghiệm thu đó. Web Lock chỉ trong cùng origin/profile, operator tránh bật audio ở nhiều browser/profile/OBS. Không triển khai05/06. Hướng dẫn Windows và demo fixture ở [README dự án](../../../README.md#kết-nối-tikfinity-trên-windows).
