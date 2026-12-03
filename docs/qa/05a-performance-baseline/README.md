# 05A — Performance & Latency Benchmark

**Đã hoàn tất phần triển khai và baseline local/headless. Chưa tối ưu hiệu năng.** Baseline `b26bb4f605f7a6b298bdb5aa7cd42f2a9ef37e24`; kết quả từ working tree có instrumentation opt-in, chưa commit/push. Lượt full chạy tuần tự khoảng **76,88 phút**, kết thúc **03:22 ngày 03/12/2026, Asia/Bangkok**. Thời điểm UTC và thời lượng monotonic nằm trong `run.json`.

## Máy đo và điều kiện

Windows 11 Home build26300; Ryzen7 7435HS,8core/16logical; RAM khoảng16GB; RTX4050Laptop, driver32.0.16.1088; NVMeSSD; powerplanTurbo giữ nguyên; màn hình1920×1080@144Hz. Node24.12.0/npm11.6.2, Phaser3.90.0. Edge headless, WebGL qua ANGLE/NVIDIA/D3D11 được CDP xác nhận; đây vẫn không phải phép đo OBS hoặc màn hình vật lý. Có Edge/TikFinity nền; không nối app TikFinity operator, không TikTok LIVE. Không thu tài khoản/serial hoặc đổi Windows settings/driver. Chi tiết: [environment.json](environment.json).

## Kiến trúc và cách chạy

Runner sử dụng thư viện đã cài, không thêm dependency. Database/port đều độc lập: memory và file tạm WAL/synchronous=FULL. Wrapper backend chỉ gắn vào instance QA, không sửa server/schema/query/index/durability. Browser probe chỉ bật trên loopback với `?benchmark=1`, mặc định tắt, không timer; cap2048revision/12000frame. Frontend chỉ thêm marks receive/gate/apply/postrender/audio-schedule, không đổi đồ họa/camera/gameplay/audio architecture.

```powershell
cd D:\goat-tower-battle
npm.cmd run benchmark:quick
npm.cmd run benchmark:full
# Từng module độc lập sau build; kết quả khác phiên không được gộp thành PASS.
node scripts/benchmark/run.ts --full --only=database
node scripts/benchmark/run.ts --full --only=backend
node scripts/benchmark/run.ts --full --only=websocket
node scripts/benchmark/run.ts --full --only=renderer
node scripts/benchmark/report.ts
```

Quick ở `quick/`, full ở thư mục này. Full dùng10s warm-up/30s đo, lặp3 với bài quan trọng; seed/setup/build ngoài interval. Full gồm42coreloads (7mức×disk/memory×3),6DBcases,21providerloads +transport/multi-client,35rendererwindows +6dashboardconditions. Renderer đo toàn A..P trên overlay1080; các tổ hợp bổ sung ở game/390, overlay/390, game/1080 được liệt kê trong methodology, không giả đã full toàn tích88windows. Quick có64windows rộng hơn nhưng ngắn, không thay full. `--headed` hỗ trợ lượt riêng; chưa chạy headed trong baseline này.

SIGINT yêu cầu dừng sau module hiện tại để cleanup, không ngắt tức thì. Request/scenario/seed có timeout; các vòng đồng bộ có elapsed guard tại boundary, không phải hard preemptive timeout. Không kill operator. Details: [methodology.md](methodology.md), `scripts/benchmark/*-notes.md`.

## Kết quả chính

| Metric và phạm vi | Kết quả full | Nhận xét |
| --- | --- | --- |
| `/ws` Node QA protocol RTT P95 |0,220ms;829mẫu |Không phải browser rendering latency |
| Fixture↔provider protocol RTT P95 |0,458ms;829mẫu |0ping timeout |
| Core ingest DB file P95 |Cao nhất5,697ms giữa các case có event |In-process source-TS Node24, không phải HTTP production process |
| Core ingest memory P95 |Cao nhất1,107ms |Control, không thay disk |
| DB100k,engineIngest P95 |1,847ms |300message ingest thật sau seed |
| DB100k COMMIT P95 |0,985ms |WAL/FULL, không giảm durability |
| Fixture-send→Node QA presentation P95 |Khoảng1,60–2,25ms với1..95/s |Một Node clock, gồm parse/core/memorycommit/broadcast/scheduling |
| Browser presentation receive→first Phaser postrender P95 |Cao nhất8,800ms giữa các window có mẫu |Cùng browserclock; không phải physical display |
| Node action→observed postrender upper bound |Mẫu đầu cao nhất19,659ms |Có HTTP/Playwright/polling; ít mẫu, không gọi là T0→frame hoặc percentileE2E |
| Cadence POST_RENDER headless |143,988–144FPS qua35window |Đúng điều kiện máy144Hz; không kết luận OBS/GPU headroom |
| Frame time P95/P99 lớn nhất theo window |7,200/7,500ms |Maximum quan sát16,200ms;0frame>50ms |
| Pool |40brick,193object tổng,particles peak120 |2drop giữ theo sourcepool/E2E; không phải193brick |
| Event-loop delay backend P95 |15,909–17,089ms |**Chưa đạt target≤10ms**, gồm cả idle; cần xác minh timer/histogram Windows và blocking |
| Node RSS quan sát |Tối đa≈171,72MiB |Runner+generator+instrumentation, không tổng RAM game/browser |
| Node CPU |Tối đa≈12,76% một core; ví dụdisk95/s≈10,32% |Không phải CPU toàn hệ thống |

