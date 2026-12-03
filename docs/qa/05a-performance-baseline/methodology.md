# Phương pháp đo 05A

Baseline b26bb4f605f7a6b298bdb5aa7cd42f2a9ef37e24; Node24/npm11, production web build. Chỉ local/offline, không TikTok server hoặc OBS/photon-to-photon.

Pipeline theo source: TikfinityProvider nhận frame, JSON.parse, normalizeTikfinity, GameEngine.ingest Zod validation; transaction BEGIN IMMEDIATE, dedup/source+eventID, đọc round/rules/streak, applyGift, ghi round/stats/ledger/revision, COMMIT; presentation observer sau COMMIT gọi notify snapshot rồi presentation serialization/sendSnapshot; browser JSON/schema, PresentationGate(session/revision/round), PlayScene state/effect apply, Phaser postrender. Audio đi theo presentation đã accept. MOCK parse input và gọi engine trực tiếp qua REST, không có chặng upstream TikFinity.

Các clock Node performance.now/hrtime và browser performance.now được đo độc lập. Không trừ clock Node khỏi browser. Fixture-send→NodeQA matching snapshot/presentation là elapsed một clock, bao gồm eventloop/core/DB/broadcast và callbacksubscriber, không phải wire-only latency. Browser receive→gate→renderer→postrender là cùng clockbrowser. Chặng HTTPrequest→observedframe nếu có chỉ là roundtrip proxy được ghi tên, không khẳng địnhT0 backend→display.

T0/T1/T4 tuyệt đối ở production không có public stamp thì unavailable; không đổi protocol để bịa số. Backend wrapper đo duration SQL/transaction/commit trên instanceQA, có overhead instrumentation; normalize/validation/core microbenchmark riêng không cộng với nested spans thành tổng. T7 postrender chỉ chứng minh hook renderer đã chạy; không chứng minh compositor/scanout vật lý. T9 schedule WebAudio không phải tiếng tới loa. Không gọi thời gian animation hoàn thành là ping.

Quick dùng cửa sổ ngắn để kiểm runner/correctness, không thay full baseline. Full durations/sample count/repetitions được ghi trong từng JSON; thấp sample count không làm percentile tail đáng tin. Full chạy các module tuần tự, không chạy test/lint/build hay phép đo khác song song. Warmup/seed/setup tách khỏi đo. Databasefile riêng giữ WAL/synchronous=FULL, memory chỉ control. Seed tổng hợp được ghi trong DBmodule notes, không phải payload thực. Dùng schema hiện tại không sửa index/migration, tối đa100k mặc định;1m optional chưa đo.

Windows hardware: scripts/benchmark/environment.ps1 chỉ đọc CPU/RAM/GPUdriver/powerlabel/storage/display và số tiến trình nhóm Node/Edge/OBS/TikFinity. Không tên tài khoản/serial, không đổi cấu hìnhWindows. Node CPU/RSS/heap scope riêng, CDP heap không phải RAM toànbrowser. VRAM/GPU usage/diskactivity không có counter đáng tin phải unavailable; không gán0.

Chạy với dependencies hiện tại:

```powershell
npm.cmd run benchmark:quick
npm.cmd run benchmark:full
# Có thể chạy/resume từng module; mỗi module dùng database/port riêng.
node scripts/benchmark/run.ts --full --only=backend
node scripts/benchmark/run.ts --full --only=database
node scripts/benchmark/run.ts --full --only=websocket
node scripts/benchmark/run.ts --full --only=renderer
# Headed là phép đo riêng, cần người vận hành giữ cửa sổ foreground.
```

Quick outputs trong quick/, full tại gốc thư mụcQA. Chỉ runner opt-in mới bật GOAT_BENCHMARK=1; browserprobe chỉ bật với querybenchmark=1 trên loopback. Không khởi độngbenchmark từ npm test thông thường. Ctrl+C yêu cầu dừng sau module hiện tại, không ngắt tức thì; module có finally cleanup nguồn/socket/browser/store và chỉ xóa thư mục temp do chính module tạo. Không xóa artifactQA hoặc DBoperator.

Target để so sánh (không phải điều kiện épPASS): localRTT P95≤5ms, backendP95≤20ms, clock-safe localreceive→frame proxy≤100ms nếu đo được, loopdelayP95≤10ms, framebudget16,67ms. Frame quábudget là longframe, không tự gọi droppedframe.
Renderer báo cả frameTimeMs toàncửa sổ và activeEffectFrameTimeMs chỉcác frame animating/effectsActive để single effect không bị che bởi phần idle còn lại. Số mẫu nhỏ vẫn chỉ mô tả, không suy thông lượng hoặc latency maximum từ một event. Screenshotfull ở cuốicửa sổ là trạng thái end-window, không dùng làm bằng chứng peakFX.

Giữ FPS/vsync/game config hiện có, không uncap hoặc giảm chất lượng theo mẹo profiler vì phạm vi05A yêu cầu giữ cấu hình đã chốt. FPS capping không cho biết GPU headroom; POST_RENDER interval chỉ là cadence trong điều kiện browser này. Không đo GPU-time bằng frameinterval.
