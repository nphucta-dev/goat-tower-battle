# 05B — Backend & Low Latency Optimization

**Hoàn tất triển khai và kiểm chứng kỹ thuật 05B ngày05/12/2026; còn target tham chiếu chưa đạt.** Full cohort backend/database/WebSocket chạy47,88phút, readpressureafter riêng18windows; cả sequence60,43phút exit0, kết thúc15:48 ngày04/12 (Asia/Bangkok). 75oracle records đạt trong cùng cohort,58unit/integration và20E2E đạt. CorrectnessPASS không có nghĩa mọi performancebudgetPASS: corefile worstP95 và eventloopP95 vẫn vượt target. Baseline code `5df5b65446305f38e0ec86fb1f891a3eff3ccdbc`; working tree/SHA256 đầu nhiệm vụ ở [baseline-protection.json](baseline-protection.json), kiểm cuối208file không đổi. Không commit/push, không migrate hoặc dùng DB operator.

## Bottleneck, nguyên nhân và giải pháp

05A chỉ ra JSON extraction + GROUP BY trên ledger ở stats/catalog, source history thiếu index phục vụ thứ tự phân trang. 05B tái hiện emitted production server trên SQLite file100k trong khi overlay và Admin hoạt động: API warm mean stats286,4ms, catalog274,1ms, history131,0ms. View ẩn vẫn đọc; snapshot10MOCK/s còn kích nhiều refresh hơn bài05A1/s. Khi mở Admin, HTTP ingest windowP95 lên khoảng601ms, số gửi thực chỉ148–156/300slot vì server cùng event loop bị đọc đồng bộ chặn. Đây là số đo mới, không gán ngược thành số05A.

Migrationv3 tạo hai projection bền vững: thống kê theo providerSessionId/team và catalog theo Gift ID. Backfill từ ledger và INSERT triggers trong cùng transaction; dedup/rollback không cập nhật projection. Stats giữ team snapshot lịch sử, quantityDelta, pending/quarantine, missing coin, MOCK/TIKFINITY và scope phiên. Catalog giữ MAXname/MAXreceivedAt, loại mapping hiện tại kể cả disabled, không sửa lịch sử hoặc cộng bù điểm.

Index phục vụ source+sequence của ledger, source của rounds, action/session của audit và Gift ID chưa archive. Query plan thực tế ở JSON; không thêm index settings/rules/order hàng loạt. Không thay LIMIT/OFFSET; trang sâu vẫn có chi phí theo offset. Thêm phép đo middle/deep không rỗng vì offsetsize−50 trên nguồn chỉ chiếm nửa ledger của05A có thể rỗng.

Admin giữ layout04B, một WS và ba timer: data chỉ theo view/tab đang hiện, settings/rules tối đa15s, stats/history/recent khoảng2s, catalog5s cộng tick. Mutation local invalidates; status1s độc lập API thống kê. Timeout5s/abort/epoch bảo vệ request, cache chỉ6+2resource slots. Recent có source tag và offset0 riêng. Audio save fence GETsettings cũ; không sửa audio engine.

## Những giải pháp không chọn

- Index theo session có thể lọc nhưng vẫn phải SUM nhiều receipt trong phiên lớn. Projection loại công việc tổng hợp lặp, không chỉ đổi đường quét.
- TTL/revision cache doanh thu chưa đủ: gift liên tục làm invalidation liên tục, audit gap/tỷ lệ tiền còn có thể đổi không kèm gameplay revision. Coverage và tỷ lệ tiền vẫn đọc hiện tại.
- Chưa có evidence cần settings/rules/prepared-statement cache, worker, Redis, broker hoặc đổi mạng. Không triển khai các phương án này rồi gọi là đã benchmark/revert; đây là quyết định phạm vi dựa trên profiling.
- RTT05A đã tốt; giữ snapshot/presentation order, revision gate và backpressure. Không coalesce presentation, debounce điểm, bỏ validation, tăng rate limit hoặc giảm WAL/FULL để làm đẹp latency.

