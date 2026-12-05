# Trạng thái dự án

## 2026-12-05 — 05B Backend & Low Latency Optimization: hoàn tất kỹ thuật, có target tham chiếu chưa đạt

Baseline `5df5b65446305f38e0ec86fb1f891a3eff3ccdbc`. QA05B riêng;208file QA05A giữ nguyên SHA256, kể cả5file dirty có trước task. Không migrate/chạy QA trên DB operator, không commit/push. Báo cáo đủ scope/clock/tails/counts/trade-off/Windowsbackup tại [QA05B](qa/05b-backend-optimization/README.md).

- Migrationv3 append, v1/v2SQL kiểm byte-identical. Backfill + hai INSERTtrigger projection providerSession/team và GiftID cùng transaction ledger; index sourcehistory/round/audit/mapping. Giữ rule snapshot/quantityDelta/missingcoin/disabled/pending/quarantine/sourceisolation. Coverage và revenue115VNĐ/xu tùy chỉnh đọc hiện tại, không cache theo revision. Không sửa ledger cũ hoặc cộng bù mapping.
- Admin giữ04B/1WS/3timer; chỉ tải view/tab hiện, TTL công bố, requesttimeout/abort/epoch, sourcePOSTresponse/mutex/HTTP409 giữ nguyên. Recent offset0/source riêng và source-tag chống hiện hàng cũ khiGET lỗi; audiosave fenceGETsettings cũ. Không CSS/layout/renderer/audioengine.
- Full before/after readpressure100k mỗi phiên18windows. After4500sent=commit=presentation,0lost, ledger104500; before2737do blocking làm giảm số gửi, không giả cùng achievedrate. Cả2page headless aftervisible, Admin vẫn hoạt động. Requests giảm87,7–93,3%; Admin HTTPingest maxwindowP95 khoảng601→18,41ms; eventloopP99max595,07→16,39ms, max728,76→21,51ms.
- Fullcohort42core/6DB/21providerloads+5subscriber+fixture kết thúc04/12 sau47,88phút,75oracle records đạt/cùngrunID (gồm9idleinvariantcontrols). Sequence với readpressureafter60,43phút exit0. DB100k WAL/FULL30mẫu: stats300,501→0,220ms; unmapped348,278→0,140ms; sourcehistory130,394→0,396ms. ColdSQLiteconnection/warm/postCOMMIT đo riêng, không gọi OS-cold disk.
- /wsRTTP95 0,202ms, fixture-provider0,376ms,824mẫu/hướng.1..95/s đủ gửi/nhận/commit/present;125/s vẫn ngắt100/sguard, sent304/303/306,committed300/lượt,reject3,lost1/0/3,unsent3446/3447/3444,timeout4/3/6. Không báo đạt125/s. Có3testburst bổ sung cho gift/unsupported/invalidJSON; không coi burst là throughput.
- MigrationQA v2 ở1k/10k/100k/1m bảo toàn hash bảng cũ, oracle/backfill/dedup/reopen/onlineWALbackup đạt; latefault rollback DDL/backfill, COMMITfault không ghi win/effect, retry1win. Startupmigration1m≈11,735s, logicalDB tăng≈2,98%; backupmain-only negativecontrol chứng minh cần backupAPI gồmWAL.
- **Regression/target chưa đạt được công bố:** DB100kingestP95 1,847→2,354ms (+27,43%); fullcorefile maxcaseP95 5,697→13,504ms, worstCOMMITP95 12,398ms/max210,648ms, chưa đạt thamchiếu5ms. Overlay-only maxwindowHTTPP95 5,415→18,442ms cóspike chưaattribute. Fullbackend eventloopP95≈16,00–17,73ms chưa đạt10ms. Không giảmFULL/WAL, đổiresolution hoặc bỏspike đểPASS.
- Idlecalibration200wait/target: requested1/10ms actualmean≈15,42/15,57ms,20ms≈31,10ms,ELU≈0,7%; hỗ trợ effective timerfloor, không nativeverification Windowssettings. NodeCPU windowAdmin≈64–66%→5–8%mộtcore, endRSSmax278,79→199,52MiB; scope server+generator+probe, không tổngapplication hoặc no-leak certification.

Kiểm cuối: lint/typecheck/build exit0;58unit/smoke/integration (49cũ+9mới),20E2E (16cũ+4mới) đạt. QA ảnh1080×1920/390×693 và video hồi quy đã lưu/mở ảnh thật. RED evidence, failure setupkeepalive và selector/typecheck lưu rõ trong tooling-notes; WindowsE2E cần dọn đúng backendQA3031 sau20case, driver exit0. Typeannotation helper thêm sau full được chứng minh khớp sourceSHA đã đo và JavaScript transform byte-identical; không sửa raw.

File production: migrations.ts, providers/tikfinity.ts; controllersAdmin và3file wiring. Mới scriptsbenchmark options/migration/readpressure, sửa run/environment/report/database, testsoracle/readmodels/options/ratelimit/adminpolling và report/storetests; docs/QA cập nhật. Core/store/server/api/sync/normalizer, assets/camera/audio/Phaser3.90.0, defaults và dependency/lockfile không đổi. Chưa OBS/LIVE/physical latency/OS-cold disk/soak8–12h; không05C–F/06.05C chỉ đề xuất đo headed/active-effect trước chỉnh renderer, không tự triển khai.

## 2026-12-03 — 05A Performance & Latency Benchmark: đã triển khai và đo baseline local/headless

Baseline `b26bb4f605f7a6b298bdb5aa7cd42f2a9ef37e24`. Lượt full chạy tuần tự76,88phút, kết thúc03:22 ngày03/12 (Asia/Bangkok), SQLiteQA riêng. **Đây là baseline, chưa thực hiện tối ưu05B/C hoặc chứng nhận OBS/LIVE.**

### Đã triển khai và đo

- Runner tái sử dụng ở `scripts/benchmark/`: environment/backend/database/websocket/renderer/report/run, npm `benchmark:quick`/`benchmark:full`. Productionemitted server/webassets cho suitesend-to-end; core/DBmicrobench dùng sourceTS Node24 riêng, không gộp thành network. Không thêm dependency hoặc đổi lockfile.
- Browserprobe loopback opt-in `?benchmark=1`, mặc định tắt, cap2048revision/12000frame, identity/stages tối thiểu. Marks receive/gate/apply/PhaserPOST_RENDER/AudioBuffer.start theoeventId/session/revision. Không đổi protocol hoặc giả clock-sync; POST_RENDER không phải photon-to-photon, audio-schedule không phải âm thanh tới loa. Backendwrapper chỉ gắn trên instanceQA, không sửa production SQL/schema/durability/provider.
- Full42coreloads (7mức×2storage×3),6DBcases (1k/10k/100k×diskWAL-FULL/memory),21providerloads +RTT/multiclient/slow/reconnect,35rendererwindowsA..P và6dashboardconditions. Warmup10s/measure30s cho load/window,3repetition quan trọng. Quick tách riêng, không dùng thay full.1mDB/headed/OBS/soak dài hạn chưa đo.
- Hardware thực: Windows11build26300,Ryzen7 7435HS8/16,RAM≈16GB,RTX4050Laptop,driver32.0.16.1088,NVMeSSD,powerplanTurbo,1920×1080@144Hz. Đọc tối thiểu, không tài khoản/serial, không đổi Windowssettings. Có TikFinity/Edge nền nhưng chỉ nối fixtureloopback, không app/operator/live thật.

### Kết quả chính và giới hạn

| Metric | Kết quả thực tế |
| --- | --- |
| ProtocolRTT P95 /ws NodeQA |0,220ms,829mẫu |
| ProtocolRTT P95 fixture-provider |0,458ms,829mẫu,0pingtimeout |
| Coreingest P95 cao nhất giữa các fileload |5,697ms (memorycontrol1,107ms), không phải HTTP/network |
| DB100k WAL/FULL engineIngest/COMMIT P95 |1,847/0,985ms |
| DB100k providerStats/unmapped/historySource mean |300,5/348,3/130,4ms: ưu tiênreadpressure cho05B |
| Browserreceive→firstPOST_RENDER P95 lớn nhất theo window |8,800ms; không phải T0 backend→display |
| Cadence/headless frame |143,988–144FPS; windowP95 tốiđa7,2ms/P99 tốiđa7,5ms/max16,2ms;0frame>50ms |
| Pools |193objects tổng,40brick,particlepeak120; source/E2E giữ2drop |
| Event-loopdelay backendP95 |15,909–17,089ms, **chưa đạt target≤10ms**, kể cảidle; cầnxácminh timer/histogram Windows vàblocking |
| Node resources |RSSquan sát tốiđa171,72MiB; CPUtốiđa12,76%mộtcore, scope runner+generator+instrumentation |

1..95provider message/s gửi/nhận/ledger đủ ở cả3lượt.125/s planned3750slot/lượt nhưng thựcgửi304, nhận303, ledger300,reject3,sent-but-unreceived1,3446slotkhônggửi khi ngắt; rate-limitđược quan sát cả3lượt. Không gọi đây là throughput125/sđạt.110recordoraclefull đạt (core/DB/fixture/load/subscribers/renderer); dashboard6lượt làmeasuredcomparison, không gánPASScorrectness riêng. Combo/dedup/quarantine/unmapped/outoforder/score/revision/ledger/sourceisolation có đốichiếu; renderer0timeout/0presentationmissingpostrender.

Dashboard30s/1MOCK/s có≈60GETprovider và30mỗiendpointstats/catalog/settings/rules/events/rounds ởcácview,1WS/admin; viewẩn vẫnpoll. MainthreadbusyCDP≈3,86–5,05%, không phảiOSCPU. Chưađo dashboard100kledger: nguycơ2aggregate≈0,65s làsuyluận từquery+source, khôngE2Eđãđo. Không kếtluận SQLite synchronous hoặcGPUlightning làbottleneck từtêncôngnghệ. GPUutil/VRAM/totalbrowserRAM/OSCPU/diskactivity/Reactcommits/clock-safeonewayT0→frame/per-eventFXcompletion giữnot-tested/unavailable cólýdo, khônggán0.

### Kiểm thử, provenance và file

Lint/typecheck/productionbuild đạt;49unit/smoke/integration (46cũ+3benchmarktests),16PlaywrightE2E đạt trênsource cuối. Newtests kiểmstatisticalsummary,defaultoff/boundedprobe vàreport khôngPASSkhi trộnrun/thiếubảovệ/clientsend0. E2E giữassertions cũ, thêmprobe-absent trênURLthường; artifactchuyển05A/regression, giữQA04B.

Rawfull gốc trong `raw-supervised-run/`, SHA256/provenance ở `supervised-provenance.json`; metadata gán sau lượtfull đượcgiámsát mộtNode/session66739, sốđo khôngđổi. Runner mới tựgắnrunID, report kiểmđủcounts/cùngphiên/bảovệoverload/sentđủ, không trộnkếtquả `--only` thànhPASS. Timeout renderer được ghi rõ; không bỏ eventchưa quan sát.

File mới: `scripts/benchmark/{environment,backend,database,websocket,renderer,report,run}.ts`, environment.ps1/module-notes, `apps/web/src/benchmark.ts`, `tests/unit/benchmark.test.ts`, QA05A. Productionchỉ sửa tốithiểu `live.ts`, `GamePage.tsx`, `PlayScene.ts`, `audio.ts` đểmarkopt-in; khôngđổi graphics/camera/gameplay/audioarchitecture. Package thêm2script, toolsTSinclude; E2Eđổioutputpath/defaultoffassert; docsPLAN tách05A–F. Không đổi server/API/provider/adapter/database/migrations/defaults/mapping/revenue/Phaser3.90.0 hoặc dữliệuoperator. Không commit/push.

