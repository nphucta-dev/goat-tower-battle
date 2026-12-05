# API milestone 04 — TikFinity local, Playable và presentation

05B giữ nguyên HTTP/WS contract, phân trang và nguồn của round lịch sử. `/provider/stats` và `/provider/unmapped` đọc projection SQLite đã commit, cập nhật atomically cùng ledger; không phải TTL cache. Mapping disabled vẫn loại Gift ID khỏi catalog cho tới khi archive/remap. Coverage và revenueVndPerCoin được đọc hiện tại, kể cả khi gameplay revision chưa đổi. Không thêm endpoint ingest hay Performance Monitor; snapshot/presentation và guard localhost giữ nguyên.

03C bổ sung `settings.audio` và `game.snapshot.audio`: `{master:70,sfx:70,muted:false,victory:true}`. Master/SFX0..100, booleans strict. PATCH audio là partial, gộp theo field; export/import giữ audio, config cũ thiếu audio nhận default. Lưu trong settings JSON hiện có, không migration hoặc đổi enum/luật để dịch giao diện. Snapshot audio chỉ điều khiển gain/mute; SFX phát từ committed presentation đã qua revision gate, không phát từ snapshot.

Base `http://127.0.0.1:3001/api`. Backend là nguồn state duy nhất; frontend gồm dashboard và renderer. TikFinity là kết nối WebSocket outbound local, không có HTTP ingest công khai. Đã kiểm thử fixture offline; chủ dự án báo Desktop1.7.0 nhưng chưa có payload thật để xác nhận profile/version tương thích.

Mutations cần header `Origin: http://127.0.0.1:3001`; POST/PATCH cần `Content-Type: application/json`. Host và socket phải local theo Bootstrap. Body JSON tối đa 16 KiB, riêng import config 1 MiB; không chấp nhận compressed body. WS `/ws` read-only, payload 16 KiB/32 clients; protocol snapshot/reconnect mô tả cuối tài liệu. HTTP tối đa 128 socket connections, không có queue mutations async.

| Method / path | Nội dung |
| --- | --- |
| GET `/status` | Health, milestone=`04`, runtime thật; providerConnected là socket local, không phải TikTok LIVE |
| GET `/state` | sessionId (mỗi lần khởi động), revision bền vững, roundId, status, source, round snapshot, wins của source đó |
| GET / PATCH `/settings` | Đọc/sửa cấu hình; PATCH visual gộp theo field. Target/initial mới dùng cho trận kế |
| GET / POST `/rules` | Danh sách đang không archived / thêm rule (201) |
| PATCH / DELETE `/rules/:id` | Sửa/bật/tắt/reorder bằng order / archive (204), giữ ledger cũ |
| POST `/rules/restore` | `{ "confirm": true }`, archive các rule hiện tại, khôi phục defaults gốc |
| POST `/round/start` | `{}`, snapshot cấu hình và bắt đầu; không start chồng RUNNING/PAUSED |
| POST `/round/pause`, `/round/resume`, `/round/stop` | `{}`, kiểm tra chuyển trạng thái hợp lệ |
| POST `/round/reset` | `{ "confirm": true }`, trở về IDLE; không xóa wins/history/dedup |
| POST `/mock/event` | Chỉ mock mode, ép source=mock; không cho gửi source hoặc coinValue |
| GET `/events`, `/rounds`, `/audit` | Phân trang `limit=1..100` (50), `offset=0..1000000` (0), events/rounds hỗ trợ `source=mock|tikfinity` |
| GET `/stats` | Hai nhóm mock/tikfinity riêng, gifts/applied/wins/coin coverage; không có tổng gộp giả |
| GET `/config/export` | `{version:1,settings,rules}`; không export DB, ledger, token hoặc dữ liệu người dùng |
| POST `/config/import` | Exported object + `confirm:true`; validate toàn bộ, thay settings/rules atomically, archive rule bị loại |
| GET `/provider` | Nguồn, endpoint/profile, socket/live, counters, timestamps, retry, phiên backend và fixtureMode; chỉ admin |
| POST `/provider/source` | `{ "source":"mock" }` hoặc `tikfinity`; giữ state guard của core, không tự connect |
| POST `/provider/connect` | `{ "profile":"legacy-flat-v1","operatorVersion":"1.7.0","trustCoins":false }`; source phải TIKFINITY |
| POST `/provider/disconnect` | `{}`; ngắt socket/retry, giữ nguyên source; đánh dấu khoảng thiếu dữ liệu sau khi đã nhận sự kiện |
| GET `/provider/unmapped` | Catalog Gift ID đã nhận mà chưa có rule hiện tại; `limit`/`offset` như events, kể cả quà ignored trước START |
| POST `/provider/map` | `{ "giftId":"<ID đã nhận>","ruleId":"messi_1" }`; cập nhật rule bằng core CRUD/validation, không cộng bù lịch sử |
| GET `/provider/stats` | Tổng/each actor team/chưa gán phe trong phiên backend local; coin thiếu/gap/fixture trả null |

