# QA 03B — animation và presentation

Ngày 2026-11-30, baseline `b079123`, production local Edge headless WebGL. Bố cục 03A đã được chủ dự án nghiệm thu. 03B chờ review hình/animation; quyền thương mại asset chưa xác minh độc lập. Không chạy OBS/TikTok thật.

## Video từng hiệu ứng

- [single-build.webm](single-build.webm): gạch alpha tăng, rơi từ phía trên, khớp tháp, flash/spark khi chạm. Clip dùng singleDropMs/cameraMs350 để quan sát; mặc định project180/300 không đổi.
- [combo-build.webm](combo-build.webm): +10 thực, badge COMBO, drop tuần tự.
- [super-build.webm](super-build.webm): +100 thực, coalesce 20 bước cuối ≤2s, accent/spark mạnh hơn.
- [break.webm](break.webm): Ronaldo phá Messi −50 thực, crack trước và mảnh kính rơi/fade trong viewport Messi; camera Ronaldo đứng yên.
- [victory.webm](victory.webm): Ronaldo chạm target4 từ3, delta thực chỉ+1 dù skill100; cúp vàng/ánh sáng/confetti, không chuyển động chibi/nền.

Video quay từ canvas.captureStream30fps bằng MediaRecorder2Mbps, khoảng2,4s/clip. Các `*-frame.png` trích đúng mốc0,3s từ video, **có nén WebM**; đây là ảnh QA gameplay thật. Screenshot browser `single-falling.png`, `combo.png`, `super.png`, `break-crack.png`, `victory.png` hỗ trợ xem bản không nén video. Thời gian lưu screenshot đầy đủ có thể dài hơn burst ngắn; `break-frame.png` thể hiện mảnh kính đúng thời điểm, còn `break-shards.png` là capture browser muộn hơn.

## Ảnh và kiểm tra

- `overlay-1080x1920.png`, `overlay-390x693.png`: layout cuối, 3/3 gạch từ server MOCK. Chibi tăng541/470=15,1%, không sửa source hoặc aspect; nameplate và vùng tháp được căn lại.
- `pedestal-*.png`, `pedestal-contact.json`: tiếp xúc gạch–bệ, 0/1/3/10 và 10.003 phá về3 qua rebase. Ảnh03A đã nghiệm thu giữ nguyên tại thư mục cũ.
- `simultaneous-burst.png`, `effect-budgets.json`: hai phe cùng nhận, 10.000 gạch, scene object count không tăng. Pool40 brick thường trực +2 drop +120 particle; particle active được lấy mẫu120 frame rAF. Đây là mẫu ngắn headless có VSync/browser scheduler; không là đo CPU/GPU, benchmark OBS hoặc soak.
- `reset-mobile.png`: reset lúc đang có hiệu ứng, particle sạch, không overflow390×693. Bộ hồi quy còn kiểm đa client, duplicate, reconnect/snapshot, winner/auto-next, CRUD/admin.

Test mới kiểm 8 build/break liên tiếp có tổng delta0 vẫn nhận đủ8 presentation; badge dùng actual delta; snapshot initial/reconnect không phát lại. Kiểm single1200ms vẫn có landing sau khi badge hết, particle còn trong viewport khi998→999→1000, giảm chuyển động không particle/drop. Kỹ năng/soundKey động được kiểm qua unit; 03B chưa phát audio.

Lệnh nghiệm thu và kết quả cuối ghi tại [STATUS](../../STATUS.md). Không dùng test pass để thay cho nghiệm thu thẩm mỹ hoặc quyền asset.