Báocáo đủ cáchchạyWindows/metric/load/evidence/bottleneck/rủiro/giớihạn: [QA05A](qa/05a-performance-baseline/README.md).05B ưu tiênaggregate/history vàtimerbaseline;05C soheaded/activeframe trước tốiưu;05DmonitorUI,05Esoak,05Frelease,06LIVE chưa triểnkhai. Chưa tựnhận quyền thươngmạiasset hoặc nghiệmthuOBS/LIVE.

## 2026-12-02 — 04B Admin Dashboard Redesign: hoàn tất kỹ thuật, chờ owner nghiệm thu hình ảnh

Baseline `70a38f0` (04-FIX). Đã đọc `docs/ADMIN_DESIGN.md` và mở trực tiếp `references/admin-dashboard-reference.png`; dựng React/CSS thật theo bố cục sidebar/topbar/KPI/battle/provider/activity. Không dùng mockup làm runtime asset hoặc số liệu minh họa làm dữ liệu thật.

### Đã triển khai

- Đủ 10 mục điều hướng tiếng Việt: Tổng quan, Trận đấu, TikFinity, Mapping quà, Thử nghiệm, Lịch sử, Thống kê, Âm thanh, Cấu hình, Sao lưu. Sidebar 248px/icon rail, native mobile drawer, active/focus/Escape/trả focus; topbar 72px desktop có backend/nguồn cấu hình/trạng thái trận/game/overlay.
- Một controller/dashboard và một controller provider dùng chung giữa các view, một WS. Giữ toàn bộ 04-FIX: ref mutex/epoch, response POST chính thức, loading/success/HTTP reason cạnh nút, polling nguồn độc lập thống kê, configured source khác nguồn round cũ, guard 409 và MOCK. Không tăng polling; bỏ GET/rules trùng ở provider vì root đã cập nhật theo revision.
- BattleControl/ScoreBoard dùng snapshot, progress clamp; KPI dùng quà/wins thật theo nguồn, không suy tổng trận từ trang lịch sử. Thiếu coin/coverage giữ thiếu dữ liệu, MOCK không có doanh thu thật; tỷ lệ mặc định 115 VNĐ/xu vẫn tùy chỉnh.
- Mapping có search/5 bộ lọc/dynamic CRUD/archive/restore; editor native đủ field, Gift ID tối đa 128 ký tự như schema. Escape giữ draft, thay draft cần xác nhận. Test Center giữ single/parallel/combo và guard nguồn/trận; lịch sử quà/trận/source phân trang, hỗ trợ keyboard tabs.
- Audio UI sáu preview/sliders/mute/victory/save, giữ nguyên GameAudio/WebLocks và nhả quyền khi rời view. Settings chia nhóm PATCH để giữ các bản nháp không liên quan; import/export/confirm/giới hạn 1 MiB giữ nguyên.
- CSS scoped `.admin.dashboard`, token navy/cyan/ruby, SVG local/system font không CDN/dependency mới, controls≥44px, gap12px/row8px, tablescroll nội bộ, reduced motion. Đã sửa lỗi nhãn/ARIA mobile, bảng ép chữ dọc, lệch header team và mất draft qua review/browser thực tế.

### Kiểm thử và QA

| Lệnh/kiểm tra | Kết quả thực tế |
| --- | --- |
| Regression RED trước redesign | FAIL đúng vì chưa có nav10mục |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0 |
| `npm.cmd test` | Exit0,46/46 unit/smoke/integration |
| `npm.cmd run build` | Exit0, đã chạy riêng và trong test:e2e |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0,16/16 (13 regression cũ +3 mới) |
| 10 view × desktop/mobile |20 ảnh, controls/gap/contrast không lỗi ở phép đo; text contrast thấp nhất đo được5,66:1 |
| Resource khi điều hướng |1WS,3timer→3timer,1application listener window/document→1; loại riêng13interceptor của Playwright theo bằng chứng |
| Impeccable detect |Source0finding; rendered desktop/mobile mỗi loại còn3cảnh báo nested-cards thuộc cấu trúc đã chọn |

QA thực tế ở [docs/qa/04b-admin-redesign/README.md](qa/04b-admin-redesign/README.md): ảnh đủ10view desktop1440×900/mobile390×844, overview1920×1080/1366×768/768×1024/390×693, drawer/collapse/editor/active/loading/error/empty/409, JSON nguồn/SQLite/WS, log và video hồi quy game. Đã mở ảnh để đối chiếu reference; manual audit17/20, không thay owner approval.

Một vòng đầu animation cũ lỗi khi WS generation đổi giữa phép thử, sau đó chạy lại toàn bộ đã đạt mà không sửa gameplay hoặc nới assertion. Lỗi ảnh fullPage kích transition trong capture được xác định bằng tọa độ/rAF và sửa tùy chọn chụp `animations:'disabled'` cho admin, có assertion sau capture. Phép đếm listener ban đầu tính thêm handler của Playwright; đã lưu code để phân biệt, không bỏ kiểm tra listener ứng dụng. Chi tiết trong báo cáo QA.

### File và giới hạn

Production sửa `AdminPage.tsx`, `ProviderPanel.tsx`, `AudioPanel.tsx`, `admin.css`; mới `useAdminController.ts`, `useProviderController.ts`, `AdminBattle.tsx`, `AdminMapping.tsx`, `AdminViews.tsx`, `AdminDialog.tsx`, `AdminIcon.tsx` trong `apps/web/src/pages`. Mới `tests/e2e/admin-redesign.spec.ts` và `admin-navigation.ts`; cập nhật navigation/selectors/outputpath của E2E cũ. `docs/PLAN.md` thêm04B, báo cáo/ảnh/log/audit tại QA04B. Tài liệu thiết kế và reference chủ dự án cung cấp giữ nội dung.

Không sửa server/API/shared/config/database/migrations/provider adapter/dedup/audio engine/game/overlay/assets03D/global styles/lockfile/Phaser3.90.0/Playwright config. Không xóa hoặc chỉnh DB operator, không thêm dependency, không commit/push, không triển khai05/06. Còn Vite warning gamechunk và SQLite ExperimentalWarning như baseline. Chỉ thử browser emulation/offline fixture; chưa TikTok LIVE/OBS/touchphysical/screenreader audit đầy đủ. Quyền thương mại asset cũ chưa được xác minh lại. Impeccable báo setup drift, không tự sửa setup ngoài scope. Bước tiếp theo: owner kiểm10mục và nghiệm thu hình ảnh04B trên Windows; cách chạy trong báo cáo QA.

## 2026-12-02 — 04-fix Dashboard source controls: đã sửa và kiểm thử (baseline9be4f13)

### Nguyên nhân đã kiểm chứng

- Đọc SQLite operator bằng readOnly:true, chỉ provider/status/source/autoNextAt: cấu hìnhTIKFINITY, roundTIKFINITY RUNNING, không auto-next. ChọnMOCK trong trạng thái này phải bị409; chọn lạiTIKFINITY không đổi nguồn. UI cũ thiếu active/loading/success và bỏ error body backend, đặt lỗi cuối panel nên thao tác dễ bị hiểu là không phản hồi. Không đổi nguồn/dừng/reset trên DB operator khi điều tra.
- Tái hiện browser trên DBQA: chặn hai endpoint thống kê bằng503; POST/api/provider/source vẫn200, GET/provider/settings/state và SQLite/WS cùng xác nhậnTIKFINITY, nhưng ProviderPanel đứng “đang đọc”. Nguyên nhân là bỏ responsePOST, rồi dùng Promise.all buộc status phải chờ toàn bộ stats/catalog/rules. AdminPage cũng ghép config/rules/history với stats và bỏ mọi kết quả khi một API lỗi. **503 là fault injection để tái hiện, không khẳng định operator có lỗi503 thực.** Console không có pageerrorJavaScript; resource503 đúng phép thử được ghi lại.
- Một roundMOCK đãSTOPPED vẫn khiến connection strip hiệnMOCK sau khi cấu hìnhTIKFINITY. engine.state().source ưu tiên round.source là đúng để giữ nguồn/wins/score lịch sử; frontend đã nhầm trường đó với settings.provider. Hai regression browser FAIL trên bản cũ đúng ở các trường hợp này.

### Đã sửa

ProviderPanel nhận responsePOST backend để cập nhật nguồn/active ngay, có aria-pressed/màu/loading/success và error HTTPstatus+reason cạnh hai nút. Ref khóa thao tác và epoch loại GET cũ sau mutation; polling nguồn/socket riêng với stats/catalog, không yêu cầu reload. Cùng nguồn vẫn gửi xác nhận backend và báo rõ. Guard409 hướng dẫn operator bấm Dừng trận rồi chọn lại, không tự stop/reset. Connect/disconnect enable/disable theo nguồn/socket/pending; giữ LIVE chưa xác minh.

AdminPage tách nguồn cấu hình từ callback provider và nguồn round hiển thị; settings read cũ không ghi đè nguồn vừa xác nhận. Các GET phụ áp dụng riêng bằng allSettled, lỗi stats có thông báo dữ liệu chưa cập nhật. MOCK chỉ bật khi nguồn cấu hìnhMOCK, roundMOCK RUNNING, WS đã đồng bộ và không có thao tác đang gửi. Nguồn/score/wins của round cũ giữ nguyên.

File production sửa: `apps/web/src/pages/ProviderPanel.tsx`, `AdminPage.tsx`, `admin.css`. Mới: `tests/e2e/provider-source.spec.ts` (3case), `tests/integration/provider-source.test.ts` (2case), `docs/qa/04-fix/README.md`/evidence/screenshots/log. E2E hiện có chuyển output sang04-fix, TikFinity E2E bổ sung đổi source khi socket đang nối. Không sửa server/API/engine/provider/backend/schema, game/texture/camera/audio03D, shared/defaults/lockfile hoặc Playwright config. Không xóa DB/history/mapping/stats, không tắt localhost guards, không thêm dependency hoặc commit/push.

### Kiểm thử

