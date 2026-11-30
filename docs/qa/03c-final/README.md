# QA03C — English HUD và audio

Baseline9392aaa, Edge production, SQLite memory, MOCK/TEST MODE. Không test TikTok/OBS thật.

- `hud-{0,1,999,10000,100000,1000000}-{1080,390}.png`: screenshot thật ở1080×1920 và390×693; font đo bề rộng thực. `hud-ronaldo-1000000-390.png` kiểm phía phải; `attack-large-count.png` kiểm badge không tràn.
- `gameplay-with-audio.webm`: MediaRecorder ghi canvas cùng track từ WebAudio output bus; không microphone. Các clip inherited single/combo/super/break/victory khác chỉ ghi hình như03B.
- Ảnh overlay và các ảnh bệ/burst được bộ hồi quy ghi lại; QA03A/03B giữ nguyên.

Kiểm tự động: en/vi document language, English ARIA/số en-US, từng soundKey, muted/volume0, lock giữa2tab, reconnect không replay, lưu audio qua SQLite reopen, cap4voice/cooldown80ms. Source waveform peak tối đa khoảng0,213; chưa đo LUFS/truepeak hoặc nghe qua loa thật. WebM có track âm thanh tổng hợp, không coi là nghiệm thu thính giác.

Để xem/nghe: chạy npm.cmd run dev, mở overlay trên127.0.0.1, bấm ENABLE AUDIO; dùng dashboard giả lập và chỉnh âm lượng. Preview admin giữ quyền phát đến khi bấm Dừng nghe thử hoặc rời trang. Web Locks chỉ chia sẻ trong cùng origin/profile; OBS và browser profile khác cần operator chủ động chọn một nơi phát.

Kết quả cuối và hạn chế xem docs/STATUS.md. Chủ dự án vẫn cần nghiệm thu mỹ thuật, nhịp/âm sắc và loudness trong môi trường phát thật.
