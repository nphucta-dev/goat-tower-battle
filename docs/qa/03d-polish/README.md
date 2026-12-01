# QA03D — Visual Polish Pass

2026-12-02, baseline `2b3c5c3`; Windows x64, Node24.12.0/npm11.6.2, Phaser3.90.0, Edge headless production WebGL. Chỉ renderer/FX, không sửa backend/database/TikFinity/audio architecture, không thêm dependency hoặc commit/push.

## Reference đã đọc thực tế

- File tower-angle-reference.png có nội dungSVG. Đã đọc source và render qua Edge vào [angle-decoded.png](reference/angle-decoded.png). Mặt thoi rộng142/sâu60, hai mặt đứng, slope30/71≈0,423. FFmpeg build này không decodeSVG, dùng browser thay thế; không sửa file gốc.
- FFprobe xác nhận video HEVC1284×2778/60fps, AAC, dài19,956667s. [contact-sheet.png](reference/contact-sheet.png): nhịp3s, các frame0/3/6/9/12/15/18s, ô cuối trống. [build-lightning-sequence.png](reference/build-lightning-sequence.png): đoạn1,5s đầu/10fps, crop vùng tháp. Đã mở sheet để phân tích, không suy từ tên file.
- Video cho thấy slab treo cách đỉnh rồi hạ, mặt trên thoi, lớp có mặt đứng riêng; lightning đổi nhánh, beam chạy dọc thân, pulse/ring khi tiếp xúc. Có đoạn tháp vươn cao và reset thấp. Pixel không đủ xác định tham số camera3D/zoom chính xác: GOAT giữ hai camera riêng zoom1/follow score, không copy tháp che nhân vật/HUD của video.
- Chỉ học geometry/motion, không copy người/UI/màu/bố cục. Reference do owner cung cấp, quyền phân phối/thương mại chưa xác minh. Frame chỉ ở QA local, không vào runtime. Nhận diện GOAT dựa approved-ui và asset hiện có.

Lệnh chính (PowerShell):

```powershell
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of json references/tower-effects-reference.mp4
ffmpeg -i references/tower-effects-reference.mp4 -vf "fps=1/3,scale=270:-1,tile=4x2" -frames:v 1 docs/qa/03d-polish/reference/contact-sheet.png
ffmpeg -ss 0 -i references/tower-effects-reference.mp4 -t 1.5 -vf "fps=10,crop=1100:1300:100:1200,scale=330:390,tile=5x3" -frames:v 1 docs/qa/03d-polish/reference/build-lightning-sequence.png
```

## Kết quả kiểm thử

| Lệnh | Kết quả |
| --- | --- |
| Playwright polish.spec trước implementation | Fail đúng ở thiếu projection mới (RED) |
| `npm.cmd run lint` | Exit0 |
| `npm.cmd run typecheck` | Exit0, gồm tests/config strict |
| `npm.cmd test` | Exit0,44/44 unit/smoke/integration |
| E2E focused polish/animation/visual-assets | Build +4/4 đạt |
| `$env:QA_PORT='3019'; npm.cmd run test:e2e` | Exit0, build +10/10 Edge E2E, khoảng1,8phút |
| `npm.cmd run build` sau thêm manifest03D | Exit0 |
| `git diff --check` | Exit0; nhắc LF/CRLF Windows |

[e2e-results.txt](e2e-results.txt) có log thật. SQLite memory, MOCK/TikFinity fixtureWSS loopback cổng ngẫu nhiên, không chạm DB operator/LIVE. Lỗi đã sửa: constructor parameter-properties không hợp erasableSyntaxOnly; drop default200px để hình nằm tốt hơn trong viewport; phase điện không reset khi quà liên tục; media listener tháo cả shutdown/destroy. Review source read-only không thấy P1/P2 chắc chắn, kiểm cả mặt phẳng bệ chứ không chỉ anchor.

Coverage: single/combo/super/break_small/break_large/victory; hai camera/pixel phe còn lại độc lập, header tĩnh; reset/reconnect/auto-next/duplicate/net-zero effects/hai phe/burst10.000. CRUD/config/source/provider offline/persistence/rollback và audio03C hồi quy. Vùng lane đổi pixel sau90ms, phase vẫn tiến khi8quà/25ms; đã xem [super-motion-sheet.png](super-motion-sheet.png) trích từ video runtime để xác nhận chuyển động thực.

Pool40brick+2drop+120particle;193objects không tăng trong burst. Bỏ2Graphics viền brick mỗi frame; energy dùng lại2glow +2crack Graphics và1trophy light. Hard cap mỗi lane3bolt chính/6nhánh/1beam, toàn game6/12/2. Glass luôn2texture key sau đổi step20/80/45; pixel góc alpha0, mặt alpha>0 và<255. Contact0/1/3/10/rebase có gap landmark0px trong mẫu ([pedestal-contact.json](pedestal-contact.json)), ngưỡng0,5px; review/ảnh kiểm cả mặt phẳng. MaxParticles0 giữ energy/gameplay; reduced motion tắt drop/particle/điện/impact, snap camera, đổi media giữa batch dọn ngay.

## Ảnh/video thực tế

- [overlay-1080x1920.png](overlay-1080x1920.png), [overlay-390x693.png](overlay-390x693.png), [energy-1080x1920.png](energy-1080x1920.png): đã mở kiểm thực tế. AUDIO BLOCKED vẫn có khi chưa cấp quyền; bài03C kiểm nút ẩn sau enabled.
- [single-falling.png](single-falling.png), [super.png](super.png), [break-shards.png](break-shards.png), [reduced-motion-390x693.png](reduced-motion-390x693.png); contact-step-20/45/80.png và hud-*.png bổ sung biên/HUD1,000,000.
- [single-build.webm](single-build.webm), [combo-build.webm](combo-build.webm), [super-build.webm](super-build.webm), [break-small.webm](break-small.webm), [break.webm](break.webm) (large), [victory.webm](victory.webm). Mỗi clip có framePNG trích thật, canvas capture không audio.
- [gameplay-with-audio.webm](gameplay-with-audio.webm): FFprobe xác nhận VP8+Opus,≈3,96s; canvas+WebAudio destination, không microphone. Chưa thử loudness/loa/OBS thật. QA04 trở về trước giữ nguyên.

## Số đo và giới hạn

[burst-summary.json](burst-summary.json):119rAF intervals trong burst, mean≈16,66ms/p95≈17,00ms/max≈17,20ms; peak72particles,193objects,40brick+2drop. [frame-sample.json](frame-sample.json):89interval idle390×693 sau burst, mean≈16,66ms/p95≈17,20ms. Headless/VSync có thể cap60Hz: không phải CPU/GPU split, không chứng minh FPS OBS/mobile hoặc soak dài, không tuyên bố nhanh hơn baseline. Texture bake chỉ tại create/step change; không tạo GameObject theo frame/quà.

Warning còn SQLite experimental, Phaser chunk≈1,221MB minified/328KB gzip và NO_COLOR/FORCE_COLOR của runner. Owner cần nghiệm thu visual/audio trên thiết bị; quyền thương mại reference/asset cũ chưa xác minh. TikFinity1.7.0 vẫn chưa có payload thật được xác nhận, provider regression chỉ offline. Không triển khai milestone khác, không commit/push.