| Lệnh | Kết quả thực tế |
| --- | --- |
| Source regression trước implementation |2/2 FAIL đúng lỗi source UI/status lịch sử |
| Source regression sau sửa |3/3 đạt trong suite cuối, gồmFINISHED/auto-next |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0 |
| `npm.cmd test` | Exit0,46/46 unit/smoke/integration |
| Build production trong test:e2e | Exit0 |
| E2E đầy đủ lần đầu |12/13 đạt; một ca animation cũ bỏ lỡ particle220ms |
| Animation focused sau đồng bộ rAF |1/1 đạt; bắt được6particle ở score999, sau rebase score1000 |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` lần cuối | Exit0, production build +13/13 Edge E2E, khoảng1,7phút |
| `git diff --check` | Exit0; Git nhắc LF/CRLF Windows |

Đã kiểm API/UI matrix IDLE/RUNNING/PAUSED/STOPPED/FINISHED/no-auto-next/pending-auto-next, hai chiều nguồn/chọn lại, localWSSconnected và listenerđóng/reconnecting, rapid3click→1POST, GET cũ trả sauPOST, stats503, reload/backend restart giữ settings và history/rules/events/stats. Lần E2E đầu source3case đều qua. Test animation trước chờ tween bằng polling ngoài browser rồi tìm sparkle220ms nên có thể lỡ cửa sổ; sửa **chỉ test** sang waiter rAF đặt trước gift, vẫn kiểm particle sống/rebase, không đổi renderer/duration. Giữ log thất bại đầu và frame dữ liệu thật trong QA.

Đã mở ảnh source-selected/guard409-controls: nút active phân biệt rõ và reason/hướng dẫn nằm ngay dưới nút. Review source độc lập read-only không có P1/P2 cụ thể. QA memory/DBtemp mới hoặc fixtureWSS loopback, DBoperator chỉ đọc, không dùng LIVE/gửi quà thật. Warning SQLiteexperimental/chunkPhaser lớn/NO_COLOR-FORCE_COLOR vẫn còn. Không triển khai05/06. Chi tiết/bằng chứng và hướng dẫn thao tác ở [QA04-fix](qa/04-fix/README.md).

## 2026-12-02 — 03D Visual Polish Pass: triển khai/QA đạt, chờ owner nghiệm thu hình ảnh

Baseline `2b3c5c3`, đã có04. Chỉ làm03D; không sửa backend, database, gameplay, TikFinity hoặc audio architecture. Giữ Phaser3.90.0/Node24.12.0/npm11.6.2, không cài dependency/đổi lockfile. Không commit/push. Sáu PNG03A (gồm hai nhân vật) giữ nguyên SHA256, quyền thương mại/likeness/logo/reference chưa xác minh độc lập.

### Reference và thay đổi

- Đã đọc AGENTS/STATUS/PLAN/ART/PRODUCT/GAMEPLAY, approved-ui, ảnh góc và video. tower-angle-reference.png thực chấtSVG: FFmpeg không decodeSVG, đã đọc source và render bằng Edge để xem. VideoHEVC1284×2778/60fps dài19,956667s đọc được qua FFmpeg; xem frame nhịp3s và15frame đoạn1,5s đầu để phân tích drop/lightning/beam/pulse. Ghi kết quả/command ở QA03D, không suy nội dung từ tên video. Chỉ học góc/hiệu ứng, không copy người/UI/màu/layout video.
- `GlassTextures.ts`: hai texture kính Canvas2D cyan/ruby, top thoi350×148, hai mặt đứng cao đúng brickStepPx20..80, gradient truyền sáng/refraction/specular/bevel/glow, mỗi slab nguyên khối. Bệ thoi có inset deck đồng phẳng với đáy kính, không chỉ trùng anchor. Hai texture glass được thay theo step, hai pedestal tạo một lần; không tạo texture/sprite theo frame/quà. Sửa hình học vẫn giữ camera riêng zoom1 và score từ server.
- `TowerEnergy.ts` dùng lại glow Graphics từng lane: tia điện đổi hình≈26Hz/nhánh, beam có lõi và dải di chuyển, neon outline, wave chạy qua đườngV các lớp, burst ring, drop trail và impact flash. Single nhẹ, combo2bolt/lane, super3bolt+beam/ring mạnh, phá nhỏ nứt/shard ít, phá lớn shard nhiều+electric disruption. Giữ trophy/confetti/audio victory. Quà liên tục không reset phase điện đang sống.
- Drop gap200px, fade/rơi/khớp slot; mặc định45 gạch nằm tốt hơn trong viewport. FX vẫn từ presentation/effectKey/soundKey hiện có; không cộng điểm từ animation. Pool40brick+2drop+120particle,193objects ổn định; dùng4Graphics lane+1trophy light, cap toàn game6bolt chính/12nhánh/2beam. Bỏ2Graphics viền brick phải vẽ lại mỗi frame. Batch≤2s, không queue mới, reset/reconnect/round dọn điện/beam/trail. Reduced motion tắt drop/điện/impact/particle và snap camera; đổi media giữa batch dọn ngay, listener tháo cả shutdown/destroy.
- Không đổi stage/HUD/chibi/stadium hoặc ngôn ngữ; game/overlay English, admin Việt; không shake/zoom out/parallax/giftbar. AUDIO BLOCKED vẫn hiển thị đúng khi chưa cấp quyền, audio enabled ẩn trên overlay theo04.

### File và kiểm thử thực tế

Mới: `apps/web/src/game/GlassTextures.ts`, `TowerEnergy.ts`, `apps/web/public/assets/03d/manifest.json`, `tests/e2e/polish.spec.ts`, `docs/qa/03d-polish/` (reference frames, screenshot, video, budgets/log/README/plan).

Sửa: PlayScene/BattleEffects; animation E2E thêm demo phá nhỏ, E2E hiện có lưu output sang03D để giữ nguyên QA04/cũ; ART/STATUS/PLAN/SOURCES và README. Không sửa Playwright config, server/shared/config/migrations/audio hoặc PNG hiện có.

| Lệnh | Kết quả |
| --- | --- |
| Playwright polish.spec trước implementation | Fail đúng ở thiếu geometry03D (RED) |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0, strict cả tests/config |
| `npm.cmd test` | Exit0,44/44 unit/smoke/integration |
| E2E focused polish/animation/visual-assets | Build +4/4 đạt |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0, production build +10/10 Edge E2E, khoảng1,8phút |
| `npm.cmd run build` sau manifest03D | Exit0, build cuối chứa manifest public mới |
| `git diff --check` | Exit0, nhắc LF/CRLF Windows |

QA dùng DB memory, MOCK/TikFinity fixtureWSS loopback, không chạm DB operator. Bao phủ single/combo/super/phá nhỏ/phá lớn/victory/reset/reconnect/auto-next/hai phe/burst10.000, camera riêng/pixel header tĩnh, duplicate/net-zero effects, reduced motion runtime/maxParticles0. Contact0/1/3/10/rebase và step20/45/80; glass alpha corner0/face bán trong, cache2key qua step change. Hồi quy CRUD/config/persistence/rollback/source/TikFinity offline và audio/HUD1,000,000 không lỗi. Có ảnh1080×1920/390×693 và6video effect, thêm gameplay có trackOpus. Đã mở ảnh stage/mobile/super/contact và sheet video runtime để kiểm nhìn/motion, không chỉ tọa độ/counter.

Lỗi đã sửa trong vòng QA: constructor parameter-property không hợp erasableSyntaxOnly; canh drop trong viewport; phase bị khởi động lại khi nhận quà liên tục; media listener còn sau game destroy. Review độc lập read-only không thấy P1/P2 chắc chắn, đã đối chiếu cả mặt phẳng bệ. QA/log đầy đủ ở [03d-polish](qa/03d-polish/README.md).

### Giới hạn / bước tiếp theo

**Chờ owner nghiệm thu chất liệu kính, góc tháp và nhịp/độ sáng hiệu ứng.** Frame reference có nội dung bên thứ ba, không đưa vào runtime hoặc tự xác nhận quyền thương mại. Video chứng minh chuyển động pixel, không đủ xác định tham số camera3D chính xác; GOAT giữ cơ chế camera đã chốt. Không cần ảnh/video mới từ owner vì đã đọc được hai reference.

Sample119rAF trong burst: mean≈16,66ms/p95≈17,00ms/max≈17,20ms, peak72particles; idle390 sample89frame mean≈16,66ms/p95≈17,20ms. Headless/VSync có thể cap60Hz, không phải CPU/GPU benchmark hoặc soak/OBS/mobile thật; không tuyên bố tăng FPS so baseline. Còn warning node:sqlite experimental, engine chunk≈1,221MB minified/328KB gzip và NO_COLOR/FORCE_COLOR. TikFinity1.7.0/payload/LIVE/OBS thật vẫn chưa được kiểm chứng, regression04 chỉ offline. Không làm milestone khác, không tự mở05/06.

## 2026-12-01 — 04 TikFinity: triển khai và kiểm thử offline; chưa xác minh payload/LIVE thật

Baseline `2e6a59e`. Đã thực hiện prompt04 và ba sửa lỗi03C theo yêu cầu. Owner cho biết **TikFinity Desktop1.7.0**; chưa có payload sanitized của phiên bản này hoặc app/listener thật trong môi trường để kiểm chứng. Profile tài liệu không được coi là xác minh tương thích1.7.0. Không yêu cầu LIVE/quà thật, không triển khai05/06, không commit/push. Giữ Phaser3.90.0, assets, luật chơi, SQLite schema và cơ chế localhost hiện có; không cài dependency/đổi lockfile. Các mục cũ bên dưới là lịch sử.

### Đã làm

- `TikfinityProvider` outbound ws://127.0.0.1:21213/, một kết nối/retry timer, backoff250ms..30s, handshake3s, heartbeat20s, max64KiB/100message mỗi giây, không queue quà. Chỉ source TIKFINITY mới connect; mất socket không fallback MOCK. Đổi source qua provider/settings/import đều ngắt nguồn cũ và bị chặn khi RUNNING/PAUSED/chờ auto-next. LIVE luôn unverified, không suy từ socket local hoặc raw connected.
- Normalize profile legacy-flat-v1 dựa [Event API chính thức](https://tikfinity.zerody.one/de/tiktok/dapi) và [SDK v1.1.9](https://github.com/zerodytrash/TikTok-Live-Connector/blob/v1.1.9/README.md); không khẳng định TikFinity1.7.0 dùng SDK này. Yêu cầu native msgId/userId/Gift ID/time và group/final đáng tin khi streak; thiếu thì reject. Không chế ID, không auto-map hoặc đoán coin. UserId lưu hash, username/giftName optional giới hạn80/120ký tự cho admin, không gửi tới overlay. Không raw payload/secret log.
- Ingest tái sử dụng SQLite transaction/ledger/streak core. Combo1→2→5→5final, out-of-order, duplicate, nhiều người/hai phe, pause/stop/finish/auto-next và reconnect không cộng trùng. Chỉ sau COMMIT mới presentation/audio. Không thay đổi công thức gameplay hoặc migrations, không xóa history/dedup/audit.
- Dashboard tiếng Việt thêm nguồn/connect/disconnect, trạng thái socket và LIVE tách biệt, phiên bản tự khai1.7.0, tùy chọn xác nhận giá xu, counters/time/error/retry, catalog Gift ID chưa mapping50mục/trang và gán rule thủ công. Giữ10rule seed/CRUD/sort/restore/import/export động; receipt chưa mapping được lưu cả trước START, không cộng bù sau gán. Lịch sử admin hiển thị tên quà/người gửi nếu có, không lên overlay.
- Thống kê tổng/per actor team/chưa gán phe trong **phiên backend local**, không giả là room LIVE. Default trustCoins=false vì chưa xác minh diamondCount mỗi quà trên1.7.0. Thiếu giá hoặc coverage có lỗi/khoảng ngắt thì coin/income null; source MOCK không cộng vào thu nhập. Giữ115VNĐ/xu thực nhận có thể chỉnh, không trừ thêm70%, không coi gạch là xu. Audit khoảng ngắt được giữ sau restart, không xóa để làm số liệu đầy đủ.
- Fixture local có marker/ID/user synthetic, script demo và WSS integration/E2E chạy thật trên loopback. Fixture/endpoint test khác mặc định bắt buộc DB memory; production từ chối fixture:true, fixture thu nhập null và snapshot testMode=true. Không kết nối TikTok hoặc dịch vụ ngoài.
- 03C: overlay ẩn AUDIO ENABLED khi audio running; chưa cấp quyền/blocked vẫn có nút, suspend context hiện lại để resume. Victory thay một voice cũ khi đủ4, không tăng cap. HUD số neo x274/814, rộng150px thay170px, tăng đệm an toàn; kiểm cả Messi và Ronaldo1,000,000 bằng runtime/screenshot. Không đổi bố cục/chibi/background/camera/bệ.

### File và kiểm thử

Mới: server `providers/tikfinity.ts`, `tikfinity-normalize.ts`; web `pages/ProviderPanel.tsx`; `tests/fixtures/tikfinity.ts`, unit/integration/e2e TikFinity, `scripts/mock-tikfinity.mjs`, `docs/qa/04-tikfinity/`.

Sửa: shared schemas (provider API/metadata optional/testMode/health), server/API/index và guard đổi source của engine; AdminPage/GamePage/audio/PlayScene; Playwright config và E2E hiện có để lưu QA04/cổng tùy chọn. Tài liệu STATUS/PLAN/API/ARCHITECTURE/SOURCES/README. Không sửa PNG, config defaults, package-lock hoặc migrations. Các reference mới ngoài phạm vi được giữ nguyên, không dùng làm runtime.

| Lệnh thực tế | Kết quả |
| --- | --- |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0, gồm tests/config strict |
| `npm.cmd test` | Exit0, **44/44** unit/smoke/integration |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0, **build production +9/9 Edge E2E**, khoảng1,6phút |
| Smoke `node scripts/mock-tikfinity.mjs` bằng Node child process/WS client | Exit0, nhận gift marker fixture:true, chỉ dừng helper do test tạo |
| `git diff --check` | Exit0; Git nhắc chuẩn hóa LF/CRLF trên Windows |

E2E dùng SQLite memory, QA_PORT3019 tránh listener3001 có sẵn; không kill process operator. Báo cáo/log/screenshot/video trong [QA04](qa/04-tikfinity/README.md). Hồi quy00–03C gồm CRUD/config/persistence/rollback, multi-client/reconnect/dedup, hai camera, single/combo/super/break/victory/reset/auto-next, burst10.000, net-zero effects, English/ARIA/HUD sáu cỡ, soundKey/volume/mute/audio lock và cap4. Có video canvas+WebAudio stream, không microphone hoặc TikTok thật. Đã mở ảnh1080×1920 và390×693, kiểm HUD1,000,000/cả Ronaldo và khoảng đệm; không dựa riêng tọa độ lý thuyết.

Sửa trong vòng test/review: locator select mapping; optional qaAudioContexts của test harness làm TypeScript từ chối cast required; catalog trước START bị bỏ receipt ignored; disconnect có chủ đích sau nhận quà chưa đánh dấu gap. Các lỗi đã sửa và chạy lại kiểm tra tương ứng. Review source độc lập read-only sau sửa không còn P1/P2 chắc chắn; không thay thế kiểm thử LIVE.

### Giới hạn / bước tiếp theo trong04

**Chưa xác minh payload TikFinity1.7.0, LIVE session/room, coin mỗi quà hoặc OBS thật.** Khi có mẫu sanitized/version thực, đối chiếu profile/identity/streak/timestamp/diamondCount trước khi sử dụng thực tế; không cần người dùng phát LIVE/gửi quà trong milestone này. Nếu schema khác thì fail closed và bổ sung profile có bằng chứng, không đoán. Catalog/thu nhập scope theo phiên backend; source lifetime stats vẫn bền vững, audit gap làm tổng null tới khi có chính sách coverage được chốt. Chưa có retention được duyệt, không tự xóa DB/dedup/history. SQL tổng hợp lịch sử khi đọc chưa có benchmark/soak dài; không tuyên bố hiệu năng production từ rAF sample ngắn.

Còn warning node:sqlite experimental và Phaser chunk lớn (≈1,214MB minified/325KB gzip); không cài thêm package để che warning. Quyền thương mại/likeness/logo asset vẫn chưa xác minh. Nghiệm thu nghe/nhìn trên thiết bị/OBS còn do chủ dự án quyết định; Web Lock chỉ trong cùng origin/profile. Hướng dẫn Windows/kết nối/fixture ở README; không tự chuyển05/06.

## 2026-11-30 — 03C Audio/UI: triển khai và kiểm thử; chờ chủ dự án nghiệm thu nghe/nhìn

Baseline `9392aaa`. Game/overlay chuyển sang tiếng Anh, admin giữ tiếng Việt; không tự coi mốc Visual Acceptance là chủ dự án đã duyệt hình/âm thanh. Không triển khai04 TikFinity, không commit/push. Quyền thương mại/likeness/logo của asset hình ảnh vẫn chưa xác minh; không đổi sáu PNG hoặc Phaser3.90.0.

### Đã làm

- PlayScene/BattleEffects/GamePage/main: WINS/TARGET/BRICKS/BUILD/COMBO/SUPER BUILD/ATTACK, winner/status/ARIA/navigation/connection đều English, số en-US. `document.lang` en trên game/overlay, vi trên admin; title không Bootstrap. Bỏ footer03B MOCK/LOCAL PREVIEW; mock vẫn hiển thị TEST MODE. Không đổi enum/state/gameplay để dịch.
- BRICKS nằm trong khung, tâm label−82px so lane; số bắt đầu x278/818, cùng baseline/font52, tự thu theo chiều rộng đo thực170px. Badge combo/attack tự thu theo450px/lane. QA các giá trị0/1/999/10,000/100,000/1,000,000, cả hai frame; có ảnh Ronaldo1,000,000 và attack−999,999. Đã mở ảnh desktop/mobile để kiểm tra, không chỉ tính tọa độ.
- `audio.ts`:6 SFX tự tổng hợp sine partial/noise/envelope, seed cố định, không sample hoặc nhạc tải ngoài. build_single kính đặt, combo3hit, super thấp/mạnh, break_small/large noise khác mức, victory arpeggio4note. Gọi theo soundKey của presentation đã qua gate sau commit; winner gọi victory nếu bật. Không audio từ snapshot; reset/disconnect dừng voice, reconnect không replay.
- Master/SFX gain bình phương, mute, victory toggle; tối đa4voice, cooldown80ms, không queue, có compressor. Waveform source peak đo cao nhất khoảng0,213; đây là sample peak, không đo LUFS/truepeak/mastering hoặc loa thực.
- Dashboard thêm AudioPanel tiếng Việt: Master/SFX0–100%, Mute, victory, nghe thử6key, Lưu âm thanh và Dừng nghe thử. `settings.audio` lưu trong SQLite JSON hiện có, default cho config cũ; PATCH gộp theo field không reset slider khác; export/import gồm audio. Snapshot bổ sung audio để điều khiển tab phát, không dùng thêm backend làm nguồn điểm hoặc đổi luật/DB schema.
- User bấm ENABLE AUDIO để resume AudioContext; hiển thị blocked/unavailable/another-tab/enabled. Web Lock độc quyền cùng origin/profile, cả preview admin dùng chung. Chỉ bật audio tại127.0.0.1 để tránh localhost thành origin khác. Đóng/rời tab hoặc Dừng nghe thử admin để nhả quyền. Không tự phát ở admin/game/overlay đồng thời.

### File / kiểm chứng

Mới: `apps/web/src/audio.ts`, `pages/AudioPanel.tsx`, `tests/unit/audio.test.ts`, `tests/e2e/final.spec.ts`, `docs/qa/03c-final/`.
Sửa: PlayScene/BattleEffects/BootstrapScene (text cũ không dùng), GamePage/AdminPage/main/index.html; shared audio schema, engine merge audio settings và server snapshot; E2E chuyển output sang03C, giữ nguyên QA03A/03B. Cập nhật STATUS/PLAN/ART/SOURCES/README/API. Không cài dependency hoặc đổi lockfile/asset nhân vật.

| Lệnh | Kết quả thực tế |
| --- | --- |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0 |
| `npm.cmd test` | Exit0, **41/41** unit/smoke/integration |
| `npm.cmd run test:e2e` | Exit0, build + **8/8** Edge production |
| `node --test tests/unit/audio.test.ts` | Exit0,2/2 waveform và SQLite reopen/partial PATCH |
| `node node_modules/@playwright/test/cli.js test tests/e2e/final.spec.ts` | Exit0,1/1 sau bổ sung kiểm Master0/SFX0, capture lại ảnh không footer |
| `git diff --check` | Exit0; nhắc line ending Windows |

Bài QA mới kiểm lang/ARIA/số, six-size HUD, soundKey tương ứng, audio lock giữa2tab, mute, reconnect không tăng số lần phát; cap4voice. Bộ hồi quy vẫn kiểm single/combo/super/break/victory, reset/auto-next, hai phe đồng thời, burst10.000, state sync/dedup, camera/bệ và CRUD. Kiểm source game không còn chuỗi tiếng Việt. Các lỗi sửa trong vòng test: fingerprint lấy mẫu quá sớm khiến single/combo trùng ở hit đầu (đổi so waveform đầy đủ); Zod defaults làm PATCH audio thiếu field reset volume/mute (schema PATCH không default); test particle220ms cần poll đủ nhanh để không bỏ lỡ thời gian sống; phát hiện footer còn khi xem screenshot và đã xóa.

### QA và giới hạn nghiệm thu

Thư mục `docs/qa/03c-final/`: `hud-*-1080.png`/`hud-*-390.png`, overlay1080/mobile, attack lớn, video `gameplay-with-audio.webm` (canvas+WebAudio destination audio track, không microphone), các regression clip/ảnh và README. Đã mở screenshot điểm lớn1080/390 và kiểm bề rộng runtime. Ảnh/video đều TEST MODE, không TikTok/OBS thật.

**Chờ chủ dự án duyệt âm sắc/nhịp/loudness, khung HUD và visual cuối.** Web Locks không chia sẻ giữa browser profile hoặc OBS/Edge khác nhau: operator chỉ kích hoạt một nơi phát, không coi lock là lease toàn máy. Không có cam kết LUFS/truepeak hay nghe thử loa vật lý trong môi trường headless; cần kiểm OBS thực. Còn warning SQLite experimental/engine chunk lớn. Mute/volume phải Lưu âm thanh để áp dụng game; nghe thử admin giữ quyền tới khi dừng/rời trang. Không tự nghiệm thu quyền asset hoặc chuyển milestone04.

## 2026-11-30 — 03A được nghiệm thu bố cục; 03B hoàn thành triển khai và kiểm thử, chờ review animation

Baseline `b079123`, working tree sạch khi bắt đầu. Chủ dự án xác nhận nghiệm thu **bố cục 03A** trong yêu cầu tiếp tục 03B. Đã cập nhật manifest/PLAN theo xác nhận này; **quyền thương mại, likeness/logo và nguồn cấp phép asset vẫn chưa xác minh độc lập**. Các mục phía dưới là lịch sử. Không triển khai 03C/audio hoặc TikFinity, không commit/push.

### Đã triển khai

- Chibi tăng chiều cao470→541px (**15,1%**), cùng scale hai trục, cùng đáy793 và tâm270/810; không cắt/lật/sửa PNG. Nameplate xuống805, camera viewport y860..1570 (mỗi phe540×710), bệ đưa lên để giảm khoảng trống. Hai camera vẫn zoom1, độc lập; nhân vật/nền/HUD cố định. Sáu PNG (kể cả stadium, hai chibi) giữ nguyên SHA256.
- Kính alpha0,72, thêm contour sáng và đường phản chiếu mặt trên bằng Graphics, giữ texture slab nguyên khối. Bệ/gạch/drop cùng world camera của phe, neo alpha/contact không đổi cơ chế. Regression 0/1/3/10, xây10.003 phá về3 qua rebase có gap landmark tối đa0px trong mẫu, ngưỡng0,5px; đã mở ảnh thật để đối chiếu.
- Single: một drop image mỗi phe xuất hiện cao90px, alpha tăng và rơi ease-in theo phase build; khớp slot rồi flash90ms +6 spark tối đa220ms (cắt theo deadline batch). Camera nâng theo số gạch snapshot. Combo/super: drop liên tục, gộp tối đa20 bước cuối, badge COMBO/SIÊU XÂY dùng delta thực, super có accent/spark mạnh hơn. Animation không cộng điểm.
- Break: crack rồi shard văng/rơi/fade, badge ghi rõ phe tấn công→phe chịu tác động và số gạch phá thực. Particle dùng tọa độ viewport của đúng camera, clipped riêng, không bị camera đang hạ kéo ngược lên hoặc rebase làm biến mất. Victory có cúp vector vàng, ray sáng và confetti; ẩn badge đang chồng lên thông báo thắng. Round mới/reset/reconnect/disconnect dọn FX và tween cũ. Không rung/zoom out/parallax hoặc animate background/chibi; không gift bar.
- Presentation sau SQLite COMMIT: `game.presentation` có actorTeam/targetTeam/ruleId/action/effectKey/soundKey/quantityDelta/brickDelta thực/before-after/eventId/timestamp/source/sessionId/revision/roundId/winner. Server gửi snapshot trước rồi metadata trên cùng WS. Không phát khi rollback/duplicate/ignored hoặc delta0. Luật, migrations, history/dedup, defaults, thống kê mock/live và localhost guards giữ nguyên; không thêm retention policy.
- Web handler xử lý từng frame trực tiếp, không dựa vào React gộp snapshot. Watermark O(1) bỏ revision đã dùng, session/round cũ, metadata vượt snapshot hoặc trước/đúng reconnect baseline. Không replay lịch sử FX. Backend là nguồn state duy nhất; snapshot reconnect vẫn khôi phục điểm/winner. soundKey chỉ được chuyển metadata, chưa phát audio.
- Pool tạo sẵn **40 gạch thường trực +2 drop image +120 particle toàn game**. Không queue theo quà, không tạo sprite theo số gạch; batch ≤min(config,2s). Pool đầy bỏ particle phụ, vẫn giữ điểm và badge actual delta. Config particle thấp hơn được tôn trọng; reduced motion không drop/particle.

### File

Mới: `apps/web/src/game/BattleEffects.ts`, `apps/web/src/presentation.ts`, `tests/unit/presentation.test.ts`, `tests/e2e/animation.spec.ts`, `docs/qa/03b-animation/` (ảnh,5 video từng effect, frame trích, report, README).

Sửa: shared presentation schema + health milestone03B; server `core/engine.ts`, `server.ts`; web `PlayScene.ts`, `live.ts`, `pages/GamePage.tsx`, `AdminPage.tsx`; manifest03A; integration sync; các E2E cũ đổi output sang03B để giữ nguyên QA đã nghiệm thu. Hồ sơ STATUS/PLAN/API/ARCHITECTURE/SOURCES/README cập nhật. Không thêm dependency, không đổi package-lock, giữ **Node24.12.0/Phaser3.90.0**. Bitmap asset, `core/round.ts`, DB/migrations và config không đổi.

### Kiểm chứng thực tế cuối

| Lệnh | Kết quả |
| --- | --- |
| `node --test tests/unit/presentation.test.ts` | Exit0,3/3; trước triển khai đã RED vì module presentation chưa tồn tại |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0, strict server/web/shared/tests/tools |
| `npm.cmd test` | Exit0, **39/39** unit/smoke/integration, không skip |
| `npm.cmd run test:e2e` | Exit0, build production + **7/7** Edge E2E |
| SHA256 sáu PNG so manifest | Đều trùng; file gốc không đổi |

E2E03B quay từng single/combo/super/break/victory; 8 build/break liên tiếp tổng delta0 vẫn nhận đủ8 presentation; metadata break ghi đúng actor/target và delta clamp. Burst10.000, hai phe đồng thời, object count không tăng; duplicate không thêm FX, reconnect/client mới chỉ snapshot và không replay. Kiểm single1200ms vẫn có landing sau nhãn1100ms, particle998→1000 không lệch, reduced motion, reset đang FX, cùng regression auto-next/multi-client/CRUD và hai kích thước1080×1920/390×693 không overflow. Vùng header/chibi y0..860 và viewport Ronaldo giữ nguyên pixel khi Messi xây (sau FX settle).

`effect-budgets.json`: mẫu119 khoảng rAF trong burst headless, mean6,945ms/p957,1ms, peak72 particle; **196 scene objects cố định**,40 brick thường trực. Đây là mẫu ngắn chịu browser scheduler/VSync, không đo CPU/GPU, benchmark OBS, cam kết FPS máy phát hoặc soak. Pool cap120 được kiểm riêng bằng source và assertion runtime.

Lỗi phát hiện và sửa: import TS thiếu extension khiến Node unit không load; kiểm fade-in chạy ngay tại phase alpha0; gradient WebGL bake bằng Canvas ra cúp đen (đổi solid gold/highlight); landing frame cuối bị TweenManager hủy tween trước update; guard landing dùng thời gian nhãn ngắn hơn batch; particle lệch khi rebase và chuyển động ngược do camera hạ (đổi sang viewport-local, giữ clip riêng). Review độc lập bản cuối không còn finding P2 trở lên. Flash/spark landing đúng90/220ms, không phụ thuộc nhãn hoặc tween còn sống.

### QA / bước tiếp theo

Xem `docs/qa/03b-animation/README.md`, ảnh overlay1080/mobile, `single-build.webm`, `combo-build.webm`, `super-build.webm`, `break.webm`, `victory.webm`. Clip canvas thực khoảng2,4s/clip, single/camera350ms để quan sát (defaults180/300 không đổi); có frame0,3s trích từ WebM, được ghi rõ có nén. Đã mở ảnh cuối mobile/victory/crack/shards và decode video trong browser. Bộ QA03A/02 giữ nguyên.

**Chờ chủ dự án review animation 03B; không chuyển 03C hoặc TikFinity.** Còn warning SQLite experimental và engine chunk lớn như các mốc trước. Chưa test OBS/TikTok LIVE hoặc stress mạng vật lý; không suy ra quyền thương mại từ nghiệm thu bố cục hay test pass. Kênh presentation best-effort, reconnect bỏ hiệu ứng lịch sử và giữ state chính thức.

## 2026-11-30 — 03A: tích hợp đủ nhân vật, sửa tiếp xúc gạch–bệ; chờ nghiệm thu giao diện

Tiếp nối HEAD `5411aa0` và hai PNG do chủ dự án cung cấp. **Đã triển khai phần kỹ thuật 03A, chờ chủ dự án nghiệm thu hình ảnh.** Blocker thiếu nhân vật trong báo cáo trước đã được giải quyết bằng asset owner cung cấp. Chưa triển khai 03B hoặc TikFinity; các mục cũ bên dưới là lịch sử.

### Asset và bố cục

- `messi-chibi.png` và `ronaldo-chibi.png` đều PNG RGBA **1086×1448**, kiểm tra decode/PNG integrity thành công. Alpha có cả 0 và 255; lần lượt 635.400 và 695.683 pixel trong suốt hoàn toàn. Không có nền checkerboard giả. Báo cáo tại `docs/qa/03a-visual/character-report.json`; đã mở hai ảnh gốc và contact sheet.
- Hai ảnh có độ chi tiết tốt ở kích thước hiển thị, style/ánh sáng phù hợp nền hiện tại. Messi nhìn phải, Ronaldo nhìn trái ngay từ source. Giữ nguyên bytes, không crop, tô lại hoặc lật; hash gốc ghi trong manifest. Có viền sáng mảnh ở một số mép tay, tóc/đùi chạm mép canvas gốc; giữ nguyên để chủ dự án đánh giá, không tự sửa art direction.
- PlayScene preload đủ 6 asset riêng. Bỏ các dòng chữ placeholder nhân vật; mỗi chibi hiển thị **352,5×470**, tâm x270/810, cùng đáy y722, dùng một hệ số scale cho cả hai trục. Background, chibi và HUD thuộc lớp cố định, không tween/parallax/shake. Nhãn chờ asset được đổi thành chờ nghiệm thu 03A; cập nhật ARIA cả lúc tải và sau snapshot.
- Nguồn nhân vật là owner-supplied; chưa có thông tin tác giả/công cụ tạo/giấy phép. Quyền likeness/logo/thương mại chưa xác minh độc lập. Manifest ghi `implementation_complete: true`, `owner_approved: false`, `complete: false` cho tới nghiệm thu; không còn trạng thái thiếu PNG.

### Lỗi gạch–bệ

Nguyên nhân: bệ vẽ ở camera HUD cố định nhưng gạch nằm trong camera cuộn; thêm sai lệch neo viên đầu và mép alpha khiến gạch hở/xuyên bệ tùy chiều cao. Regression Edge trên source cũ đo lệch **39,8717 px** tại 3 gạch (RED).

Bệ nay thuộc world của đúng phe, vẽ trước gạch, cùng scroll và rebase; main camera và camera đối phương bỏ qua cả bệ lẫn gạch. Căn đáy phần kính thực vào mặt bệ, bù 5/81 chiều cao alpha ở đáy texture. Bệ ra khỏi viewport được cull, trở lại khi phá xuống; không còn bệ HUD cố định cắt ngang tháp cao. Giữ camera viewport x0/540, y780, 540×790, zoom1 và cơ chế tween hiện tại. Pool vẫn 20 gạch/phe, chỉ thêm hai ảnh nhân vật thay chữ; không tạo object theo số điểm.

Regression mới kiểm tra 0/1/3/10 gạch, lúc xây, xây lên 10.003 rồi phá về 3 qua mốc rebase. Khoảng cách giữa hai landmark tiếp xúc bằng 0 trong các mẫu đã ghi, ngưỡng test 0,5 px; xem `pedestal-contact.json`. Đây là phép đo vị trí sprite, đi kèm kiểm tra ảnh thực, không phải tuyên bố mọi pixel của texture đều là hình học vật lý. Đã mở ảnh bệ 1/3/10 và overlay để kiểm tra trực quan.

### File và kiểm chứng thực tế

- Source: `apps/web/src/game/PlayScene.ts`, `apps/web/src/pages/GamePage.tsx` (ARIA).
- Asset: hai PNG owner cung cấp và `apps/web/public/assets/03a/manifest.json`; nguồn/quyền bổ sung ở `docs/SOURCES.md`.
- Test: `tests/e2e/visual-assets.spec.ts`; ảnh/report/video QA cập nhật riêng trong `docs/qa/03a-visual/`, không ghi đè bộ QA00/01/02.
- Hồ sơ: STATUS, PLAN và `docs/qa/03a-visual/README.md`. Không thêm dependency hoặc đổi lockfile/Phaser **3.90.0**. Diff backend/shared/config rỗng; background stadium có hash không đổi. Không commit/push.

| Lệnh | Kết quả |
| --- | --- |
| `asset_report.py` hai PNG `--expect-size 1086x1448 --require-alpha --json` | Exit0, cả hai đạt |
| Pillow `verify()` + decode và SHA256 | Thành công; hai PNG gốc và stadium giữ nguyên |
| `build_preview_sheet.py` hai PNG | Exit0, đã mở contact sheet |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0 |
| `npm.cmd test` | Exit0, **35/35** unit/smoke/integration |
| `npm.cmd run test:e2e` | Exit0, build production + **6/6** Edge E2E |
| `node node_modules/@playwright/test/cli.js test tests/e2e/visual-assets.spec.ts` | **2/2** đạt sau khi bổ sung so sánh pixel viewport Ronaldo |
| `git diff --check` | Exit0; chỉ nhắc chuyển line ending Windows |

E2E xác nhận sáu texture trả 200, nhân vật cùng scaleX/scaleY và đúng tỷ lệ gốc; vùng header/chibi y0..780 và toàn viewport tháp Ronaldo giữ nguyên pixel sau Messi xây. Bộ regression hiện có tiếp tục xác nhận camera hai phe độc lập, build/break/burst 100/1.000/10.000, đa client/reconnect/reset, winner/auto-next và dashboard CRUD. Ảnh overlay chính ở cùng trạng thái **3/3 gạch MOCK**, kích thước **1080×1920** và **390×693**, không overflow ngang/dọc. Capture chờ hai animation frame sau snapshot để tránh chụp trước frame Phaser đầu tiên hoàn chỉnh. Review độc lập read-only không có finding Critical/Important.

### Bàn giao

Ảnh chính: `docs/qa/03a-visual/overlay-1080x1920.png` và `overlay-390x693.png`. Có thêm ảnh bệ 0/1/10 gạch và sau phá để đối chiếu. Còn warning SQLite experimental và engine chunk lớn như trước; chưa test OBS/TikTok thật. **Chờ chủ dự án nghiệm thu giao diện 03A, không chuyển sang 03B.** Nguồn/quyền asset chưa xác minh không được suy ra là đã có phép từ kết quả kiểm thử kỹ thuật.

## 2026-11-30 — 03A Visual Assets & Layout: triển khai một phần, chưa nghiệm thu

Tiếp nối `ed08284` (02). **03A chưa hoàn thành**, không đánh dấu visual gate đạt: thiếu hai asset nhân vật. Công cụ built-in image_gen tạo được nền/kính/bệ/HUD nhưng request chibi Messi/Ronaldo bị HTTP400 `moderation_blocked`, category `public-figure` (request09a75630-2439-4227-97fa-d018afb9ab47). Không retry bằng danh tính gần giống, không dùng hình khối/emoji thay người rồi tuyên bố hoàn thành. Không tự chuyển sang CLI/API key hoặc công cụ khác để lách từ chối.

### Đã làm trong phần không bị chặn

- Đọc AGENTS/ART/prompt03 và xem đủ approved-ui, build-storyboard, combo-storyboard, glass-reference. Chỉ 03A; không thêm animation nâng cao, audio hoặc TikFinity.
- Tạo 4 ảnh độc lập bằng image_gen: sân vận động neon cyan/ruby không chữ/người/gạch/UI; một slab kính nguyên vẹn; bệ kim loại; khung HUD hai màu/crown/laurel không chữ. Source PNG gốc được giữ tại `references/generated-03a/`; derivatives runtime tại `apps/web/public/assets/03a/`.
- Runtime: stadium1080×1920 RGB; glass640×81 RGBA; pedestal1024×341 RGBA; HUD1080×244 RGBA. Kính/bệ dùng chung geometry và tint cyan/ruby theo phe. PNG RGBA kiểm tra có alpha0 thật; không checkerboard giả. Crop/resize deterministic bằng Pillow12.2.0 có sẵn, giữ raw source/metadata và hash trong manifest; không vẽ lại hoặc giả alpha.
- PlayScene preload 4 texture riêng; bỏ người hình khối của mốc02, để nhãn rõ hai chỗ thiếu PNG. Dựng header/VS, nameplates, bệ và số liệu từ server; bố trí phần tháp thấp hơn trong viewport, slab350×75 tại runtime. HUD/background tĩnh; không gift strip/TikTok logo/viewer giả. Pool40 brick, hai camera x0/540,y780,h790, zoom1, cơ chế scroll/rebase/tween/sync mốc02 giữ nguyên. Không đổi backend, gameplay, DB, shared contract hoặc config.
- Nguồn, prompt nguyên văn, edit history, source/runtime SHA256 và quyền chưa xác minh được lưu tại `manifest.json` và `references/generated-03a/PROMPTS.md`. Không tuyên bố có quyền thương mại với likeness/logo/reference hoặc asset AI.

### File

Sửa `apps/web/src/game/PlayScene.ts`; các test E2E chuyển output sang thư mục03A để giữ bộ QA02 đã nghiệm thu. Thêm `tests/e2e/visual-assets.spec.ts`, `scripts/prepare-03a-assets.py`, `apps/web/public/assets/03a/{stadium,glass,pedestal,hud}.png`, `manifest.json`, `references/generated-03a/` (4 source + PROMPTS.md), `docs/qa/03a-visual/` (ảnh/report/contact sheet). Cập nhật STATUS/PLAN/SOURCES. Không thêm dependency/npm lock change; không commit/push.

### Kiểm chứng thực tế

| Lệnh | Kết quả |
| --- | --- |
| `python scripts/prepare-03a-assets.py` | Exit0, normalize4asset, nền1080×1920 |
| `python .agents/skills/create-game-assets/scripts/asset_report.py ... --require-alpha --json` | Exit0,3RGBA có alpha thật; report alpha-report.json |
| asset_report stadium `--expect-size 1080x1920 --json` | Exit0, background-report.json |
| build_preview_sheet.py4asset | Exit0; đã mở contact-sheet.png |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0 |
| `npm.cmd test` | Exit0,35/35 unit/smoke/integration |
| `npm.cmd run test:e2e` | Exit0, build +5/5 Edge production E2E |

Browser regression xác nhận loader lấy đúng4asset rời, camera hai phe độc lập, zoom/cull/pool/sync/reset/reconnect/winner/CRUD vẫn chạy. Test mới screenshot header trước/sau build giống hệt pixel (phần y0..780 tĩnh); chụp overlay thật1080×1920 và390×693, không overflow. Đã mở ảnh mobile/desktop và contact sheet. Ảnh desktop ở3/3 gạch, mobile ở13/3 sau event mock kiểm camera; không phải số giả live. Source/rights/character approval chưa đạt không bị suy ra từ test kỹ thuật pass.

Lỗi xử lý: smoke allowlist ban đầu nhận nhầm `blob:http://127.0.0.1:3001/...` do Phaser decodePNG là request ngoài local; chỉ bổ sung đúng blob origin localhost, không nới server guard. Texture HUD có subframe khiến default frame bị đổi; chỉ rõ __BASE cho header sau khi xem ảnh. Bộ QA02 từng bị test ghi output, đã giữ ảnh mới riêng và phục hồi byte artifact gốc từ git show HEAD (không Git reset); các lần chạy sau chỉ ghi03A.

