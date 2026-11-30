# 03A — QA kỹ thuật của phần asset/layout chưa hoàn thành

Ngày2026-11-30, baseline ed08284. Có4asset riêng: stadium, glass, pedestal, hud. **Thiếu hai nhân vật Messi/Ronaldo**, image_gen trả moderation_blocked/public-figure. Không phải bản giao diện đạt approved-ui hoặc visual gate; nhãn thiếu PNG hiện rõ trong overlay. Đầu vào owner cần trong STATUS/PROMPTS.md.

- `overlay-1080x1920.png`: overlay thật với initialBricks3 mỗi phe.
- `overlay-390x693.png`: overlay sau mock Messi+10, score13/3; không overflow.
- `contact-sheet.png`:4ảnh độc lập trên checkerboard QA, không phải runtime background.
- `alpha-report.json`, `background-report.json`: alpha thật cho3sprite và nền1080×1920.
- `production-*`, dashboard, burst, gameplay-demo/frame-sample: regression snapshot từ renderer hiện tại; `regression-*` là bản capture ở lần kiểm tra đầu. Các số đều từ server mock, không live.

Lint/typecheck/unit-integration35/35/build/E2E5/5 đã chạy đạt. Test mới kiểm loader4PNG riêng và pixel header tĩnh trước/sau build; camera independence/zoom, sync/reconnect/reset và pool40 vẫn qua regression. Đã mở ảnh và contact sheet. QA00/01/02 giữ nguyên; không claim visual final từ test kỹ thuật.

Không có asset nhân vật gần giống/emoji/hình khối thay người chính thức; không tự cắt người từ toàn mockup hoặc lách moderation. Quyền dùng reference/AI/public figure chưa xác minh; owner duyệt source và quyền trước khi nghiệm thu/publish. Không triển khai03B hoặcTikFinity.