## Kết quả trước/sau đã đo

[comparison.md](comparison.md) có bảng Metric | Before | After | Improvement | Điều kiện đo; [before-after.json](before-after.json) giữ số và provenance. Công thức `(Before−After)/Before×100%`; số âm là regression. Raw05A được giữ nguyên; script [derive-results.mjs](derive-results.mjs) chỉ sinh báo cáo dẫn xuất.

DB100k file WAL/FULL, cùng seed05A,30warm reads: stats300,501→0,220ms; unmapped348,278→0,140ms; source history130,394→0,396ms. Giảm tương ứng99,927%,99,960%,99,697%. Mỗi query có mean/P50/P95/P99/count trong JSON;30mẫu chỉ mô tả tail, không chứng nhận P99 tuyệt đối.

Trade-off đã thấy: DB100k engineIngestP95 1,847→2,354ms (+27,43%); projection/index làm tăng chi phí ghi dù vẫn dưới target tham chiếu5ms ở case này. HTTP overlay-only maxper-windowP95 5,415→18,442ms, có spike ở repetition3 chưa quy được nguyên nhân; không xóa spike hoặc gọi mọi metric đều tốt hơn.

Readpressure sau:18windows,15windows có tải đều300sent=300committed=300presentation,0lost/rejected/timeout/unsent, ledger104500. Before gửi2737 còn after4500 qua toàn bộ windows tải, nên throughput thực khác dù cùng target10/s. Adminrequests giảm87,75% ở overview,88,51% statistics,90,82% history,93,30% mapping. HTTP ingest maxper-windowP95 có Admin: overview592,35→18,41ms, statistics589,69→7,36ms, history600,91→7,00ms, mapping589,72→6,87ms. Không gọi các maxima này là pooledP95.

Hai page after đều có `visibilityState=visible` trong Edge headless dù chọn overlay bringToFront: Admin thật sự tiếp tục poll dataset hiện. Before chưa ghi field này; không sửa raw để thêm. Counters chứng minh before polling hoạt động; probe riêng ở [visibility-probe.json](visibility-probe.json). Hidden-browser pause được kiểm riêng bằng E2E, không giả hidden trong phép đo performance.

Full42backend/6DB/21providerloads +5subscriberconditions +1fixturecornercase hoàn tất;75record gồm9idleinvariantcontrols, không gọi idle là giftthroughput. Corefile worstcaseP95 5,697→13,504ms (+137,05%, chưa đạt target5ms); case50/s rep2 có COMMITP95 12,398ms/max210,648ms, còn ledgerINSERT gồmtrigger P95≈0,099ms. Memorycontrol maxcaseP95≈1,062ms. Spans lồng nhau không cộng thành tổng hoặc quy toàn bộ COMMITtail cho một index/trigger.

WSprotocolP95 /ws0,202ms,fixture-provider0,376ms (824mẫu/hướng), cùng phương pháp05A và vẫn dưới5ms. Không đổi kiến trúc transport để nhận công chênh lệch nhỏ. 1..95/s gửi=nhận=commit=present đủ ở3lượt.5subscriberconditions mỗi lượt1500gift, healthyclients nhận đủ, slowclient ngắt có giới hạn; không tách nguyên nhân heartbeat/backpressure khi thiếu counter chuyên biệt.

Overload125/s vẫn bị100/sguard: mỗi lượt planned3750, thựcsent304/303/306,received303mỗi lượt,committed300,rejected3, sent-but-unreceived1/0/3, unsent3446/3447/3444, presentationtimeout4/3/6, disconnect3mỗi lượt. Không che các khoản này trong tỷ lệPASS và không tuyên bố đạt125/s. Burst125message riêng cho gift/unsupported/invalidJSON xác minh guard áp dụng trước parsing; mỗi case nhận101, chỉ100message được xử lý trước ngắt. Đây là testguard, không bài đo throughput các loại payload.