### Blocker / đầu vào cần chủ dự án

- `messi-chibi.png`: RGBA alpha thật, chibi Argentina10, đứng trái, nhìn phải/giơ nắm tay vào giữa.
- `ronaldo-chibi.png`: RGBA alpha thật, chibi Portugal7, đứng phải, nhìn trái vào giữa.
- Khuyến nghị cao>=768px, toàn bộ tóc/nắm tay nằm trong ảnh, crop nửa người/eo theo approved-ui; cùng style/ánh sáng, nhân vật tĩnh. Cần nguồn tạo/cấp phép và quyền sử dụng được owner xác nhận. Ảnh hiện có approved-ui là reference, không tự coi là asset runtime/cấp quyền thương mại.

**Bước tiếp theo:** owner cung cấp2PNG đã duyệt, tích hợp vào các slot và chụp lại QA để owner đối chiếu approved-ui. Không đánh dấu03A/03 hoàn thành, không triển khai03B hoặc04. Còn cảnh báo SQLite experimental/Phaser chunk lớn như mốc02; chưa test OBS/TikTok thật. Bộ ảnh hiện tại chỉ thể hiện phần asset/layout đang làm, không phải giao diện đã tái hiện đầy đủ.

## 2026-11-30 — hoàn thành 02 Playable

