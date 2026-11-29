# GOAT Tower Battle — hướng dẫn agent
- Đọc docs/STATUS.md, milestone hiện tại và tài liệu liên quan; docs/PRODUCT.md và docs/GAMEPLAY.md là nguồn luật, docs/ART.md là nguồn giao diện. Ảnh approved-ui là tham chiếu, không phải ảnh nền runtime.
- Phát triển mới, local-first, Windows, TypeScript strict, Node 24, npm, React/Vite, Phaser 3, Express, ws, node:sqlite. Kiểm tra phiên bản thực tế, khóa dependency bằng package-lock. GSAP chỉ khi cần. Không thêm framework ngoài phạm vi.
- Backend là nguồn trạng thái duy nhất; frontend chỉ trình diễn. Mock và TikFinity tách biệt, không có hai nguồn live hoạt động đồng thời. Không hardcode gift ID, không tin payload bên ngoài.
- Hai camera/viewport độc lập; nền, chibi, HUD tĩnh; không rung camera, không animate background, không bảng quà ở đáy overlay. Không dùng ảnh mockup nguyên khối làm game. Không tạo người xem hoặc quà live giả; mock phải ghi rõ.
- Không copy code/asset từ tu-tien-online (không xác minh giấy phép cấp dự án). Chỉ học kiến trúc. Ghi nguồn và quyền của mọi asset/skill; không tải hoặc chạy script lạ nếu chưa kiểm tra.
- Mỗi milestone chạy lint/typecheck/test liên quan và kiểm tra browser khi có UI; chỉ báo pass nếu đã chạy. Lưu ảnh QA. Không tuyên bố test TikTok/OBS thật nếu chưa có phiên live. Không tự ý sửa luật/thiết kế hoặc làm milestone khác.
- Không commit .env, DB, token, log chứa thông tin cá nhân. Localhost only, kiểm tra Origin/Host, validate input, giới hạn payload và queue. Không yêu cầu mật khẩu/cookie TikTok. Không gửi dữ liệu ra ngoài nếu chưa được phép.
- Cập nhật docs/STATUS.md khi kết thúc hoặc gặp blocker: việc đã làm, file thay đổi, lệnh test và kết quả thật, lỗi còn lại, bước tiếp theo. Trả lời tiếng Việt, code identifier tiếng Anh. Không xóa hoặc reset Git/DB để sửa lỗi.
