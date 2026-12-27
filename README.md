# AI Ma Sói v6.5 — Shader & Architectural Edition

Ứng dụng desktop Windows (`.exe`) mô phỏng ván **Ma Sói tâm lý sinh tử trong Khu Cách Ly Đa Phòng cho 10–13 AI** với đồ họa **2.5D Pixel Art kết hợp WebGL Shader ánh sáng thời gian thực** và mô phỏng **hội thoại song song** dưới sự điều phối của bạn trong vai **Quản trò**.

## Bản phát hành v6.5 — Đồ họa Shader, Main Menu & Kiến trúc Bản đồ mới

Tải **AI-Ma-Soi-v6.5.0-Portable.exe** trong Assets để chơi trên Windows x64. Bản cập nhật này tập trung hoàn toàn vào nâng cấp đồ họa và kiến trúc bản đồ:

- **🎬 Main Menu (Màn hình mở đầu) với WebGL Volumetric Shader:** nền động thời gian thực (ánh trăng, giếng trời, tia sáng god-rays, sương mù FBM, hạt bụi sáng phản hồi theo chuột) cùng các nút **Bắt đầu chơi (Play)**, **Tiếp tục (Resume)** khi có ván tự lưu/đang chạy, **Tải ván (.json)**, **Bảng vàng**, **Cài đặt AI**, **Khán giả (OBS)** và chuyển nhanh chế độ Shader.
- **🛏️ Xây lại Bản đồ (`580 × 400`) & 13 Phòng Ngủ Riêng (`P.01` – `P.13`):** mỗi người chơi từ ghế `#1` đến `#13` có buồng ngủ riêng biệt có tường ngăn, ngưỡng cửa gỗ, sàn gỗ, thảm, giường đơn, tủ đầu giường, đèn ngủ và cửa sổ riêng; ban đêm nhân vật đi qua hành lang vào đúng phòng ngủ riêng của mình.
- **🪟 Cửa sổ trời (5 Skylights) & Cửa sổ tường (10 Exterior Windows + 13 Cabin Windows):** khung sắt giếng trời phía trên nhân vật, chiếu luồng nắng/ánh trăng nghiêng theo khung giờ kèm bóng khung sắt và hạt bụi lơ lửng.
- **🌗 Đổ bóng 2.5D đa lớp & WebGL Post-Process Lighting Shader:** bóng đổ công trình/nhân vật xoay hướng theo Sáng → Trưa → Chiều → Tối → Đêm; GPU shader tái tạo normal 2.5D trên từng viên gạch/đồ vật, cộng hưởng tới 16 nguồn sáng động, bloom dịu và tự động hạ về 2D nhẹ khi bật **Đồ họa nhẹ**.

## Bản phát hành v6.0

Tải **AI-Ma-Soi-v6.0.1-Portable.exe** trong Assets để chơi trên Windows x64. Không cần cài đặt. Tệp Source code dành cho lập trình viên.

- Thanh quản trò một hàng. Mở **Tin mới** để xem lại sự kiện và chuyển đến phòng liên quan.
- Lời thoại và trạng thái suy nghĩ không làm co bản đồ. Chọn chân dung, phụ đề hoặc bong bóng trong **Tùy chọn**.
- Nhấn **C** để bật/tắt bộ camera, chuột phải để gọi tại con trỏ. Kéo dấu ⠿ hoặc tiêu đề thoại để di chuyển. Khôi phục bằng **Tùy chọn → Đặt lại vị trí**.
- **F** theo dõi người nói, **R** toàn cảnh, **H** ẩn/hiện giao diện.
- Trong **Tùy chọn**, mở cửa sổ khán giả rồi chọn **AI Ma Sói · Khán giả** làm nguồn Window Capture trong OBS. Cửa sổ này có camera riêng và chỉ nhận dữ liệu công khai.
- Thêm ánh sáng theo buổi, chuyển động khuôn mặt và tùy chọn **Đồ họa nhẹ** cho máy chạy OBS.

## Bản phát hành v5.2