**Hiện tại: 00/01/02 hoàn thành triển khai và kiểm thử. Mốc tiếp theo 03 Visual chưa bắt đầu.** Tiếp nối source local commit `d027ebd` được chủ dự án review. Không commit/push; không nâng Phaser 3.90.0, không thêm dependency hay thay lockfile. Báo cáo mốc 00/01 bên dưới là lịch sử.

### Đã triển khai

- Dashboard `/admin`: START/PAUSE/RESUME/STOP/RESET (xác nhận reset), target/initial/auto-next, tốc độ xây/camera/batch, tỷ lệ ròng tùy chỉnh; CRUD/enable/archive/order rule động, restore defaults có xác nhận; import/export JSON, mock từng rule/số lượng/combo cumulative/đồng thời; score/wins/status/history theo source. REST refresh coalesce 350 ms, không ghi đè draft đang sửa. Header hiển thị Milestone 02.
- `/game` và `/overlay` canvas 1080×1920 giữ tỷ lệ: hai camera viewport riêng, zoom 1, lên/xuống theo build/break; HUD/background/nhân vật placeholder tĩnh, không shake/parallax/gift strip. Pool 20 brick mỗi phe, không sinh object theo chiều cao tháp; world rebase mỗi 1000 gạch. HUD dùng điểm server ngay; displayScore chỉ dùng trình diễn, gộp tối đa 20 bước cuối và batch <=2 giây. Reset/reconnect/round mới hủy cả camera/build tween và snap.
- WS `/ws`: full public game.snapshot với sessionId/revision/roundId/state/visual, snapshot khi connect và revision đổi; không gửi event ledger/rules/private admin data. Client reconnect 250 ms..5 giây, giữ tối đa snapshot mới nhất; socket cũ không cập nhật state, revision trùng/cũ bị bỏ. Không replay event sau reconnect. Slow client buffer >64 KiB bị ngắt, heartbeat 30 giây, 32 clients và 16 KiB payload; WS read-only và Host/Origin/loopback guards giữ nguyên.
- Visual validation: brickStepPx20..80, camera/singleDrop0..2000ms, comboStep20..500ms, batch100..2000ms, visible1..20/phe, particles0..120. Migration 2 chuẩn hóa legacy config vượt ngưỡng, thêm rate nếu thiếu, audit before/after + tăng revision; không xóa score/round/history/dedup. Ghi mới vượt ngưỡng bị từ chối.
- API audit trả `{sequence,timestamp,action,data}`. Doanh thu dự toán theo **115 VNĐ thực nhận/xu**, không trừ thêm chiết khấu; settings `revenueVndPerCoin` chỉnh được. Mock luôn `coinTotal/estimatedNetVnd=null`, live thiếu coin coverage cũng null. Không coi gạch là xu, không tự xóa history/dedup.

