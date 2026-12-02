# QA 04B — Admin Dashboard Redesign

Ngày: 2026-12-02 (Asia/Bangkok). Baseline `70a38f0` sau 04-FIX. Đã triển khai giao diện; **chưa tự đánh dấu chủ dự án nghiệm thu hình ảnh**. Toàn bộ dữ liệu thử nghiệm dùng SQLite memory hoặc thư mục test tạm; không thao tác DB operator. Không kiểm chứng TikTok LIVE/OBS thật.

## 1. Vấn đề cũ và đối chiếu thiết kế

Đã mở admin cũ bằng Edge trước khi sửa: ở viewport1440×900, trang dài5.875px, không sidebar, điều khiển trận nằm sau audio/provider, các nút nghe thử sát nhau và checkbox/nhãn lệch. Bằng chứng: [before-desktop.png](before-desktop.png), [before-layout.json](before-layout.json).

Đã mở trực tiếp `references/admin-dashboard-reference.png` và dùng `docs/ADMIN_DESIGN.md` làm quy chuẩn. Bản mới giữ thứ tự topbar →4KPI →battle khoảng2/3 và provider1/3 →hoạt động, sidebar248px, header72px desktop, navy/cyan/ruby, score nổi bật, SVG outline và khoảng cách nhất quán. Không dùng reference làm runtimeimage. Các số trong ảnh không được đưa vào production; ảnh QA có MOCK thật từ API của backend test.

Không có font Inter local phù hợp, dùng SegoeUI/Arial/systemfont hỗ trợ tiếng Việt theo spec, không CDN. KPI thay “tổng trận” bằng **tổng trận thắng** lấy từ thống kê đầy đủ có sẵn; không cộng số dòng của trang lịch sử. Doanh thu MOCK hiển thị không áp dụng; thiếu coin/coverage vẫn thiếu dữ liệu. Không thêm chart hoặc telemetry giả.

## 2. Thiết kế và component

Đủ10mục: Tổng quan, Trận đấu, TikFinity, Mapping quà, Thử nghiệm, Lịch sử, Thống kê, Âm thanh, Cấu hình, Sao lưu. Topbar ổn định, nav active/hover/focus, collapse/iconrail, mobile native dialog với Escape và trả focus. Chỉ trạng thái thu gọn được lưu localStorage; hash chọn view, không lưu gameplay hoặc nguồn chính thức phía client.

- `useAdminController`: một WS/snapshot, root state, CRUD/config/mock/import/export/history theo API hiện hữu. Nhóm save game/visual/revenue PATCH riêng; không reset draft nhóm khác.
- `useProviderController`: trích logic04-FIX, shared cho overview/TikFinity/statistics. Giữ mutex ref/epoch, responsePOST chính thức, polling status1s riêng stats/catalog1s. Bỏ GET/rules trùng vì root đã đọc theo revision.
- `AdminBattle`: BattleControl/ScoreBoard/Metric/ActivityTable/Statistics dùng state backend. Progress clamp0–100%, nguồn trận và cấu hình tách riêng.
- `AdminMapping`: search/filter phe/action/enabled/mapped, động không hardcode10; giữ archive/restore confirm. Native editor đủ field/validation, GiftID128ký tự theo contract. Escape giữ draft, thay draft cần xác nhận.
- `AdminViews`: settings/test/history/backup. TestCenter giữ guard MOCK, combo/parallel/quickaction, hiển thị kết quả server. History phân trang20quà/10trận và source; tabs hỗ trợ phím mũi tên/Home/End. Import1MiB, confirm và export config giữ nguyên.
- `AudioPanel`:6preview tiếng Việt theo3cột desktop, slider phần trăm, mute/victory/save; giữ `GameAudio`/WebLocks. Rời view hoặc dừng preview nhả ownership, không tạo player lúc chỉ điều hướng.
- `AdminDialog`/`AdminIcon`: focus trap native, focus khởi đầu/trả focus; SVG local thống nhất, không emoji. CSS scoped `.admin.dashboard`, token trung tâm, target≥44px, gap12px (row actions8px), reduced motion.