P95/P99 từng case, samplecount, min/max/mean nằm trong JSON; không cộng nested SQL spans hoặc lấy max các P95 làm pooled P95. Tail ít mẫu được ghi chú. Full không chạy song song regression. Quick lượt đầu có toolchainchecks ở cuối, chỉ là smoke.

## Load và tính chính xác

Provider full có3lần/mức, mỗi lần30s sau warm-up:

| Target msg/s | Planned/lần | Sent/lần | Received/lần | Ledger committed/lần | Ghi nhận |
| --- | --- | --- | --- | --- | --- |
|0 |0 |0 |0 |0 |Idle, latency không mẫu giữnull |
|1 |30 |30 |30 |30 |Không mấtmessage |
|10 |300 |300 |300 |300 |Không mấtmessage |
|25 |750 |750 |750 |750 |Không mấtmessage |
|50 |1500 |1500 |1500 |1500 |Không mấtmessage |
|95 |2850 |2850 |2850 |2850 |Không mấtmessage |
|125 |3750 |304 |303 |300 |Rate-limitdisconnect:3reject,1sent-but-unreceived,3446slot không gửi do ngắt; **không báo đạt125/s** |

Rate125 kiểm bảo vệ, không tăng/bỏ limit100/s. Đây là synthetic fixture, không payloadLIVE thực. Message,quantity vàbrick tách riêng; burst10000brick là1message. Coreload có cả invalid/ignored/duplicate/quarantine và oracle độc lập, mọi loại đều nằm trong counters.

`correctness-results.json` có110record kiểm tra đã đạt:42core,6DB,1fixturecornercase,21providerloads,5subscriberconditions,35rendererwindows. Combo1→2→5→5 chỉ5quà/phe, out-of-order không cộng thêm; dedup/streak/score/winner/revision/ledger/MOCKisolation đối chiếu. Tất cả35rendererwindow có oraclevalid,0observationtimeout và0presentation thiếupostrender.5subscriberconditions gửi đủ1500/lần, healthyclients nhận đủ; slowclient ngắt được ghi nhận nhưng không quy nguyên nhân riêng cho backpressure vì heartbeat cũng có thể tác động. Backend bufferedAmount không có publicdiagnostic nên unavailable.

## Bottleneck và dashboard

**P1 — aggregate/history khi ledger lớn**, chưa có bằng chứng ingestdurability là nút thắt chính. DBfile100k: providerStats mean300,5ms/P95≈334,0ms; unmapped mean348,3ms/P95≈376,0ms; historySource mean130,4ms/P95≈144,8ms. Plans có source-index search, JSON filter, GROUP/ORDER tempBtree và correlated rule scan. Source-index không đồng nghĩa queryO(1); SCAN vớiLIMIT không chứng minh quét hết bảng.

Dashboard ở workload1MOCK/s,30s/window: overview/statistics/history/mapping đều gọi khoảng60GET/provider và30lần mỗiendpoint catalog,providerstats,settings,rules,stats,events,rounds. Các view ẩn vẫn giữ polling. Admin main-threadbusy≈3,86–5,05%, JS heapend≈6,5–7,3MB; không phải CPUprocess/tổngRAMbrowser. Overlay-only≈143,991FPS, navigate10≈143,597FPS trong phép riêng. Navigation gửi22message so với30 ởcácview đứngyên do API/click+delay; comparison chỉmôtả, khôngquy toàn bộ chênhlệch cho dashboard. Tốcđộthực tế tính từfixtureMessages/elapsedMs, không giảđịnh đềuđạt1/s. Không cósocketleak trong window (1WS/admin,0open/close trong đo); Reactcommit không có profiler nên unavailable.