Renderer full35window không lặp lại trong05B; bộ E2E03D đã hồi quy tài nguyên/camera/effects/reset/reconnect. Không dùng số memory thay disk latency.

## Migration, tính nhất quán và backup

[migration-results.json](migration-results.json): DBv2 thật1k/10k/100k/1m; v1/v2SQL không đổi. Constructor gồm migration/COMMIT lần đầu khoảng27,9ms/147,8ms/663,2ms/11,735s. Mỗi size chỉ một lần migration, không gọi là distribution tail đáng tin. Reopen v3 khoảng3–4ms mean trên warm OS cache. Seed, hash/oracle và backup lớn nằm ngoài latency stage, toàn suite dài hơn nhiều migration riêng.

1m logical DB765,465→788,263MB (bytes dùng hệthập phân), tăng khoảng2,98%; WAL ngay sau migration22,94MB. DBmain và logicalpagecount có thể khác khi trang mới còn trong WAL. Không chỉ báo filemain không tăng để nói index miễn phí. Các bảng cũ giữ hash theo key, rules/rounds/streak/pending/audit/revision/dedup không đổi. Oracle SQL cũ đối chiếu nhiều session, hai nguồn, enabled/disabled, unknown coin và pending/quarantine; combo sau backfill chỉ5, duplicate lịch sử không tăng revision.

Backup test có negative control: marker đãCOMMIT chỉ nằm trong WAL, copyfilemain thiếu marker, còn `node:sqlite backup` chứa marker và toàn bộ bảng/projection khớp hash. Rollback DDL/backfill, lỗi trướcCOMMIT, lỗi COMMIT, score/win/revision/stats/streak/projection và presentation được kiểm bằng test. Hướng dẫn operator backup/restore/apply ở [README dự án](../../../README.md); trong nhiệm vụ không chạy lệnh trên DB thật.

## Event loop, resources và giới hạn

[event-loop-analysis.json](event-loop-analysis.json) giữ đủ idle/load, resolution1/10, count/P50/P95/P99/max/ELU và số quà. IdleP95≈16ms tồn tại trước/sau; target10ms không được ép PASS bằng đổi resolution hoặc trừ idle. Đây là dấu hiệu effective timer/scheduling floor; chưa truy vấn cấu hình Windows timer tuyệt đối. Blocking dài của readpressure trước cần xemP99/max, vì P95≈16ms có thể che spike gần600ms.

Adminreadpressure loopP99max595,07→16,39ms, max728,76→21,51ms. Calibration idle riêng200wait/target ghi actualmean1ms→15,42ms,10ms→15,57ms,20ms→31,10ms, ELU≈0,7%. Hỗ trợ effective timer/scheduling floor; không phải xác minh native Windows timer settings, cũng không giải thích mọi COMMITspike. Fullbackend loopP95≈16,00–17,73ms vẫn chưa đạt10ms.

CPU/RSS trong raw là Node server+generator+probe, không CPU toàn máy hoặc tổng RAMbrowser. Các windowAdmin before CPU≈63,94–65,61%mộtcore, after≈5,37–8,28%, dù after xử lý nhiều quà hơn. EndRSS lớn nhất giữa các window278,79→199,52MiB; đây không phải continuouspeak hoặc chứng nhận không leak. Fullbackend NodeRSS quan sát tốiđa180,24MiB, CPUtốiđa14,79%mộtcore. Không đổi powerplan/registry/driver. Không kiểm OBS/LIVE/physicaldisplay/speakerlatency, reboot cold disk hoặc soak8–12h.

ColdSQLiteconnection/warm cùng connection được đo riêng30lần, không flush OSfilecache. DB100k primarySQL mean cold/warm: sessionrows2,132/0,032ms, catalog2,367/0,070ms, history3,269/0,133ms; openconnection đo riêng. Đây không phải toàn bộ JSproviderwrapper hoặc HTTP. Read sau COMMIT cũng có trường riêng. Memorycontrol không mở được privateconnection khác tới cùngDB nên đánh unavailable, không tạo bảng rỗng rồi báo nhanh.

