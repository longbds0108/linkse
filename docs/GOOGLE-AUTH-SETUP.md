# Cấu hình đăng nhập Google cho Likeness

Đăng nhập Google dùng Google Identity Services ở trình duyệt. Server nhận ID token, xác minh token với Google rồi tạo session HttpOnly cho Likeness.

## Tạo OAuth Client ID

1. Mở [Google Cloud Console](https://console.cloud.google.com/) và tạo/chọn project cho Likeness.
2. Mở **Google Auth Platform** và cấu hình thông tin ứng dụng, email hỗ trợ, audience và email liên hệ.
3. Tạo OAuth client loại **Web application**.
4. Thêm **Authorized JavaScript origin** `http://localhost:8000`.
5. Khi deploy, thêm origin HTTPS thật của Likeness. Không cần redirect URI riêng cho luồng popup hiện tại.
6. Nếu ứng dụng ở chế độ thử nghiệm, thêm tài khoản Google cần thử vào danh sách **Test users**. Chuyển ứng dụng sang Published khi mở cho người dùng khác.

## Chạy local

1. Sao chép `.env.example` thành `.env`.
2. Gán OAuth Client ID vào `GOOGLE_CLIENT_ID`.
3. Tạo secret cho session, ví dụ `openssl rand -hex 32`, rồi gán vào `SESSION_SECRET`.
4. Chạy `npm start` và mở `http://localhost:8000`.

Google Client ID là giá trị công khai dùng ở trình duyệt. Không đặt Google client secret hay Circle API key vào frontend. Endpoint `/api/auth/google` xác minh Google ID token phía server; `/api/auth/me` đọc session hiện tại.

## Hiện trạng

- Google OAuth được gắn với session của Likeness.
- Client ID chưa được điền; lấy giá trị từ Google Cloud Console rồi thêm vào `.env` trên máy chạy server.
- Passkey Circle sẽ được tích hợp ở bước tiếp theo; nút đang bị vô hiệu hóa.
- Session store hiện dùng bộ nhớ của Express, phù hợp chạy local. Khi triển khai production cần session store bền vững và cấu hình HTTPS.