Chưa đo dashboard tương tác ledger100k: phép cộng≈0,65s cho2aggregate/s là **suy luận rủi ro** từ querycost+sourcepolling, không số đoE2Edashboard100k. Đề xuất05B đo readpressure/caching/incrementalaggregate/index đúngsemantics và invalidationtransaction; historydeepoffset/keyset xem xét riêng. Rule10row/preparemicrocost làP3, không ưu tiên trước aggregate. P1target eventloop≤10ms chưa đạt cần xác minh timerbaseline trước chỉnh kiến trúc.05C hiện chưa có bằng chứng cần giảm hiệu ứng/đổiGPUarchitecture; xem activeEffectFrameTimeMs và đo headed cùng cảnh. Chi tiết/rủi ro: [bottlenecks.md](bottlenecks.md). Hoạt động gần đây phụ thuộc tranghistory hiện tại đã ghi nhận, không redesign05A.

## Regression và provenance

Lint/typecheck/build,49unit/smoke/integration (46cũ+3benchmarktests) và16E2E là bộ xác minh cuối; trạng thái cuối/lệnh thật lưu trong regression-results.txt và STATUS. Test mới kiểm defaultoff/bufferbounds/statisticalsummary, mixed-run provenance, missingoverloadprotection và PASS rỗng khi subscriber gửi0. E2E thêm assert probe không tồn tại ở route thường; không bỏ hoặc nới assertion cũ. Ảnh/video regression chuyển vào05A/regression, giữ QA cũ.

Bản raw không chỉnh số đo nằm trong `raw-supervised-run/`, SHA256 trong `supervised-provenance.json`. Lượt full gốc được quan sát trong một NodePID5892/session66739 chạy tuần tự, không có fullresults cũ lúc bắt đầu. Metadata runID được gắn sau lượt giám sát này và ghi rõ assignedAfterRun; số đo giữ nguyên. Alias normalizedGiftMessages/committedLedgerMessages làm rõ normalized chưa chắc COMMIT; originalfield vẫn có trong raw. Runner hiện tự gắn runID; report từ chối kết quả khácphiên/thiếusuite/thiếubảovệ, không tự gộp `--only` với dữ liệu cũ thànhPASS.

## File và giới hạn còn lại

Mới `scripts/benchmark/{run,environment,backend,database,websocket,renderer,report}.ts`, `environment.ps1`, module notes; `apps/web/src/benchmark.ts`; `tests/unit/benchmark.test.ts`. Sửa tối thiểu `live.ts`, `GamePage.tsx`, `PlayScene.ts`, `audio.ts` để instrumentopt-in; không đổi behavior/quality/audioarchitecture. Package chỉ thêm2script, toolsTSinclude benchmark. E2E chỉđổiartifactpath và thêmdefaultoffassert. DocsSTATUS/PLAN và QA báo cáo cập nhật. Dependency/lockfile,server/provider/adapter/database/migrations/defaults/mapping/revenue/gameplay giữ nguyên.

GPUutilization,per-tabVRAM,OSdiskactivity,tổngRAMbrowser/CPUtoànsystem,Reactcommit,per-eventanimationcompletion/coalesce,clock-syncedonewayT0→browser,physicaldisplay/speakerlatency: **chưa đo hoặc unavailable có lý do trong JSON**; không gán0. Audio1221event được mark sau successfulsource.start, không chứng nhận tiếng tới loa. Chưa headed/OBS/TikTokLIVE hoặc1m-event DB; shortwindows không chứng nhận soak dài hạn. Có thể chạy headed riêng bằng `--headed`; không tự mở phiênLIVE hoặc yêu cầu gửi quà.

05A tạo baseline và ưu tiên;05B/05C chưa thực hiện tối ưu,05D chưa cómonitorUI,05E chưasoak8–12h,05F chưarelease,06 chưaLIVE. Không xóa dữ liệu operator, không đổi Windowssettings và không commit/push.
Skills đã dùng: Superpowers7.0.2 (workflow/TDD/debug/verification/dispatch/review), Performance Optimization local (phương pháp đo theo skill đã cài; upstream/license đã ghi trong SOURCES từ mốc trước), Ponytail5.3.3 (MIT khai báo trong SKILL). Không cài plugin/skill mới hoặc phân phối nội dung skill; không tạo/thay asset trong05A.

Lưu ý coverage: load1..125message/s ở suiteWebSocket dùng NodeQA subscribers; rendererJ đo10message/s. Không chuyển sốNode thành latency render95/s. Vite vẫn có warning chunkPhaser≈1,22MB vàSQLiteExperimentalWarning nhưbaseline. PowerShell Tee địnhdạngstderrwarning thànhNativeCommandError tronglog; các lệnh đãghiExit0 dựatrênexitcode vàsummary thật, không bỏtestfail đểépPASS.
