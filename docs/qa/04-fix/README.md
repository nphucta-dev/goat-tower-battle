# QA04-fix — điều khiển nguồn dashboard

2026-12-02, baseline `9be4f13`, Windows/Node24.12.0/npm11.6.2/Edge headless production. Phạm vi sửa dashboard; không sửa engine/backend/database schema/03D/audio/security, không cài dependency, không commit/push.

## Nguyên nhân và bằng chứng trước sửa

1. Đọc DB operator bằng node:sqlite **readOnly:true**, chỉ lấy provider/status/source/autoNextAt: settings.provider=tikfinity, round=RUNNING/tikfinity, autoNextAt=null ([operator-observation.json](operator-observation.json)). Trong trạng thái này đổi sangMOCK phải bị409; chọn lạiTIKFINITY giữ nguyên nguồn. Bản cũ không có active/loading/success feedback, bỏ body lỗi backend và đặt thông báo dưới cả panel nên khó nhận ra phản hồi. Không thực hiện POST/stop/reset trên DB operator để tái hiện.
2. ProviderPanel bỏ responsePOST thành công, đợi polling để cập nhật. Polling dùng Promise.all gộp provider với rules/catalog/stats; một lỗi thống kê hủy toàn bộ cập nhật. AdminPage cũng gộp settings/rules/stats/history theo cách đó. **Đã tái hiện trên browser bằng fault injection503 vào đúng hai API thống kê**, các API nguồn/SQLite còn hoạt động thật. POST source200, GET/provider200, GET/settings200, GET/state200, SQLite provider=tikfinity, WSrevision0→1/sourceMock→Tikfinity, nhưngUI vẫn “Nguồn: … · WebSocket: đang đọc”. [before-fix-evidence.json](before-fix-evidence.json), [before-fix-stats.png](before-fix-stats.png). Không kết luận rằng DB/operator thực sự có lỗi503;503 là lỗi kiểm thử chủ động.
3. Sau STOPPED của một roundMOCK, chọnTIKFINITY thành công nhưng thanh admin vẫnMOCK vì dùng engine.state().source. Trường đó ưu tiên round.source để giữ score/wins/source lịch sử, không đại diện settings.provider của trận kế. [before-fix-stopped.png](before-fix-stopped.png). Giữ semantics backend, sửa nơi hiển thị.

Hai regression browser đã FAIL trước implementation đúng tại provider-state đứng yên và connection-strip giữMOCK sauSTOPPED. Không có JavaScript pageerror trong trace; lỗi resource503 có trong Console của phép thử. Trace sau sửa ở [stats-failure-evidence.json](stats-failure-evidence.json) gồm Network(method/path/status), Console,3GET,POST,SQLite vàWS, không có tài khoản/quà thật.

## Bản sửa

- ProviderPanel source/socket polling riêng, không chờ dữ liệu thu nhập/catalog. POST trả thành công thì nhận ngay state backend, cập nhật active aria-pressed +màu, thông báo thành công. Loading khóa thao tác; ref chặn bấm nhanh ngay trong cùng event turn. Epoch tăng trước mutation để responseGET cũ không ghi đè kết quả mới. Polling không ghi đè thông báo thao tác.
- Error hiện HTTPstatus và error thật từ response ngay dưới hai nút. Guard409 có hướng dẫn bấm Dừng trận rồi chọn lại; không tự stop/reset/đổi nguồn thay operator. Connect/disconnect có trạng thái enable/disable theo socket và nguồn, không giả LIVE.
- Callback sangAdmin dùng nguồn cấu hình backend riêng với round.source. Settings read cũ không ghi đè nguồn vừa xác nhận. GET phụ cập nhật độc lập bằng allSettled; thống kê lỗi chỉ báo dữ liệu chưa cập nhật. MOCK chỉ bật khi cấu hìnhMOCK +roundMOCK RUNNING +WS đã đồng bộ. Nguồn lịch sử/score/wins không sửa khi chọn nguồn kế.

## Ma trận kiểm thử