Lỗi: 400 schema/JSON/xác nhận không hợp lệ, 403 Origin/Host hoặc sai mock mode, 404 rule/route không có, 409 state transition/duplicate active mapping, 413 quá payload, 415 sai content type/encoding, 500 lỗi lưu dữ liệu (transaction rollback). Không gửi stack/payload người dùng vào console log. Mọi timestamp được chuẩn hóa UTC millisecond ISO trước khi so với round start.

## Mock và combo

Ví dụ một event: `{"id":"offline-1","ruleId":"messi_1","quantity":10}`. ID có thể tự sinh theo `mock:<session seed>:<sequence>`; gửi ID rõ ràng để test dedup. `timestamp` và `userId` là optional ở mock; mặc định thời điểm nhận và `mock-user`. Gift ID thật không tự gán; mock có thể dùng ruleId kể cả giftId null.

Combo: thêm `streak:{key:"offline-streak-1",cumulative:5,final:false,finalTrusted:false}`. Với cùng source/user/key, chuỗi cumulative `1,2,5,5(final)` chỉ tính tổng 5. Các update phải có event ID riêng; gửi lại cùng source+ID trả `duplicate` và không thay đổi state/stats/revision. Count cũ/final lặp không cộng thêm; tăng sau finalized bị quarantine. Thay user tạo identity streak khác. Rule snapshot trong ledger không đổi khi sửa mapping.

Thiếu key: non-final được ghi pending, không cộng; chỉ final có finalTrusted=true và ID hợp lệ mới được xem xét. Nếu đã quan sát pending đi qua pause/round/source boundary thì quarantine final, không đoán. Flag finalTrusted của mock chỉ dùng test offline; milestone 04 phải tự xác minh độ tin cậy payload connector, không tin giá trị raw bên ngoài.

Event chỉ tác động RUNNING, đúng source của round và không có timestamp trước round start. Event ignored vẫn được ledger/dedup và tiêu thụ cumulative để không cộng bù sau resume/trận mới. Winner theo thứ tự commit, chỉ tăng wins một lần. `quantityDelta` là số quà mới, `brickDelta` là số gạch thực sau clamp, không phải coin. Status/reason giúp host kiểm tra applied/ignored/unmapped/pending/quarantined/duplicate qua API; UI hiển thị thuộc mốc 02.

Không đổi provider khi RUNNING/PAUSED hoặc round đang chờ auto-next; trả409 kể cả qua settings/config import. Chọn tikfinity chỉ lưu chế độ, không tạo kết nối; mock endpoint bị chặn. Source change qua mọi API/import đều đồng bộ ngắt provider cũ. Wins gắn source của từng round. `coinTotal` luôn null với mock; TikFinity chỉ có tổng khi mọi quantity đã có coinValue đáng tin và không có khoảng thiếu dữ liệu. Dự toán ròng theo tỷ lệ mặc định115VNĐ/xu thực nhận, tùy chỉnh qua settings.

## Provider TikFinity04