- Thanh Quản trò cố định, camera có vùng riêng, tin quan trọng và ghim phòng.
- Lời thoại dài tự chuyển trang, Auto-Chat chờ đọc xong.
- Âm thanh nền và chuyển pha có thể bật/tắt.
- Bầy Sói bàn bạc riêng và biểu quyết. Phù thủy dùng tối đa một bình mỗi đêm, có tùy chọn cấm tự cứu.
- Thợ săn bị đầu độc mất quyền bắn. Hòa phiếu có một vòng bỏ phiếu phụ.
- Đồng bộ phòng ngủ, hiện trường và trí nhớ hội thoại khi bỏ phiếu.
- Giảm tải vẽ bản đồ, thử lại API theo backoff và Retry-After.
- Khóa API dùng Electron safeStorage. Máy thiếu kho bảo mật chỉ giữ khóa mới trong phiên.
- Đã kiểm thử trên Linux. Bản Windows cần chơi thử thực tế.

## Điểm mới ở v5.1 — Pixel World

- **🔑 Ngày 1 tại Phòng Sảnh & Chìa khóa Phòng ngủ riêng:** Tất cả người chơi bắt đầu ở Phòng Sảnh; sau khi Quản trò công bố luật, mỗi người nhận chìa khóa phòng ngủ đánh số riêng (bảo mật tuyệt đối trong bộ nhớ riêng và lưu/tải ván).
- **🌙 Di chuyển ban đêm & Chuyển cảnh Hoàng hôn → Đêm → Bình minh:** Nhân vật tự rời Phòng Sảnh về các phòng ngủ có giường và trạng thái ngủ/thức; chuyển cảnh ngắn gọn, bấm hoặc nhấn `Esc` để bỏ qua.
- **💬 Khung thoại gọn & Tiếng Việt tự nhiên:** Hộp thoại ngang đáy bản đồ (chân dung pixel bên trái, tên phía trên, 2–3 dòng, bấm để sang trang/đóng), bỏ từ khó hiểu "Alibi", gom các nút phụ vào menu `🎨 Tùy chọn`.

## Điểm mới ở v5.0 — Pixel World

- **🗺️ Bản đồ là sân chơi chính:** giao diện toàn màn hình ưu tiên bản đồ pixel 2.5D; thanh HUD gọn, danh sách người chơi, hội thoại và điều khiển Quản trò mở trong các ngăn trượt.
- **🎥 Camera tự do:** kéo để di chuyển, cuộn để zoom, nhấp đúp vào phòng/người chơi để theo dõi; có thể bật theo dõi người đang nói.
- **💬 Thoại đời thường ngắn gọn:** các lượt thường hướng tới 6–18 từ; phần suy luận, buộc tội, tự bào chữa và sự kiện lớn vẫn được phép dài hơn.

## Nền tảng game được giữ nguyên

Các luật chơi, vai trò, persona, song song phòng và hệ thống bằng chứng của v4.1 vẫn được giữ.

## Các tính năng nền tảng (v1.0–v4.0)

- **🕒 Chu kỳ Khung giờ trong Ngày (`🌅 Sáng → ☀️ Trưa → 🌤️ Chiều → 🌇 Tối — Họp Sảnh → 🌙 Ban Đêm`)** với cô lập thông tin tuyệt đối giữa các phòng.
- **🎭 7 Vai trò & Quy mô 10–13 Người chơi:** Dân thường, Ma Sói, Bảo vệ, Phù thủy, **`🔮 Tiên tri`**, **`🔫 Thợ săn`** và **`🃏 Jester`**.
- **🔎 Pháp y Hiện trường Án mạng (Crime Scene Forensics):** Manh mối thật và manh mối giả do Ma Sói cài cắm ngay tại phòng xảy ra án mạng.
- **🧠 Đột phá Tâm lý (`BREAKDOWN` / `AWAKENED`), 💭 Gieo Ý nghĩ Tiềm thức (Subconscious Inception) & 🔦 Sân khấu Ánh đèn Đối chất (Spotlight Stage).**
- **⚡ Tự chủ Lượt nói, 🤫 Thì thầm Bí mật, 📑 Sổ Đối chiếu Lời khai, 📌 Bảng Chứng cứ (Case Timeline), 🏆 Bảng Vàng Đa mùa (Hall of Fame), ♻️ Auto-save Crash Recovery, 📹 Chế độ CCTV & 3 Giao diện (Noir / Crimson / Slate).**

## Cách chạy & Đóng gói

- Chạy bản đóng gói: `dist\AI-Ma-Soi-v6.5.0-Portable.exe`
- Chạy từ mã nguồn: `npm start`
- Chạy test tự động: `npm test`
- Đóng gói lại `.exe`: `npm run build:exe`