## 3. File thay đổi

Production sửa `apps/web/src/pages/AdminPage.tsx`, `ProviderPanel.tsx`, `AudioPanel.tsx`, `admin.css`. Mới: `useAdminController.ts`, `useProviderController.ts`, `AdminBattle.tsx`, `AdminMapping.tsx`, `AdminViews.tsx`, `AdminDialog.tsx`, `AdminIcon.tsx` trong cùng thư mục.

Mới `tests/e2e/admin-redesign.spec.ts` (3case) và `admin-navigation.ts`. Điều chỉnh navigation/selectors của `dashboard.spec.ts`, `provider-source.spec.ts`, `tikfinity.spec.ts`, `final.spec.ts`, `bootstrap.spec.ts`; giữ mục tiêu/assertions cũ. Các E2E game khác chỉ đổi outputpath sang thư mục QA04B để bảo toàn evidence mốc cũ. `playwright.config.ts` không đổi.

Cập nhật `docs/STATUS.md`, `docs/PLAN.md`; báo cáo/ảnh/log/audit ở thư mục này. `docs/ADMIN_DESIGN.md` và ảnh reference là tài liệu chủ dự án cung cấp, giữ nội dung. Cache `.impeccable` được tool tạo khi phân tích reference, không phải runtimeasset.

## 4. Chức năng được bảo toàn

04-FIX: active source, pending, success, HTTP status/reason bên cạnh nút; POSTresponse cập nhật ngay, chống click dồn bằng ref và chống GET cũ bằng epoch. Thống kê503 không chặn source. Có guard409 cho RUNNING/PAUSED/auto-next; hướng dẫn Dừng trận, không tự stop/reset. Nguồn round cũ bất biến; configuredsource được lấy riêng. Connect/disconnect vẫn theo nguồn/socket, socketlocal không đồng nghĩa LIVE xác minh. Nguồn giữ qua reload và backendrestart.

START/PAUSE/RESUME/STOP/RESET, dynamicmapping, single/combo/parallel MOCK, settings/import/export, income null/115VNĐxu tùy chỉnh, pagehistory và SQLite transaction giữ nguyên API. Không đổi backend/database/migrations, TikFinity adapter/dedup, shared/defaults/lockfile/dependency, `styles.css`, Phaser3.90.0, game/overlay/texture/camera/animation hoặc `audio.ts`. Không xóa history, mapping hay thống kê; không đổi guards localhost. Không commit/push hoặc làm05/06.

## 5. Kiểm thử thực tế

Node24.12.0, npm11.6.2, Playwright1.65.1/Edge headless WebGL. QA_PORT3019, fixture/provider tests dùng port ngẫu nhiên và memory/tempDB.

| Kiểm tra | Kết quả |
| --- | --- |
| RED trước redesign | Test nav10mục FAIL đúng do chưa có sidebar |
| `npm.cmd run lint` | Exit0, [lint.log](lint.log) |
| `npm.cmd run typecheck` | Exit0, [typecheck.log](typecheck.log) |
| `npm.cmd test` | Exit0,46/46 unit/smoke/integration, [log](unit-integration.log) |
| `npm.cmd run build` | Đã chạy riêng và trong E2E, Exit0 |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0,16/16 (13cũ+3mới), [e2e.log](e2e.log) |
| QA nav/layout/resource/draft/audio/contrast tập trung |1/1 đạt sau sửa phép đo; [layout-audit.json](layout-audit.json) |
| Impeccable source detect |0finding; [impeccable-source.json](impeccable-source.json) |
| Impeccable rendered desktop/mobile |Mỗi viewport3cảnh báo nested-cards; Exit2, phân tích bên dưới |

