# 05A — phương pháp renderer và dashboard

`runRenderer({ full, output, headed? })` dùng web/server production đã build, `startServer` trên cổng QA ngẫu nhiên, SQLite `:memory:` mới và MOCK có nhãn TEST MODE. Không kết nối server operator hoặc TikFinity đang chạy. SQLite memory ở đây phục vụ cô lập renderer; chi phí ghi đĩa phải lấy từ suite database riêng.

Chạy toàn bộ tuần tự bằng `npm.cmd run benchmark:quick` hoặc `npm.cmd run benchmark:full`. Chạy riêng sau khi build: `node scripts/benchmark/run.ts --only=renderer` hoặc `node scripts/benchmark/run.ts --only=renderer --full`; thêm `--headed` để mở Edge riêng. Không chạy đồng thời với các phép đo khác. Kết quả headed/headless và quick/full cần lưu riêng khi so sánh; runner hiện dùng cùng vị trí output theo full/quick.

## Coverage

| Chế độ | Lane | Kịch bản | Lặp | Warm-up / cửa sổ đo |
| --- | --- | --- | --- | --- |
| Full | overlay, viewport 1080×1920 | A..P | A/J/L ×3; còn lại ×1 | 10s /30s |
| Full | game, viewport 390×693 | A/J/L | ×3 | 10s /30s |
| Full | overlay390, game1080 | A/L | ×1 | 10s /30s |
| Full | dashboard6điều kiện | overlay-only, overview, statistics, history, mapping, navigate-10 | ×1 | 10s /30s |
| Quick | cả4tổ hợp route/viewport | A..P | ×1 | 150ms /900ms |

Canvas nội bộ luôn1080×1920 và được assert. Full chọn35cửa sổ renderer, không phải tích chéo đầy đủ88cửa sổ; coverage subset được ghi trong JSON. Quick là smoke, không đủ thời gian/lặp để dùng làm baseline FPS, resource hoặc latency. O đợi auto-next5000ms thật nên quick có elapsed dài hơn900ms. Navigation đợi đủ10mục nên cửa sổ quick này cũng có thể dài hơn yêu cầu; đọc `elapsedMs` thực.

Warm-up làm nóng scene ở trạng thái đứng yên, chưa prewarm riêng mọi hiệu ứng. Vì vậy first-use hitch của từng FX vẫn có thể xuất hiện trong cửa sổ đo. A idle; B single; C combo; D super; E/F break nhỏ/lớn; G victory; H hai build đồng thời qua hai HTTP request; I build+attack; J hai phe10message/s được pace theo đồng hồ Node; K bắt đầu995để qua rebase1000; L một message quantity10000, không phải10000message; M reset và N đóng socket khi animation còn chạy; O auto-next; P reduced motion.

## Pipeline và clock

- `live.ts`: T5 được chụp ở đầu callback message, sau đó gắn vào identity sau parse/validation. Đo gate accepted/rejected trên event đã validate.
- `PlayScene.ts`: `rendererApplied` sau applySnapshot/update HUD; `rendererPresented` sau BattleEffects nhận presentation hợp lệ.
- `GamePage.tsx`: hook Phaser `POST_RENDER`, không phải callback rAF tự tạo. Snapshot và presentation có mốc first postrender riêng để tránh lấy nhầm một frame HUD đã render trước khi FX đến.
- `audio.ts`: `audioScheduled` sau khi `AudioBufferSourceNode.start()` thực sự được gọi. Event bị mute/block/cooldown không có mốc schedule. Đây không phải thời điểm âm thanh ra loa.
- Mọi hiệu browser dùng cùng `performance.now()` của tab. Key tương quan là sessionId+revision; eventId gắn vào presentation tương ứng. Không trừ timestamp Node với browser.
- `firstSampleNodeActionToObservedPostRenderUpperBoundMs` dùng một đồng hồ Node từ trước HTTP request đến khi Playwright xác nhận postrender tương ứng. Nó bao gồm HTTP, scheduling và vòng kiểm tra Playwright; không phải one-way network latency. Mỗi cửa sổ chỉ có mẫu Node này cho hành động đầu tiên; phân bố browser dùng các event quan sát được trong cửa sổ.
- Hook postrender chỉ chứng minh renderer đã hoàn tất pass, không chứng minh ảnh đã hiện trên màn hình vật lý hay photon-to-photon latency.

Frame time là khoảng cách giữa hai hook postrender liên tiếp, P50/P95/P99 theo nearest-rank; FPS trung bình =1000×count/total frame interval. Các ngưỡng16,67/33,33/50ms là số interval vượt ngân sách, không gán tên dropped frames. Pool/object/particle/tween/texture key là số quan sát ở postrender, peak có thể không thấy trạng thái phát sinh rồi hủy trong cùng một tick. Active GameObject không đồng nghĩa visible object; particle là pool image đang active theo diagnostics hiện có.

## Resource và độ nhiễu

CDP thu JSHeapUsedSize/Total, DOM nodes và TaskDuration/ScriptDuration/LayoutDuration. Main-thread busy fraction không phải OS CPU%. Heap JS không phải RAM tổng browser. GPU utilization, dedicated/shared GPU memory, renderer native memory, draw calls và tổng RAM/CPU browser ghi unavailable khi không có API quy thuộc đáng tin. Không suy GPU hardware acceleration chỉ từ chữ WebGL.