### File thay đổi

Mới: `apps/server/src/sync.ts`, `apps/web/src/live.ts`, `apps/web/src/game/PlayScene.ts`, `apps/web/src/pages/admin.css`; `tests/integration/sync.test.ts`, `tests/unit/playable-contract.test.ts`, `tests/unit/sync-client.test.ts`, `tests/e2e/dashboard.spec.ts`, `tests/e2e/playable.spec.ts`; QA trong `docs/qa/02-playable/`.

Sửa: shared schemas; server startup/WS; core stats; SQLite store/migrations; AdminPage/GamePage; defaults thêm rate115 (không đổi gameplay/mapping mặc định); tests server/store và browser smoke; docs GAMEPLAY/API/DATABASE/STATUS/PLAN/SOURCES, README. Không import ảnh approved-ui/storyboards vào runtime, không tải/copy asset bên ngoài; placeholder geometry là code mới có nhãn, không phải art chính thức.

### Lệnh và kết quả thực tế

| Lệnh | Kết quả cuối |
| --- | --- |
| `npm.cmd run lint` | Exit0, không lỗi/warning lint |
| `npm.cmd run typecheck` | Exit0, strict server/web/shared/tests/tools |
| `npm.cmd test` | Exit0, **35/35** unit/smoke/integration (tính parent/subtests), không skip |
| `npm.cmd run build` | Exit0, giữ Phaser3.90.0; warning chunk engine lớn còn như mốc trước |
| `node node_modules/@playwright/test/cli.js test` | Exit0, **4/4** Edge production, localhost + DB memory, tự start/teardown |
| `$env:QA_DEV='1'; node node_modules/@playwright/test/cli.js test` | Exit0, **4/4** Edge dev/HMR |
| `git diff --check` | Exit0; chỉ cảnh báo line ending Windows, không commit/push |