3E2E mới kiểm đủ10nav,1WS, khôngcanvas, collapse/drawer/focus/Escape/draft, desktop/mobile10view,6viewport không overflow, tọa độ saucapture, controls44px, contrast, timer/listener, partialsave giữ draft, audio ownership,6preview/save, historykeyboard, search/filter và loading/503/409/active feedback.13E2E cũ giữ hồi quy game00–03D và04-FIX/providerfixture/CRUD/import/export.

Một vòng đầu animation cũ FAIL khi WS generation2→3 trong lúc kiểm break; backend snapshot có điểm mới nhưng không replay hiệu ứng sau reconnect (đúng cơ chế). Có khoảng gián đoạn clock/runtime lớn trong log; không kết luận chính xác nguyên nhân OS. Lưu [initial-animation-failure.md](initial-animation-failure.md). Không sửa gameplay/renderer hoặc nới assertion; những lần fullsuite tiếp theo đã chạy qua case này.

Hai lỗi ở công cụ QA đã điều tra: fullPage screenshot của Edge/Playwright kích lại transition margin-left trong capture dù tọa độ trước chụp đúng. Dùng `animations:'disabled'` cho **ảnh admin**, kiểm workspace.x248 sau ảnh (mobile0), không tắt animationgame. Phép đếm listener ban đầu tính thêm13handler `_hitTargetInterceptor`/`__playwright_global_listeners_check__` do Playwright, đã lưu code ở [listener-debug.json](listener-debug.json). Nay tách đúng applicationhandlers và assert1→1; timer3→3, WS1 qua nhiều nav. Không triển khai PerformanceMonitor/soak benchmark.

## 6. Audit giao diện

Đã mở trực tiếp ảnh desktop/mobile và so với reference, sửa mobile table ép tên dọc thành scroll nội bộ/nowrap; căn đều header team và số; tăng metadata tối thiểu12px; borderinput rõ hơn; thêm accessible name cho link iconmobile; giữ draft khi tạo/sửa rule khác bằng confirm.

| Chiều đánh giá theo Impeccable audit | Điểm /4 | Bằng chứng/giới hạn |
| --- | --- | --- |
| Accessibility |3 |Native labels/dialog/focus, keyboardtabs, kiểm contrast chữ nhìn thấy; chưa screenreader audit đầy đủ |
| Performance |4 |1WS/3timer ổn định, không Phaser/admin, không dependency/animationloop/polling mới; không phải benchmark tải |
| Theming |3 |Token scoped và systemfont, còn các màu dẫn xuất viết trực tiếp cho từng trạng thái |
| Responsive |3 |6viewport và controls44px, tablescroll riêng; chỉ browseremulation, chưa thiết bị cảm ứng thật |
| Integrity |4 |10view cùng controller, KPI thật/scope rõ, guard/API được giữ |
| **Tổng** |**17/20 — Good** |Đánh giá kỹ thuật, không thay quyền nghiệm thu của owner |

Detector lần đầu có chữ10–11px; đã tăng lên12px. Contrast chữ nhìn thấy thấp nhất trong20view checks là5,66:1. Kết quả sau sửa trong [impeccable-audit-results.json](impeccable-audit-results.json), [desktop](impeccable-1440x900.json), [mobile](impeccable-390x844.json). Ba cảnh báo còn lại là teamcard trong Battlecard, hộp cảnh báo nguồn trong Providercard, khung tablescroll trong Activitycard. Đã xem bằng ảnh thật và giữ vì cấu trúc được ảnh/spec yêu cầu; **không báo detector sạch** và không thêm ignore để che cảnh báo.

Impeccable context báo drift ở tài liệu setup PRODUCT/design cũ. Không chạy doctor hoặc sửa setup ngoài scope. Dùng `ADMIN_DESIGN.md` và reference chủ dự án làm nguồn thiết kế; không coi cache build-phase hay audit số điểm là owner approval.

## 7. Ảnh và evidence