[Event API chính thức](https://tikfinity.zerody.one/de/tiktok/dapi) công bố `ws://localhost:21213/` và envelope `{event,data}`, dẫn payload sang TikTok-Live-Connector. Runtime khóa `ws://127.0.0.1:21213/`, không redirect/auth, không kết nối service ngoài. Chỉ test nội bộ mới dùng endpoint loopback cổng khác, bắt buộc DB memory.

Profile `legacy-flat-v1` dựa [README SDK v1.1.9](https://github.com/zerodytrash/TikTok-Live-Connector/blob/v1.1.9/README.md). Không suy ra TikFinity1.7.0 dùng SDKv1.1.9; không tự chuyển sang schema nested của SDK hiện tại. Bảng dưới là contract adapter đã kiểm thử fixture, cần đối chiếu payload sanitized trước khi xác nhận phiên bản thật:

| Raw `data` của `event:"gift"` | Chuẩn hóa / điều kiện |
| --- | --- |
| `msgId` | Event ID string1..80 ký tự ASCII chữ/số/underscore/colon/hyphen; không tự tạo ID, không nhận numeric ID mất precision |
| `userId` | Cùng kiểm tra string; SHA256 trước lưu để phân biệt streak theo người, không lưu secUid/avatar |
| `uniqueId` | Username optional, tối đa80 ký tự sau lọc control; chỉ lịch sử admin |
| `giftId` | Số nguyên dương safe hoặc chuỗi digits1..80; mapping chỉ theo ID, không tin raw ruleId/tên quà |
| `giftName` | Optional, lọc control, tối đa120 ký tự; không dùng suy giá hoặc phe |
| `repeatCount` | Số nguyên1..1,000,000; quà không streak dùng làm quantity, streak dùng làm cumulative |
| `giftType` | Số nguyên0..100; giá trị1 là streak theo profile tài liệu |
| `groupId`, `repeatEnd` | Bắt buộc khi giftType1; groupId string đáng tin, repeatEnd boolean; key kết hợp Gift ID/group, core còn scope theo source/user |
| `timestamp` hoặc `createTime` | Millisecond từ năm2000 tới hiện tại+5phút, number safe hoặc chuỗi13digits; nếu cả hai khác nhau thì loại, không thay bằng thời điểm nhận |
| `diamondCount` | Chỉ trở thành coinValue mỗi quà khi trustCoins=true và operatorVersion không rỗng; số nguyên0..1,000,000. Mặc định bỏ qua, thiếu/sai kiểu thì coinValue absent |

Thiếu identity/time/streak đáng tin bị reject, không cộng điểm. Không đoán final, coin, native ID hoặc auto-map. Cùng native msgId gửi count khác bị dedup và đánh dấu `reused_message_id_changed_quantity`; không chế ID mới để cộng. Ngoài `gift`, event được đếm unsupported; raw `connected` không chứng minh LIVE. Raw payload không lưu vào log/overlay. Receipt lưu ledger theo transaction core; presentation/audio chỉ sau COMMIT có brickDelta thực.

`GET /provider` có `socket`=disconnected|connecting|connected|reconnecting, `live`=unverified, `installedVersionVerified:false`, `profile`, `operatorVersion` (operator tự khai), `trustCoins`, `fixtureMode`, `endpoint`, `sessionId`. Counters `received` là số message đã nhận callback, `gifts` là gift qua normalize trước dedup, `errors`, `duplicates`, `unmapped` (receipt mới có delta nhưng không có rule), `unsupported`; `lastEventAt` từ event, `lastReceivedAt` từ đồng hồ server, `lastError` chỉ code, `reconnects` và `retryMs`. Counter là phiên backend, không phải xác nhận tổng TikTok LIVE. Source không tự về MOCK khi mất kết nối. Cấu hình connect/trust không tự nối lại sau restart; operator phải kết nối lại chủ động.

Provider có1socket,1retry timer, không queue quà: payload tối đa64KiB, không compressed, handshake3s,100message/giây rồi terminate; ping/pong20s. Retry250ms tăng gấp đôi tới30s, kết nối ổn định10s mới reset backoff. Dừng/reset không ngắt nhận source; core quyết định ignored và tiêu thụ cumulative đúng luật. Ngắt/reconnect/hỏng payload được audit `provider.rejected` với timestamp/action/sequence/data (reason + providerSessionId), throttle1lần/giây/mã; không ghi raw payload/bí mật. Không xóa lịch sử hoặc dedup.

`GET /provider/unmapped` nhóm Gift ID trong ledger, trừ pending/quarantined và ID đã gán rule hiện tại (kể cả rule đang tắt). Trả `giftId,giftName,quantity,lastReceivedAt`. Gán Gift ID không đổi rule snapshot lịch sử; duplicate enabled mapping bị409. Quy tắc10mặc định vẫn là seed, không phải giới hạn số rule.

`GET /provider/stats` trả `scope:"local-provider-session-not-verified-live-room"`, `fixtureMode`, `coverageComplete`, các nhóm `total,messi,ronaldo,unattributed`; mỗi nhóm có `gifts,missingCoinQuantity,coinTotal,estimatedNetVnd`. Quantity là delta cumulative đã dedup, gồm receipt ignored theo thời điểm nhận, trừ pending/quarantined. Team là **phe thực hiện kỹ năng** trong rule snapshot lúc nhận (nếu enabled), không phải phe bị phá; không gán ngược quà cũ sau mapping. SessionId provider chỉ scope lần chạy backend, không suy ra room/LIVE session thật.

Coin tổng trả null nếu không có receipt, thiếu giá, fixture hoặc đã ghi nhận lỗi/khoảng ngắt của phiên. `GET /stats` giữ thống kê source bền vững, thêm fixtureMode; TikFinity coin/income cũng null nếu có audit provider.rejected trong lịch sử. Chính sách này bảo thủ, không che khoảng mất dữ liệu bằng reset counter hoặc xóa audit. Chi tiết missingCoinQuantity vẫn giúp operator nhận biết thiếu giá; không hồi tố khi bật trustCoins. Revenue = coinTotal × revenueVndPerCoin (default115), không trừ thêm70%, không coi gạch là xu, không cộng MOCK.

Fixture envelope được đánh dấu `fixture:true`, dùng ID/user synthetic trong tests/fixtures. Production từ chối marker; fixture mode chỉ với DB`:memory:`, mọi thu nhập fixture luôn null. `/ws` chỉ thêm `testMode:boolean` cho snapshot để fixture hiển thị TEST MODE, không gửi profile/version/user/ledger/coin ra overlay. Xem [QA04](qa/04-tikfinity/README.md) và [Windows](../README.md#kết-nối-tikfinity-trên-windows).

## Ví dụ PowerShell offline

Chạy server trước, rồi ở terminal thứ hai:

```powershell
$base = 'http://127.0.0.1:3001/api'
$headers = @{ Origin = 'http://127.0.0.1:3001' }
Invoke-RestMethod -Uri "$base/state"
Invoke-RestMethod -Uri "$base/round/start" -Method Post -Headers $headers -ContentType 'application/json' -Body '{}'
Invoke-RestMethod -Uri "$base/mock/event" -Method Post -Headers $headers -ContentType 'application/json' -Body '{"id":"offline-demo-1","ruleId":"messi_2","quantity":1}'
Invoke-RestMethod -Uri "$base/state"
Invoke-RestMethod -Uri "$base/events?limit=10&source=mock"
```

Ví dụ dùng sau khi đã kết thúc/dừng round cũ; gọi start khi đang RUNNING sẽ trả 409. Để reset bằng API phải chủ động gửi `{"confirm":true}`. Không tự xóa file DB để bắt đầu round mới.

GET /audit trả từng object {sequence,timestamp,action,data}. Giới hạn visual: brickStepPx 20..80, cameraMs/singleDropMs 0..2000, comboStepMs 20..500, maxBatchMs 100..2000, maxVisibleBricksPerTeam 1..20, maxParticles 0..120; flags shake/background animation/gift legend luôn false. Config cũ được migration 2 chuẩn hóa có audit; lần ghi mới vượt ngưỡng trả 400.

WS `/ws` gửi full `game.snapshot` gồm sessionId/revision/roundId/state/visual khi connect và khi revision thay đổi. Không gửi ledger/rules/private admin data. Client reconnect backoff 250 ms..5 giây, snapshot đầu mỗi connection snap và không replay; snapshot cùng session có revision cũ/trùng bị bỏ. Slow client buffer trên 64 KiB bị ngắt, heartbeat 30 giây; không queue event. Chỉ HTTP mutations thay state.

## Presentation 03B

Sau khi transaction ingest COMMIT thành công và có `brickDelta != 0`, engine phát một thông báo tạm thời. Server gửi snapshot mới nhất trước, rồi `game.presentation` trên cùng WS. Các hành động liên tiếp có delta triệt tiêu nhau vẫn có hai presentation riêng, không suy đoán từ chênh lệch snapshot.

```json
{"type":"game.presentation","sessionId":"server-session","revision":12,"roundId":"round-id","eventId":"gift-id","timestamp":"2026-11-30T00:00:00.000Z","source":"mock","actorTeam":"ronaldo","targetTeam":"messi","ruleId":"ronaldo_4","action":"break","effectKey":"break_large","soundKey":"break_large","quantityDelta":1,"brickDelta":-3,"beforeBricks":3,"afterBricks":0,"winner":null}
```

`actorTeam` là phe có kỹ năng, `targetTeam` là phe thực sự thay đổi gạch. Delta là số gạch sau clamp, không phải coin hoặc số lượng quà danh nghĩa. Schema kiểm tra hướng build/break, dấu delta và before/after. Không gửi userId, gift ledger, doanh thu hoặc payload ngoài vào overlay. Từ03C, soundKey kích hoạt SFX sau cùng revision gate; snapshot/reconnect không phát lại audio.

Không phát presentation cho rollback, duplicate, ignored, pending, unmapped hoặc tác động bằng 0. Event không lưu vào snapshot/outbox hoặc replay khi reconnect. Đây là kênh trình diễn best-effort; ledger và state vẫn bền vững trong SQLite. Không có chính sách xóa history/dedup mới.

Client kiểm sessionId/roundId, bỏ revision đã tiêu thụ, bỏ event trước/đúng revision baseline khi kết nối và event vượt snapshot đã nhận. Handler chạy trực tiếp theo thứ tự WS, trước khi React gộp state render. Renderer không queue từng quà: cập nhật badge/ánh sáng, cấp slot trong pool có giới hạn; các burst lớn chỉ trình diễn tối đa 20 bước cuối. Khi pool đầy, bỏ particle phụ; vẫn cập nhật điểm chính thức và badge actual delta. Snapshot đầu connection, round mới, reset hoặc đổi brick step hủy trình diễn cũ; disconnect dọn hiệu ứng. Không cộng điểm từ hiệu ứng.

Dự toán estimatedNetVnd = coinTotal × revenueVndPerCoin (mặc định 115 VNĐ/xu thực nhận sau chiết khấu, không trừ thêm 70%). Tỷ lệ chỉnh qua PATCH settings; mock hoặc thiếu coin coverage trả null.