## Correctness, regression và sự cố runner

Đã chạy lint/typecheck/build exit0;58unit/integration và20PlaywrightE2E đạt, gồm toàn bộ49unit/integration cũ +9mới và16E2E cũ +4case05B. Targeted RED cho polling tabẩn, recent pagination, recent sourcechange503 và outputguard được lưu. Bộ58 có frozenSQLoracle, migration/backfill/restart/backup/rollback, latebackfillfault, COMMIT fault và3rate-limitcategories: thất bại không ghi win/projection/effect, retry cùngID chỉ1win/1presentation. Không bỏ hoặc nới assertion cũ; testversion cập nhậtv3 và fixtureupgrade dùng schema cũ thật.

Lỗi typecheck fixture thiếufinalTrusted đã sửa; một lượt targeted browser dùng label selector không khớp đã sửa selector, giữ trace thất bại. Windows E2E teardown chờ backendQA; sau20case thành công, chỉ đúng PID28664 đã được xác minh QA3031 được dọn, driver trả20passed/exit0. Không kill operator. Ảnh game/overlay1080×1920 và390×693 đã mở kiểm tra tại regression/; CSS/assets/renderer/camera/audio architecture không sửa.

Lần typecheck cuối phát hiện inference vòng ở cold/warm trong benchmarkhelper; chỉ bổ sung typeannotation/importtype. [runner-type-only-equivalence.json](runner-type-only-equivalence.json) xác minh source đo khớpSHA256 và JavaScript transform trước/sau byte-identical. Không sửa số raw hoặc chạy lại47,9phút vì một thay đổi đã chứng minh bị typeerase. Tooling/test cuối đã chạy lại và đạt; xem [regression-results.txt](regression-results.txt), [tooling-notes.md](tooling-notes.md).

Lượt readpressureafter đầu lỗi setupECONNRESET,0window; giữ failure/runID/log. Tái hiện18request rồi seedblock6,5s vượt keep-alive5s; sửa chỉ đóng setupconnections trước seed, measured HTTP vẫn giữ keep-alive. RED/GREEN trong keepalive-seed-*.json. Không retry mutation, bỏ qua event lỗi hoặc nới timeout backend.

## File và cách chạy

- Backend: `apps/server/src/db/migrations.ts`, `providers/tikfinity.ts`. Core/store/APIrouter/server/sync/normalize không đổi.
- Admin: hai controllers, wiring `AdminPage/AdminBattle/AdminViews`; không CSS/layout hoặc thêmrenderer.
- Benchmark: run/options/environment/report/database, migration và readpressure; QA mới riêng, guard baseline. Không thêm dependency hoặc sửa lockfile/Phaser.
- Test: provideroracle/readmodels/options, bổ sung reportscope và storelegacyfixture,3categoryratelimit; adminpollingE2E. DocsSTATUS/PLAN/ARCHITECTURE/API/README cập nhật theo scope.

```powershell
npm.cmd run build
node scripts/benchmark/run.ts --full --only=database,backend,websocket --output=docs/qa/05b-backend-optimization/new-full-run
node scripts/benchmark/readpressure.ts --full --size=100000 --output=docs/qa/05b-backend-optimization/new-readpressure
node scripts/benchmark/migration.ts --full --million --output=docs/qa/05b-backend-optimization/new-migration
```

Chạy tuần tự, mỗi output riêng; xem [methodology.md](methodology.md) và [PLAN.md](PLAN.md). Mọi phiên giữrunID/hash/config/workingtree, không trộn module thiếu thành PASS. Không yêu cầu LIVE/quà thật, không05C–F/06. Đề xuất05C: đo headed/OBS và active-effect frame budgets trước khi tối ưu renderer; hiện không có evidence cần giảm chất lượng03D.