| Trang | Desktop1440×900 | Mobile390×844 |
| --- | --- | --- |
| Tổng quan |[Ảnh](overview-desktop.png) |[Ảnh](overview-mobile.png) |
| Trận đấu |[Ảnh](battle-desktop.png) |[Ảnh](battle-mobile.png) |
| TikFinity |[Ảnh](tikfinity-desktop.png) |[Ảnh](tikfinity-mobile.png) |
| Mapping |[Ảnh](mapping-desktop.png) |[Ảnh](mapping-mobile.png) |
| Thử nghiệm |[Ảnh](testing-desktop.png) |[Ảnh](testing-mobile.png) |
| Lịch sử |[Ảnh](history-desktop.png) |[Ảnh](history-mobile.png) |
| Thống kê |[Ảnh](statistics-desktop.png) |[Ảnh](statistics-mobile.png) |
| Âm thanh |[Ảnh](audio-desktop.png) |[Ảnh](audio-mobile.png) |
| Cấu hình |[Ảnh](settings-desktop.png) |[Ảnh](settings-mobile.png) |
| Sao lưu |[Ảnh](backup-desktop.png) |[Ảnh](backup-mobile.png) |

Bổ sung overview1920×1080,1366×768,768×1024,390×693; [collapse](sidebar-collapsed.png), [drawer](mobile-drawer.png), [editor](rule-editor.png), [active](source-active.png), [HTTP409](http409.png), [loading](loading-state.png), [error](error-state.png), [empty](empty-state.png). Source-fault/SQLite/WS evidence: `stats-failure-evidence.json`, `stats-failure.png`, `guard409-controls.png`, `stopped-round.png`. Video và ảnh game/overlay trong thư mục này là hồi quy cũ được chạy lại, không có asset/game mới.

SVG trong `AdminIcon.tsx` được tự vẽ bằng code trong nhiệm vụ này, không lấy thư viện/iconpack/emoji. Font dùng từ hệ thống, không sao chép/đóng gói font. Reference/ADMIN_DESIGN do chủ dự án cung cấp, chỉ tham chiếu, quyền phân phối độc lập chưa xác minh. Skill local dùng Impeccable (`C:/Users/ASUS/.agents/skills/impeccable`), Superpowers (TDD/debugging/verification/requesting-code-review) và Ponytail; không cài plugin/skill, không phân phối nội dung skill; quyền của các skill không được chứng nhận lại trong04B. Review độc lập chỉ đọc đã xác nhận các guard và phát hiện/sửa lỗi draft/accessibility.

## 8. Giới hạn và nghiệm thu Windows

Không có dependency mới. Vite còn cảnh báo gamechunk1,22MB của Phaser; SQLite còn ExperimentalWarning như baseline. Audit chưa phải chứng nhận WCAG đầy đủ, chưa chạy screenreader/touchphysical/OBS/soak, chưa có payloadTikFinity1.7.0 thực. Giữ LIVE chưa xác minh và không yêu cầu phát LIVE/gửi quà thật. Quyền thương mại asset cầu thủ cũ không được suy ra từ việc redesign.

Trong PowerShell với Node24/npm11 và dependencies đã có:

```powershell
cd D:\goat-tower-battle
npm.cmd run build
npm.cmd start
```

Mở `http://127.0.0.1:3001/admin` (Tổng quan mặc định). Dev: `npm.cmd run dev`. Nếu cổng3001 đang dùng, chọn port riêng bằng `$env:GOAT_PORT='3019'`; không kill tiến trình operator. Kiểm thử bằng `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `$env:QA_PORT='3019'; npm.cmd run test:e2e`. QAserver dùng memory tự quản lý, không cần xóa DB.

Owner kiểm sidebar10mục/collapse/mobile, bố cục reference, trạng thái nguồn và409, điều khiển trận, mapping/editor/draft, MOCKsingle/combo, history/statistics, previewaudio, nhóm save và import/export trên DB thử riêng. Đối chiếu game/overlay đã chốt; sau đó xác nhận nghiệm thu hình ảnh04B. Không tự đánh dấu bước này hoàn tất.