| Trường hợp | Kiểm chứng |
| --- | --- |
| MOCK↔TIKFINITY, chọn lại nguồn hiện tại | API +browser: state/active/success đúng |
| IDLE | Đổi được; nút gửiMOCK tắt khi chưaRUNNING |
| RUNNING/PAUSED | API409, error/guidance cạnh nút, nguồn/điểm không đổi; cùng nguồn vẫn được xác nhận |
| STOPPED/FINISHED không auto-next | Đổi được, round.source lịch sử giữ nguyên |
| FINISHED chờ auto-next |409 tới khi operator dừng; không xóa thắng/history |
| Đang nối localWSS | ĐổiMOCK ngắt socket, connect button tắt; đổi lạiTF có thể kết nối |
| Listener không mở | Provider vào reconnecting rồi vẫn đổiMOCK được, không phụ thuộc TikFinity app |
| Bấm3lần cùng event turn | Chỉ1POST, loading và khóa nút |
| GET cũ được giữ lại rồi trả sauPOST | Nguồn mới/active không bị ghi đè |
| Stats503 | Nguồn/controls/config vẫn cập nhật; báo lỗi thống kê riêng |
| Reload/backend restart | Nguồn từ SQLite giữ đúng; rules/history/events/stats trước và sau restart so bằng nhau |

Test mới: tests/e2e/provider-source.spec.ts (3case) và tests/integration/provider-source.test.ts (2case). TikFinity E2E bổ sung đổi nguồn khi socket đang nối. Toàn bộ mutations/test gifts dùng memoryDB hoặc DBtemp mới, không xóa DB để sửa lỗi. FixtureWSS loopback, không cần TikFinity/TikTok LIVE thật. Không thử OBS/LIVE.

## Kiểm thử và ảnh QA

`npm.cmd run lint`, `npm.cmd run typecheck`: Exit0. `npm.cmd test`: **46/46** unit/smoke/integration đạt; bao gồm bảo mật Host/Origin/payload/WS, transaction/persistence và cơ chế00–04. Build production đã chạy trong test:e2e.

Lần E2E đầy đủ đầu:12/13 đạt, chỉ ca animation cũ chờ transient particle thất bại ([e2e-first-run.txt](e2e-first-run.txt), [animation-timing-before.md](animation-timing-before.md)). Particle sống220ms; bài test chờ tween bằng polling ngoài browser trước khi tìm particle có thể lỡ cửa sổ. Đổi test sang rAF waiter đặt trước gift, vẫn kiểm hạt sống và tọa độ sau rebase999→1000. Không bỏ assertion hoặc đổi duration/renderer. Animation focused1/1 đạt; [particle-rebase-window.json](particle-rebase-window.json) ghi6particle ởscore999/minY1155 rồi score1000.

**Lần cuối:** `$env:QA_PORT='3019'; npm.cmd run test:e2e` Exit0, production build +**13/13 Edge E2E**, khoảng1,7phút; log [e2e-results.txt](e2e-results.txt). `git diff --check` Exit0, chỉ nhắcLF/CRLF. Mọi assertion source matrix/rapid click/stale poll/stats503/reload/restart và hồi quy00–03D đã chạy. Không sửa production code sau lần kiểm chứng cuối.

Ảnh: [source-selected.png](source-selected.png), [guard409-controls.png](guard409-controls.png) (lý do cạnh hai nút), [stopped-round.png](stopped-round.png), [stats-failure.png](stats-failure.png), [source-mobile.png](source-mobile.png). Đã mở ảnh source-selected/guard409-controls kiểm bằng mắt. Các ảnh/video còn lại là output hồi quy00–03D, giữ thư mục QA cũ nguyên vẹn. Không tự coi test offline là nghiệm thu LIVE/OBS thật.

Không có dependency mới. Còn warning SQLite experimental, Phaser chunk lớn và NO_COLOR/FORCE_COLOR. Không thay đổi camera/texture/animation/audio để sửa dashboard hoặc làm test pass. Quyền thương mại asset và payload TikFinity1.7.0/LIVE thật chưa được xác minh thêm ở lần sửa này.

## Thao tác cho operator

DB đang lưu roundTIKFINITY RUNNING: bấm **Dừng trận** trong admin nếu muốn đổi, sau đó **Chọn MOCK**, rồi **Bắt đầu trận** để thử quà. Chọn lạiTIKFINITY chỉ xác nhận nguồn hiện tại. Nguồn cấu hình trên panel là cho trận kế; phần Trận hiện tại vẫn ghi nguồn/điểm của round cũ. Thao tác dừng không reset hoặc xóa lịch sử. Bản sửa không tự dừng trận của operator.
