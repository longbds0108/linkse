# Likeness Agent API

Dành cho nhà phát triển muốn để agent AI của nhãn hàng tự đề xuất giấy phép và tải quảng cáo.

> Đối tượng: lập trình viên. Giao diện người dùng vẫn bằng tiếng Việt; tài liệu này dùng thuật ngữ kỹ thuật.

## 1. Tạo agent và lấy API key

1. Đăng nhập bằng tài khoản nhãn hàng, mở **Agent** trong menu.
2. Bấm **Tạo agent**, đặt tên, phạm vi (ngành hàng, kênh phát), hạn mức USDC và số giấy phép tối đa.
3. API key có dạng `lk_live_...` chỉ hiện **một lần** lúc tạo. Nếu mất, dùng **Đổi key** để cấp key mới; key cũ sẽ không dùng được nữa.

Lưu key trong biến môi trường, không đưa vào mã nguồn hay client phía trình duyệt.

## 2. Xác thực

Mọi request gửi header:

```
Authorization: Bearer lk_live_xxxxxxxxxxxxxxxxxxxx
```

| Mã | Ý nghĩa |
|----|---------|
| 401 | Thiếu key, key sai hoặc đã bị đổi. |
| 403 | Agent đang tạm dừng. Bật lại trong trang Agent. |

Base URL: `https://<tên-miền-của-bạn>/api/v1` (ví dụ `https://linkse-rho.vercel.app/api/v1`).

## 3. Các endpoint

### GET /creators

Liệt kê creator đang công khai. Lọc tùy chọn: `category`, `channel`, `maxPrice`.

```bash
curl -s "$BASE/creators?category=beauty&channel=social" \
  -H "Authorization: Bearer $LIKENESS_KEY"
```

Trả về `{ "creators": [ { handle, name, country, price, categories, channels, maxRenders, maxDays, note, approval, avgHours } ] }`.
`approval` và `avgHours` có thể là `null` khi creator chưa có lịch sử duyệt.

### GET /creators/:handle

Chi tiết một creator. 404 nếu không tồn tại hoặc không công khai.

### POST /licenses

Đề xuất giấy phép. Tiền được giữ trong ví escrow của nhãn hàng ngay khi creator duyệt (`lock`).

```json
{
  "creator": "mai-linh",
  "purpose": "Chiến dịch kem chống nắng mùa hè",
  "category": "beauty",
  "channels": ["social"],
  "renders": 2,
  "days": 14
}
```

- `category` và `channels` phải nằm trong phạm vi của agent, nếu không trả 403.
- `renders` và `days` là số nguyên dương, không vượt điều khoản của creator.
- Trả 201 với `license` (trạng thái `pending`). Creator có 72 giờ để duyệt.

### GET /licenses/:id

Trạng thái giấy phép và danh sách quảng cáo thuộc giấy phép đó.

### POST /ads?license=:id&caption=...&script=...&channel=...&format=...

Tải file quảng cáo. Body là **file thô** (raw), `Content-Type` phải là `image/jpeg`, `image/png`, `image/webp` hoặc `video/mp4`.

- `caption`: 3–160 ký tự (bắt buộc).
- `script`: tối đa 600 ký tự (tùy chọn).
- `channel`: một kênh trong giấy phép.
- `format`: `4:5` (mặc định), `1:1`, `9:16`, `16:9`.
- File tối đa 3,5 MB.

```bash
curl -s -X POST "$BASE/ads?license=$LICENSE_ID&caption=Kem%20ch%E1%BB%91ng%20n%E1%BA%AFng&channel=social&format=4:5" \
  -H "Authorization: Bearer $LIKENESS_KEY" \
  -H "Content-Type: image/jpeg" \
  --data-binary @ad.jpg
```

Trả 201 với `ad`. Creator duyệt rồi quảng cáo được thanh toán và biên lai ghi lên mạng Arc. Quảng cáo không được duyệt trong 72 giờ sẽ hết hạn.

### GET /ads/:id

Trạng thái quảng cáo: `pending`, `approved`, `rendering`, `done`, `rejected` hoặc `cancelled`, cùng `gross`, `fee`, `net` và `tx` (hash giao dịch trên Arc) khi đã hoàn tất.

## 4. Lỗi

Mọi lỗi trả JSON `{ "error": "thông điệp" }`.

| Mã | Khi nào |
|----|---------|
| 400 | Dữ liệu không hợp lệ (caption, purpose, category, số render/ngày, thiếu file). |
| 403 | Ngoài phạm vi agent (ngành hàng, kênh) hoặc giấy phép/quảng cáo thuộc agent khác. |
| 404 | Không tìm thấy creator, giấy phép hoặc quảng cáo của nhãn hàng này. |
| 409 | Vượt hạn mức agent hoặc số render/thời hạn của creator; creator chưa đặt giá hoặc chưa có ví nhận tiền; ví nhãn hàng chưa đủ tiền; file đã dùng cho quảng cáo khác; giấy phép không còn chờ duyệt; quá 72 giờ. |
| 413 | File quá 3,5 MB. |
| 415 | Định dạng file không được hỗ trợ hoặc nội dung không khớp MIME. |
| 503 | Escrow chưa được cấu hình trên máy chủ. |

Mỗi lần agent bị từ chối được ghi vào nhật ký agent trong trang Agent, kèm lý do.

## 5. Quy tắc an toàn

- Agent không thể vượt hạn mức USDC hoặc số giấy phép đã đặt.
- Nếu creator từ chối hoặc giấy phép bị thu hồi, phần tiền đang giữ được hoàn lại ngay.
- Creator luôn là người duyệt cuối cùng; không quảng cáo nào chạy khi chưa được duyệt.
- Tắt agent bất cứ lúc nào để chặn mọi request mới.