Node CPU/RSS/heap/event-loop ở suite này bao gồm server và driver benchmark trong cùng process; không gọi đó là CPU backend thuần. CDP và Playwright thêm overhead, diagnostics cũng thêm overhead. Không đổi cap FPS, VSync, cameraMs/singleDropMs/comboStepMs/maxBatchMs, pool, âm thanh hoặc chất lượng FX để cải thiện số.

## Dashboard

Mỗi điều kiện tạo context mới, mở overlay và tùy chọn một admin. Overlay được đưa foreground; admin có thể bị browser background-throttle. API counts là request thật từ trang theo method/path/query phân trang, loại request seed MOCK do Node. Đếm WS opened/closed/current và received payload bytes; không tạo application ping vào WS read-only. Full phát cùng một MOCK message mỗi khoảng1s; quick phát nhanh hơn để smoke và không dùng để suy polling dưới tải1event/s.

Quan sát source trước tối ưu:

- `useAdminController` có một WS; coalesce revision qua interval350ms và một REST batch gồm settings/rules/stats/events/rounds, với in-flight guard.
- `useProviderController` đọc `/provider` mỗi1000ms **và** khi revision đổi. Có thể có status read gần như mỗi event bên cạnh batch350ms. Catalog/unmapped và provider/stats vẫn poll1000ms dù view hiện tại khác TikFinity.
- Các view Mapping/Testing/History/Audio/Settings được giữ mounted bằng hidden; đổi menu không nhất thiết ngừng controller polling. AudioPanel có active lifecycle riêng.
- Hoạt động gần đây lấy `events` thuộc trang/source lịch sử hiện tại rồi cắt ba dòng; không phải query global latest riêng.
- `tikfinity.ts` có query aggregate JSON extraction cho catalog/thống kê; dataset memory nhỏ của renderer suite không đủ chứng minh chi phí ledger lớn. Dùng suite database để đối chiếu theo kích thước.
- React production thông thường không lộ số commit/re-render đáng tin; trường đó unavailable. Không lấy DOM mutation count làm số React render. Chưa kết luận leak từ hai heap snapshot đầu/cuối; GC và thời gian window có ảnh hưởng.

Đây là các vị trí cần đối chiếu số đo để đề xuất milestone tối ưu sau, không phải kết luận bottleneck đã chứng minh. 05A không sửa polling architecture.

## Bounded probe, cleanup và giới hạn

Probe tắt mặc định, chỉ bật với `?benchmark=1` tại localhost/127.0.0.1. Không thêm endpoint hoặc message production. Buffer tối đa2048revision và12000frame, có dropped counters; reset giữa cửa sổ. Opt-in `disconnect()` chỉ đóng socket hiện tại để thử reconnect. POST_RENDER listener thuộc Game instance và bị destroy cùng game; live effect cleanup xóa callback disconnect. Runner đóng context trong finally, sau đó browser và server; request8s và waits hữu hạn. Không kill process operator hoặc xóa DB.

FX gộp theo lane/batch nên không có attribution đáng tin cho completion/coalesce/cancel của từng event; metric đó unavailable. M/N ghi trạng thái animation ở thời điểm ngắt; O ghi round mới quan sát được. Nếu snapshot reset/reconnect tới sau FX thì không suy ra FX được replay. Screenshot được chụp ở cuối cửa sổ; bản full thường đã hết FX, là bằng chứng bố cục/trạng thái cuối, không phải peak hiệu ứng.

Oracle từng cửa sổ dùng số học độc lập từ initial/target/rule amount/team/action/quantity, không gọi Game Core để dự đoán Game Core. Đọc state/stats trước và sau ngoài cửa sổ đo; so score/status/winner/wins, revision delta và mock gift/applied quantity delta. M có round null/IDLE, O có round mới trở về initial. `correctness.checks.conditions` là false khi M/N không thực sự ngắt trong animation; các observation timeout/request failure được giữ lại theo eventId/status và làm correctness invalid thay vì bỏ khỏi mẫu thành công. Giá trị Node CPU/ELU cuối được chụp trước oracle REST để tránh tính query xác minh vào cửa sổ tài nguyên.

Self-check trong renderer kiểm phân vị, empty/unavailable và clock-difference theo correlation. Unit của root kiểm default-off, cap buffer, mốc first postrender và reset. Typecheck web/strict standalone renderer, ESLint các file sửa và rendererSelfCheck đã chạy exit0 trước review; root chạy regression, production build và runner tuần tự để nghiệm thu bản cuối.

Review quick JSON thực tế:64cửa sổ renderer và6điều kiện dashboard; không có action thiếu presentation trong lần chạy đó, M/N đều ghi animation đang chạy và N reconnect được, O đều thấy auto-next, điều hướng thực10mục. Đây chỉ là bằng chứng smoke của output quick đang có, không phải nghiệm thu OBS/TikTok LIVE hoặc baseline full. Không tự chạy thêm phép đo nặng trong agent renderer.
