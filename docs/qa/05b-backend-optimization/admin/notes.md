# Admin polling và recent activity — ghi chú xác minh

Nguồn luật: prompt05B mục10/11/19, `ADMIN_DESIGN.md` và baseline04-FIX. Không sửa CSS, layout, WebSocket, game/overlay, audio, endpoint hoặc dependency.

## Nguyên nhân và thay đổi

- `useAdminController` trước đây gộp settings/rules/stats/events/rounds theo mọi revision, không biết view đang mở. Provider vừa đọc status theo revision vừa đọc mỗi1s; stats/catalog đọc mỗi1s kể cả view ẩn.
- Controller nhận active view; chỉ đọc aggregate/list cần hiển thị. History chỉ đọc tab quà hoặc trận đang mở. Stats/recent/history TTL2s, catalog5s, settings/rules15s; mutation thành công invalidates cache. Status provider giữ1s độc lập, bỏ lần gọi thêm theo mỗi gift revision.
- Browser hidden tạm dừng REST không thiết yếu; WS và status/source control tiếp tục. Không thêm application listener hoặc interval: vẫn ba interval như04B.
- Cache tối đa sáu resource slot admin, hai slot provider; không lưu từng trang lịch sử. Request timeout5s, cleanup abort, epoch và khóa in-flight loại stale/overlap. Provider mutex/POST response/feedback/HTTP409 giữ nguyên.
- Recent query riêng `limit=3&offset=0&source=<configuredSource>`, độc lập historySource/offset. State recent có source key; khi chuyển configured source mà query mới lỗi, không hiện rows nguồn cũ dưới nhãn nguồn mới.

## Bằng chứng đã chạy

1. RED đầu (03/12): hai regression fail đúng trên emitted baseline: catalog bốn request/3,2s ngay Tổng quan; recent sau history trang2 chỉ có event cũ. `red/` chứa log, context và ảnh.
2. Web production build, targeted web TypeScript và ESLint: exit0 ngày04/12 trước source-key follow-up. Vite vẫn cảnh báo gamechunk>500kB như baseline.
3. Targeted GREEN (04/12): hai test đầu PASS, Playwright exit0, 24,8s. `targeted-results/.last-run.json` xác nhận passed. Ảnh `visible-provider.png`, `recent-independent-history.png`; ảnh recent đã được mở kiểm trực tiếp.
4. Một lần GREEN trước đó có lỗi selector test `getByLabel(...exact:true)` với wrappinglabel gồm options; sửa sang combobox regex. `green.txt` là log lần chưa thành công này, không phải log GREEN cuối. Không nới assertion.
5. Follow-up RED ngày04/12: test thứba source switch+GET recent503 fail đúng expected0rows/received1oldMOCKrow; exit1,6,3s. Bằng chứng `source-red-results/`. Sau đó thêm source key vào state recent. GREEN cho follow-up thuộc full E2E root chạy tiếp; tại thời điểm ghi chú này chưa chạy, không đánh dấu pass.

Playwright Windows webServer teardown hai lần không tự thoát sau worker kết thúc. Chỉ dừng đúng PID server QA đã khởi tạo trong lượt đó (32740 ở GREEN,32484 ở follow-up RED); driver sau đó trả exit0/exit1 thật như trên. Không dừng server operator. Dùng outputdir và QA_PORT riêng để tránh artifact giữa các lượt.

`visible-request-counts.json` là smoke3,2s có initial load, không phải benchmark30s so sánh05A. Trong GREEN smoke: provider4,settings2,stats3,events2; catalog/providerstats/rounds/rules0. Benchmark trước/sau do runner readpressure riêng của05B cung cấp.

## Giới hạn

REST aggregate có độ trễ tối đa xấp xỉ TTL khi mạng/backend khỏe; dữ liệu authoritative score/round vẫn tới qua WS. Settings/rules thay đổi từ client khác tự đọc lại trong15s, ownmutations invalidates ngay. `document.hidden` regression là mô phỏng visibility trong browser, không phải phiên OBS hoặc TikTok LIVE. Full04-FIX/04B/regression và measurement cuối do root phối hợp; không suy ra pass từ targeted smoke.
