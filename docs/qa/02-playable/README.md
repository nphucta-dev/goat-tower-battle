# QA 02 Playable — 2026-11-30

35 unit/smoke/integration đạt; Edge production **4/4**, dev/HMR **4/4**. Lệnh và phạm vi đầy đủ trong docs/STATUS.md. DB browser dùng memory, không đụng DB operator; mọi event demo ghi source mock.

- `dashboard-desktop.png`, `dashboard-mobile.png`: dashboard sau CRUD/import/restore/mock, desktop1440×1000 và mobile390×693 (full page).
- `burst-1080x1920.png`: hai tháp sau batch, score thật11160/110; 40 brick pooled, HUD/background tĩnh.
- `overlay-1080x1920.png`, `overlay-390x693.png`: overlay sau winner/auto-next, scale không overflow.
- `production-*` và `dev-*`: smoke admin/game/overlay theo hai chế độ, gồm 1080×1920 và390×693.
- `gameplay-demo.webm`: khoảng4.5giây quay canvas trong Edge bằng MediaRecorder; build1, đồng thời Messi1000/Ronaldo100 và break50. Placeholder có nhãn, không phải art mốc03 hoặc TikTok thật.
- `frame-sample.json`: mẫu89 rAF intervals headless idle sau burst, mean/p95 và scene object count; không thay thế performance/OBS soak trên máy thật.

E2E kiểm tra camera độc lập cả2 hướng, build/break, batch100/1000/10000, visibility giữa tween, reconnect không replay, reset khi tween đang chạy, winner/auto-next, multi-client score và dashboard controls/CRUD/import-export/mock. Review midpoint combo phát hiện tower tạm mất; regression browser đã fail trước sửa và pass sau đồng bộ camera/presentation. Đã mở ảnh dashboard mobile/burst để kiểm tra trực quan.

Không có kiểm thử connector TikFinity/OBS/LIVE thật, không có official art acceptance. Tài nguyên placeholder là geometry/text mới trong source, không lấy từ approved-ui hoặc repo khác. Không xóa bộ QA00/01.
