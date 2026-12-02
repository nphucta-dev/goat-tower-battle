# 04B — Admin Dashboard Redesign

Baseline70a38f0. Spec: docs/ADMIN_DESIGN.md + goal-objective.md (attachment owner) + references/admin-dashboard-reference.png. Impeccable Operate / comp-led; hình đã được owner chọn, số/controls dùng nghiệp vụ backend hiện có.

- [x] Khảo sát bằng browser và đo reference; shell248px sidebar/72px topbar, bốn KPI, lưới battle2/3+provider1/3, bảng hoạt động.
- [x] Regression RED cho10menu/collapse/drawer, giữ mộtWS/provider controller, draft và audio ownership, filters/modal, snapshots6viewports.
- [x] Tách controller Provider04-FIX để Tổng quan/TikFinity/Thống kê dùng chung, giữ epoch/loading/HTTP409/pollfrequency. Tách BattleControl/Metric/Activity/icon/Dialog theo nhu cầu.
- [x] Dựng shell và đủ10view: overview/battle/tikfinity/mapping/testing/history/statistics/audio/settings/backup. Native dialog quản lýfocus/Escape, dữ liệu rule draft giữ ở dashboard; audio release khi rời view.
- [x] CSS scoped tokens theo spec; SVG local, systemfont có tiếngViệt, khôngCDN/dependency mới; 44pxcontrols, gap12/8px, checkbox đồng hàng, bảng scroll riêng, reducedmotion.
- [x] Cập nhật selector/navigation regression13E2E giữ assertions;46unit/integration +lint/typecheck/build/E2E; thêm navigation/socket/timer checks, import/export/audio/CRUD/04FIX cases.
- [x] Ảnh thật desktop/mobile10view và trạng thái/6viewport; Impeccable detect/audit + đối chiếu ảnh, sửa lỗi; cập nhật STATUS/PLAN/README QA, kiểm scope/backend/assets/lockfile không đổi.

Không05/06, không sửa DBoperator, khôngfakeincome/roomLIVE/metric/performance monitor, khôngcommit/push. KPI tổng trận chỉ dùng wins có sẵn hoặcunknown, không suy từ10rows lịch sử. Quà/dữ liệu theo scopeAPI, giữnull khi thiếucoin/coverage.