`npm run test:e2e` đã chạy build + browser; lần đầu 3/4 do selector getByLabel exact trên select có options. Đổi sang role combobox theo accessible name; hai lần toàn bộ suite cuối nêu trên đều đạt. Lint/typecheck/build không bị hạ cấu hình.

E2E đã thực hiện: Messi xây không dịch camera Ronaldo và ngược lại; đồng thời hai phe; break hạ camera; combo100/1000/10000; hai client game/overlay cùng score; forced WS close và reconnect nhận snapshot; duplicate ID không đổi điểm/camera; reset lúc trình diễn; winner/auto-next; dashboard thêm rule thứ11, sửa amount, enable/disable/archive, restore10, import/export file, mock đồng thời và cumulative, pause/resume/stop/reset; viewport1080×1920 và390×693 không overflow. Browser smoke không page error/console warning hoặc request ngoài local. Slow-client cap kiểm tra bằng unit peer; snapshot/reconnect bằng socket/browser thật, chưa chạy soak slow network vật lý.

### Lỗi tìm được và sửa

- Review phát hiện schema visual mới làm DB cũ không start: migration2 + test legacy DB RED→GREEN, audit rõ thay đổi; không reset DB.
- Review phát hiện camera300ms chạy trước displayScore2s làm tower biến mất giữa combo: đồng bộ duration/easing camera với build presentation. Browser regression đã tái hiện **0 visible bricks tại500ms** (RED), sau sửa toàn bộ E2E GREEN.
- Zod default rate trong partial PATCH làm reset rate tùy chỉnh về115: test RED→GREEN; PATCH rate dùng optional không có default, default chỉ cho đọc config đầy đủ/legacy.
- Connected status overlay trước đó đè footer: chuyển connected status thành accessible visually-hidden, chỉ hiện cảnh báo khi mất kết nối.

### QA và giới hạn

Ảnh thật dashboard desktop/mobile, game, overlay1080/mobile và burst trong `docs/qa/02-playable/`. Video `gameplay-demo.webm` quay từ canvas.captureStream/MediaRecorder trong Edge, ~4.5s build/đồng thời/break, synthetic MOCK. Không tải FFmpeg/script lạ. Đã mở ảnh dashboard-mobile và burst để kiểm tra.

`frame-sample.json`: 89 khoảng requestAnimationFrame, Edge headless WebGL390×693 idle sau burst, mean khoảng6.94ms, p95 khoảng7.1ms, **58 scene objects gồm40 pooled brick**. Đây là mẫu ngắn headless, không phải CPU/GPU profiler, FPS benchmark lúc OBS, soak30phút hay cam kết máy phát thật. Không suy ra visual gate mốc03 đã đạt.

Blocker mốc02: **không còn**. Art/chibi chính thức, âm thanh/effects hoàn thiện, connector TikFinity và OBS/LIVE thật chưa triển khai/kiểm thử; còn SQLite ExperimentalWarning và chunk Phaser ~1.2MB. Không tự mở mốc03/04, không tự xóa lịch sử/dedup, không commit/push. Hướng dẫn chạy Windows: README (`npm.cmd run dev` hoặc build/start), `/admin` điều khiển, `/overlay` hiển thị.

## 2026-11-30 — hoàn thành 01 Game Core

**Hiện tại: milestone 01 đã triển khai và kiểm chứng. Tiếp theo: 02 Playable, chưa bắt đầu.** Báo cáo 00 bên dưới giữ làm lịch sử nghiệm thu. Không đổi docs/GAMEPLAY.md, PRODUCT.md, ART.md, ARCHITECTURE.md, config/defaults.json hoặc Phaser 3.90.0; không thêm dependency và không sửa package-lock.

### Công việc hoàn thành

- Core TypeScript độc lập rendering: hai phe, snapshot target/initial, IDLE/RUNNING/PAUSED/FINISHED/STOPPED, build/break clamp, không timeout trận, winner theo thứ tự commit và một lần tăng wins.
- SQLite file-backed WAL/synchronous FULL, migrations version 1, constraints/unique indexes, settings/rules/rounds/event ledger/streak/pending context/stats/audit. Backend đọc state từ DB; mỗi unique event gói điểm/winner/stats/streak/dedup/ledger/revision trong một BEGIN IMMEDIATE transaction, không queue async không giới hạn.
- Dedup source+event ID; cumulative streak source/user/key, count lệch thứ tự/final lặp, quà pause/stop/finished và timestamp trước start không cộng bù. Thiếu key thì pending hoặc quarantine nếu không đủ tin cậy; pending đi qua pause/round boundary không được đoán. Timestamp UTC chuẩn hóa millisecond tránh so sánh ISO khác precision sai.
- Auto-next lưu deadline, kiểm tra bằng tick riêng (100 ms trên server), phục hồi round FINISHED quá hạn trước khi listen. Target/initial mới chỉ dùng trận kế; tắt autoNext/stop/reset hủy deadline. RUNNING không có giới hạn thời gian.
- API gameplay settings, rule CRUD/bật-tắt/order/archive, restore có xác nhận, reset có xác nhận và audit, lịch sử/events phân trang, config export/import atomic. Mặc định 10 rule (5/phe), số rule động; đã test import 200 rule, không khóa số lượng vào 10. Chỉ chọn effect/sound key có trong defaults hiện có.
- Mock provider seed/ID riêng, ép source=mock, không cho client giả source live/coin. Mock/tikfinity có gift stats và wins riêng, không cộng vào một nhóm thật. Không connector/live call; chọn mode tikfinity chỉ lưu cấu hình và chặn mock. Coin/revenue không suy đoán; chưa có tính doanh thu ước lượng.
- Giữ guard localhost/Origin/Host/WS Bootstrap; thêm JSON boundary, payload 16 KiB (config import 1 MiB), HTTP connection cap 128, query paging max 100. WS vẫn bootstrap status read-only; game WS/overlay score sync thuộc 02.
- Skeleton chỉ sửa hai câu trạng thái SQLite/Core cho đúng hiện trạng; không thêm UI điều khiển, art, animation hay camera. Browser QA 01 dùng DB memory, giữ nguyên 8 ảnh nghiệm thu 00.

### File đã tạo

- `apps/server/src/core/round.ts`, `core/engine.ts`, `core/errors.ts`.
- `apps/server/src/db/migrations.ts`, `db/store.ts`, `providers/mock.ts`, `api/core.ts`.
- `tests/unit/core.test.ts`, `engine.test.ts`, `store.test.ts`, `mock.test.ts`; `tests/integration/core-api.test.ts`.
- `docs/CORE-IMPLEMENTATION.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/qa/01-core/README.md` và 8 ảnh dev/production admin/game/overlay 1080×1920/390×693.

File đã sửa: `packages/shared/src/index.ts`, `apps/server/src/server.ts`, `apps/server/src/index.ts`, `apps/web/src/pages/AdminPage.tsx` (text), `tests/unit/server.test.ts`, `tests/e2e/bootstrap.spec.ts` (thư mục ảnh), `playwright.config.ts` (DB memory cho QA), `package.json` (thêm nhóm unit/integration), `README.md`, `BAT_DAU.md`, `docs/STATUS.md`, `docs/PLAN.md`, `docs/SOURCES.md`.

Output local không commit: dist/node_modules có sẵn; DB QA riêng `data/qa/01-shutdown.sqlite`, backup/WAL/SHM, fixture DB tạm trong temp. Tất cả là dữ liệu synthetic; không có token/cookie/live/PII thật. Không xóa/reset Git hoặc DB; không init Git vì workspace vẫn chưa có repository.

### Kiểm thử thực tế

Môi trường giữ Node v24.12.0, npm.cmd 11.6.2, Windows x64, SQLite 3.50.4 và dependency đã khóa từ 00.

| Lệnh / kiểm tra | Kết quả cuối |
| --- | --- |
| TDD: `node --test tests/unit/core.test.ts`, store/engine/mock và integration tương ứng | Đã quan sát RED trước code; GREEN sau triển khai. Test bug keyless pause và timestamp precision có RED→GREEN riêng |
| `npm.cmd run lint` | Exit 0, không lỗi/warning lint |
| `npm.cmd run typecheck` | Exit 0, strict shared/server/web/tests/config tools |
| `npm.cmd test` | Exit 0, **30/30**: 28 unit/smoke (tính cả parent/subtests), 2 integration; không skipped/cancelled |
| `npm.cmd run test:integration` | Exit 0, **2/2**, HTTP/socket/DB thật |
| `npm.cmd run build` | Exit 0; shared/server/web, giữ Phaser 3.90.0 |
| `npm.cmd run test:e2e` | Exit 0, **1/1** Edge production, tự build/start/teardown, DB memory |
| `$env:QA_DEV='1'; npm.cmd run test:e2e` | Exit 0, **1/1** Edge dev/HMR, tự teardown |
| QA dev file DB + local HTTP mock, dừng cưỡng bức đúng cây tiến trình QA, mở lại `startServer` trên cùng DB, `close()` và đọc backup | Phục hồi RUNNING, Messi=10/Ronaldo=0, revision=3; backup đọc được, PRAGMA integrity_check=ok |

Coverage hành vi: build 1/10/100/10.000, **10.000 unique event xây riêng lẻ**, break quá số gạch, 100 HTTP gifts đồng thời chia hai phe rồi replay 100, hai winner candidate đồng thời chỉ có một win, no timeout sau clock +1 năm, combo 1/2/5/5 và 5/2/7/7, user/key/source isolation, unknown/disabled/archive, pause/stop/finish-window/round boundary, timestamp không fraction và nhiều chữ số fraction, reset/restore confirmation, auto-next fake clock đúng ranh giới + timer server thật, import 200 rule và invalid import rollback, source/coin spoof rejection, restart settings/rules/round/streak/dedup/wins, SQLite failed-ledger trigger rollback cả score/winner/streak/stats/revision, migration idempotence/WAL/backup/integrity và unique enabled gift mapping.

Browser chỉ kiểm tra skeleton/admin status, navigation, một canvas/WebGL/Phaser3.90.0, tỷ lệ và không overflow ở 1080×1920/390×693, không warning/error browser console và không request ngoài local. Đã mở ảnh QA kiểm tra. Không suy ra overlay đã sync core hoặc đạt visual gate.

### Lỗi đã phát hiện và sửa

- Keyless final đáng tin ban đầu bị giữ nhầm trạng thái quarantine; điều chỉnh cho đi qua các guard bình thường rồi mới tính.
- Pending keyless đi qua pause/round có thể cộng toàn count: thêm pending context bảo thủ/blocked và test regression, không suy đoán streak identity.
- Review độc lập tìm lỗi ISO string precision (`...00Z` lọt vào round start `...00.500Z`): normalize timestamp ở shared boundary; test RED→GREEN cho cả event thường và keyless pending. Không còn Critical/Important được review ghi nhận sau bản sửa.
- Import JSON 200 rules vượt limit 16 KiB: tách hạn mức import 1 MiB, giữ 16 KiB cho event/settings/rule mutations, test cả import hợp lệ và quá 1 MiB.
- Typecheck bắt seed bị suy luận thành UUID template type: khai báo options seed là string. Lint bắt type-only import, regex control character, error handler arity: sửa bằng import type, character-code validation và giữ 4 tham số Express error handler. Không hạ rule lint/strict hoặc bỏ test.

### Giới hạn và bước tiếp theo

- Chỉ 00/01. Chưa có official UI, animation, camera đôi, game WS snapshot/reconnect hoặc connector TikFinity/OBS/LIVE thật; các payload live trong unit test là fixture nội bộ, không phải bằng chứng feed thật.
- History được phân trang, ledger/dedup giữ bền vững; chưa bật policy tự xóa retention vì chưa chốt thời hạn. Không tự thêm giá trị retention rồi xóa dữ liệu. Hiện không có 30 phút soak hoặc benchmark FPS/core throughput chính thức.
- SQLite ExperimentalWarning và bundle Phaser ~1.20 MB minified/319 KB gzip vẫn như 00; không che warning. NO_COLOR/FORCE_COLOR warning chỉ ở runner terminal.
- Integration đã kiểm chứng shutdown `server.close()` tạo backup. PTY của công cụ không chuyển được Ctrl+C thành Windows console signal trong lần QA thủ công; đã dọn đúng cây tiến trình QA, không coi đó là kiểm chứng Ctrl+C tương tác. Kill cưỡng bức không đảm bảo chạy backup hook; khả năng phục hồi SQLite sau forced stop đã được kiểm tra riêng.

**Blocker milestone 01: không còn.** Bước tiếp theo khi được yêu cầu: `prompts/02-PLAYABLE.md`, nối admin/WS/renderer vào core và giữ backend là nguồn state duy nhất. Hướng dẫn chạy/mock/API trong README và docs/API.md.

## 2026-11-30 — hoàn thành 00 Bootstrap

Thực hiện `prompts/00-BOOTSTRAP.md`; chỉ milestone 00. Mốc tiếp theo: **01 Core, chưa bắt đầu**. Không thay đổi luật/gameplay/art hoặc `config/defaults.json`. Chưa có runtime asset tách lớp, animation code, camera hai phe hoặc phiên TikFinity/OBS thật.

### Đã làm

- npm workspaces `apps/server`, `apps/web`, `packages/shared`; scripts dev/build/start/typecheck/lint/test/test:e2e và check:env, TypeScript strict, npm lockfile, engine Node 24/npm 11. Dependency lifecycle scripts tắt bằng .npmrc.
- Server Express chỉ listen `127.0.0.1:3001`; Host/Origin/remote-address guards, API `/api/status`, WS `/ws` read-only, payload tối đa 16 KiB, tối đa 32 WS clients, không có queue sự kiện nghiệp vụ. API chưa triển khai trả 404; không có mutation/game engine/provider chạy ngầm.
- SQLite bundled Node được probe bằng truy vấn thật trên `:memory:` rồi đóng; chưa tạo file DB/tables/migrations của milestone 01.
- Shared Zod schemas/types cho defaults, rule, team, round status và bootstrap HTTP/WS status; đọc/validate config gốc khi server khởi động. Không tự gán gift ID.
- React skeleton `/admin`, Phaser 3.90.0 skeleton `/game` và `/overlay`, canvas 1080×1920 giữ tỷ lệ. Không import references vào runtime, không dữ liệu người xem/quà giả, không âm thanh hoặc animation.
- Một server phục vụ Vite + HMR ở dev và static build ở production. Cleanup khi dừng server; README Windows và BAT_DAU cập nhật.

### File đã tạo

- Root: `package.json`, `package-lock.json`, `.npmrc`, `.node-version`, `tsconfig.base.json`, `tsconfig.tools.json`, `eslint.config.mjs`, `playwright.config.ts`.
- `apps/server/`: `package.json`, `tsconfig.json`, `src/server.ts`, `src/index.ts`.
- `apps/web/`: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/styles.css`, `src/game/BootstrapScene.ts`, `src/pages/AdminPage.tsx`, `src/pages/GamePage.tsx`.
- `packages/shared/`: `package.json`, `tsconfig.json`, `src/index.ts`.
- Tests/scripts: `tests/unit/shared.test.ts`, `tests/unit/server.test.ts`, `tests/e2e/bootstrap.spec.ts`, `scripts/check-environment.mjs`.
- QA: `docs/qa/00-bootstrap/README.md` và 8 PNG: `dev-admin`, `dev-game`, `dev-overlay-1080x1920`, `dev-overlay-390x693`, cùng 4 ảnh tiền tố `production-` tương ứng.
- Output local được ignore: node_modules và dist trong từng workspace. Không có .env/DB/token được tạo. Thư mục chưa có Git repository, không init/reset/commit.

File tài liệu đã sửa: `README.md`, `BAT_DAU.md`, `docs/STATUS.md`, `docs/PLAN.md`, `docs/SOURCES.md`. Các tài liệu nguồn luật/thiết kế, prompts, config và references giữ nguyên.

### Phiên bản thực tế

Windows win32 x64, Node **24.12.0**, npm.cmd **11.6.2**, Git **2.51.0.windows.2**, SQLite bundled **3.50.4**. Phaser **3.90.0**, React/React DOM **19.3.1**, Vite **8.4.0**, plugin React **6.3.0**, Express **5.3.0**, ws **8.23.1**, Zod **4.6.7**, TypeScript **5.9.3**, ESLint **10.16.0**, typescript-eslint **8.74.0**, Playwright **1.65.1**. Types và license chi tiết trong SOURCES/package-lock. `phaser-core` đã kiểm tra hỗ trợ giữ 3.90; không dùng API renderer Phaser 4.

### Lệnh và kết quả thực tế

| Lệnh | Kết quả |
| --- | --- |
| `node --version`, `npm.cmd --version`, `git --version` | Các phiên bản trên; npm.ps1 bị ExecutionPolicy chặn, npm.cmd chạy được |
| `npm.cmd install ... --ignore-scripts` | Cài dependency + workspace links và khóa package-lock; không chạy lifecycle scripts |
| `npm.cmd ci --ignore-scripts --no-fund --no-audit --prefer-offline` | Exit 0, cài lại 204 packages từ lockfile |
| `npm.cmd ls --depth=0` | Exit 0, không missing/invalid peer dependencies |
| `npm.cmd run check:env` | Exit 0, Node24/win32/x64/SQLite3.50.4/Phaser3.90.0 |
| `npm.cmd run lint` | Exit 0, không lỗi/warning lint |
| `npm.cmd run typecheck` | Exit 0, shared/server/web cùng tests/config tools strict |
| `npm.cmd test` | Exit 0, **8/8** (gồm test cha và 5 HTTP/WS subtests + 2 schema tests) |
| `npm.cmd run build` | Exit 0, build shared/server/web; còn warning bundle Phaser lớn |
| `npm.cmd run test:e2e` | Exit 0, **1/1**, production qua `npm start`; Edge/WebGL, ba route, 1080×1920 và 390×693, không lỗi/warning browser console, không request ngoài local |
| `$env:QA_DEV='1'; npm.cmd run test:e2e` | Exit 0, **1/1**, cùng smoke trên `npm run dev`, HMR kết nối và server ổn định |
| `npm.cmd audit --omit=dev --json` | Exit 0, 0 advisory của runtime dependency tại thời điểm kiểm tra; không phải audit toàn bộ toolchain |

Smoke test mở socket thật: xác nhận listen address `127.0.0.1`, truy vấn SQLite thật, từ chối Host/Origin ngoài local và Origin null, mutations thiếu Origin, WS thiếu/sai Origin/Host, path sai, lệnh client và payload vượt 16 KiB. Browser test tự khởi động/tắt server, kiểm tra canvas duy nhất/Phaser version/WebGL/tỷ lệ/overflow và điều hướng. Đã mở ảnh QA để kiểm tra render; chỉ nghiệm thu skeleton, **chưa đạt visual gate mốc 03**.

### Lỗi phát hiện và cách xử lý

- `tsx` không chạy trong sandbox (`uv_os_get_passwd ENOMEM`): bỏ dependency này, dùng type stripping của Node 24; TS chỉ dùng cú pháp erasable, import .ts được tsc rewrite sang .js khi build.
- ESLint 9 được npm báo hết hỗ trợ: chọn ESLint 10 tương thích typescript-eslint; không chọn TypeScript 7 latest vì ngoài peer range. ESLint bắt thiếu import URL trong script môi trường; đã thêm `node:url`, rerun lint đạt.
- Playwright production lần đầu assertions đạt nhưng teardown bị sandbox Windows chặn quản lý cây tiến trình; đã xác minh và dừng đúng server QA do phiên đó tạo. Các lần E2E cuối chạy bằng quyền công cụ cho phép teardown, tự thoát exit 0, không để server cũ giữ cổng.
- Dev test lần đầu không chạy vì cổng QA cũ còn giữ; sau đó phát hiện Node watch theo dependency Vite/cache gây restart và ERR_CONNECTION_REFUSED. Giới hạn watch vào source server, shared/dist và config; dev E2E chạy lại đạt.
- Vite 8 cảnh báo `server.hmr.server` deprecated: đổi sang `server.ws.server` theo typings cài thực tế; dev E2E không còn cảnh báo này.
- Review độc lập read-only theo Superpowers: không phát hiện Critical/Important. Minor về shared không tự compile khi sửa src đã ghi cách restart dev trong README; không thêm watcher phụ ở bootstrap.

### Cảnh báo và giới hạn còn lại

- `node:sqlite` trên Node 24.12.0 phát ExperimentalWarning thật; không tắt/che warning.
- Phaser lazy chunk 1,195.90 kB minified / 319.21 kB gzip, Vite báo vượt 500 kB. Không nâng ngưỡng để che warning hoặc tối ưu engine ngoài scope.
- Terminal QA có warning NO_COLOR/FORCE_COLOR do môi trường runner; browser console không có warning/error. Không phải lỗi runtime game.
- Chưa test FPS/soak, SQLite persistence, luật/dedup, camera/animation, CRUD/mocks, reconnect state, TikFinity, OBS hay LIVE thật. Chưa sản xuất asset/audio, chưa đạt art acceptance.

**Blocker mốc 00: không còn.** Bước tiếp theo khi có yêu cầu: thực hiện `prompts/01-CORE.md`, giữ backend là nguồn trạng thái duy nhất; chưa triển khai mốc đó trong phiên này.
