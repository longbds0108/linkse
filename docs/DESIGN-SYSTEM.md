# Likeness — Design system cho trang con

Nguồn gốc: rút từ trang chủ (`styles.css`, phong cách clay sáng). Trang con nạp `styles.css` trước rồi `app.css`. `app.css` chỉ thêm **3 màu trạng thái** và các thành phần ứng dụng dựng từ token sẵn có, không thêm phong cách mới. Trang chủ giữ nguyên, không sửa.

## 1. Token

### Màu

| Token | Giá trị | Dùng cho | Tương phản trên `#ececee` |
| --- | --- | --- | --- |
| `--background` | `#ececee` | Nền trang | — |
| `--surface` | `#eeeef0` | Bề mặt nổi | — |
| `--surface-elevated` | `#f3f3f5` | Bề mặt nổi cao | — |
| `--surface-inset` | `#e4e5e8` | Input, vùng lõm | — |
| `--text-primary` | `#111113` | Chữ chính, nút chính | 16.0 |
| `--text-secondary` | `#4a4a52` | Đoạn văn | 7.44 |
| `--text-muted` | `#63636c` | Chú thích, nhãn bảng | 5.04 |
| `--text-tone` | `#83838c` | Vế thứ hai của tiêu đề lớn | 3.18 (**chỉ chữ ≥ 24px**) |
| `--accent` | `#3b5a9a` | Liên kết, trạng thái thông tin (màu duy nhất có sắc) | 5.71 |
| `--chart` *(mới)* | `#0135ff` | Cột biểu đồ (thẻ Kiểm chứng ở trang chủ, biểu đồ thu nhập); cột rê chuột `#0029c7`, cột bằng 0 giữ màu nền | 6.02 (đồ họa, cần ≥ 3) |
| `--ok` *(mới)* | `#2c6e49` | Đang hiệu lực, Hoàn tất, thành công | 5.18 |
| `--warn` *(mới)* | `#8a5a00` | Chờ duyệt, sắp hết hạn | 5.02 |
| `--danger` *(mới)* | `#8f1d1d` | Từ chối, thu hồi, hành động nguy hiểm (trùng đỏ của `.form-status.is-error`) | 7.54 |
| `--info` | `= --accent` | Đã duyệt, Đang render | 5.71 |
| `--neutral` | `= --text-muted` | Hết hạn, Đã hủy | 5.04 |

Mọi màu chữ đều đạt WCAG AA (≥ 4.5) kể cả trên `--surface-inset`. Khối code nền `#1a1a1d` dùng chữ `#f4f4f5` (15.8).

### Chữ

- Font duy nhất: **Inter** (`--font`), số dùng `.num` (tabular-nums); mã/địa chỉ dùng `--mono`.
- Thang cỡ:

| Cấp | Giá trị |
| --- | --- |
| Hero | `--fs-hero` clamp(42–84px), weight 400, letter-spacing −0.045em |
| H2 | `--fs-h2` clamp(32–52px) |
| Tiêu đề trang | `.page-title` clamp(30–46px), weight 400 |
| Tiêu đề hộp thoại | `.dlg-title` clamp(22–28px) |
| Thân | `--fs-body` clamp(15–17px); trong ứng dụng 14–15px |
| Phụ | 12–13px (`.cell-sub`, `.hint`) |
| Micro | `--fs-micro` 10.5px, chữ hoa, letter-spacing 0.14em (nhãn cột, eyebrow) |

- Tiêu đề hai tông: vế đầu `--text-primary`, vế sau `--text-tone`, giống trang chủ.

### Khoảng cách, bo góc, bố cục

- Lưới khoảng cách: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40px; `--gutter` clamp(20–80px).
- Bo góc: `--radius-sm` 10 · `--radius-md` 18 · `--radius-lg` 26 (panel, card) · `--radius-xl` 36 (hộp thoại) · 999px (nút, input, badge, chip).
- Breakpoint (như trang chủ): 1180 · 1024 (ẩn sidebar, hiện bottom nav) · 860 · 760 (mobile).

### Đổ bóng (clay)

| Token | Dùng cho |
| --- | --- |
| `--raise-xs` | Badge, chip nhỏ |
| `--raise-sm` | Nút mềm, chip |
| `--raise-md` | Card, panel |
| `--raise-lg` | Khối nổi bật |
| `--inset-sm`, `--inset-md` | Input, thanh tiến độ, vùng lõm |
| `--clay` | Gradient bề mặt nổi |

- Chuyển động: `--ease-premium`, `--ease-soft`. Tôn trọng `prefers-reduced-motion`.

## 2. Thành phần

| Thành phần | Class | Ghi chú |
| --- | --- | --- |
| Nút chính | `.btn.btn-primary` | Nền đen; mỗi màn tối đa một nút chính |
| Nút mềm | `.btn.btn-soft` | Hành động phụ, có `.drop-orb` như trang chủ |
| Nút viền | `.btn.btn-ghost` | Hủy, quay lại |
| Nút nguy hiểm | `.btn.btn-danger`, `.btn-danger-ghost` | Chỉ cho thu hồi, xóa, từ chối |
| Cỡ và trạng thái nút | `.btn-sm` (40px), `.btn-block`, `.is-loading` (spinner), `[disabled]` | — |
| Input | `.input`, `.select`, `.textarea` | Cao 48px, bo 999px, nền lõm; nhãn ở `.fld > label`; gợi ý `.hint`; tiền tố `.affix` |
| Lựa chọn | `.switch-row`, `.check-tile`, `.radio-tile`, `.seg` | — |
| Panel | `.panel` (`--radius-lg`, bóng clay), `.panel--flat`, `.well` (lõm) | — |
| Thống kê | `.stat` (`.stat-value` dùng `.num`) | — |
| Card | `.card` | Trang chủ |
| Card creator | `.creator-card` | — |
| Bảng | `.table` trong `.table-wrap` | Nhãn cột dạng micro; cột số căn phải (`.r`). Trên mobile `.table--stack` chuyển mỗi dòng thành thẻ với nhãn trái, giá trị phải |
| Danh sách | `.list` với `.li-main`, `.li-title`, `.li-sub`, `.li-end` | — |
| Banner | `.banner--info` / `--ok` / `--warn` / `--danger` | — |
| Toast | `.toast`, `.toast--error` | — |
| Hộp thoại | `dialog.dlg` | Bản rộng: `.dlg--wide`; ngăn kéo bên phải: `.sheet` |
| Avatar | `.ava` | Chữ cái đầu trên quả cầu clay, không dùng ảnh công khai. Cỡ: `--sm`, `--lg`, `--xl`; bản tối: `--dark` |
| Icon | `L.icon(name)` | SVG nét 24×24, stroke 1.6, bo tròn, `currentColor`, `aria-hidden`. Không dùng icon đặc hay emoji |
| Khung chờ | `.sk`, `.sk--title`, `.sk--block`, `.sk--orb` | Khung xương lúc đang tải |
| Trạng thái trang | `.state` (`--ok`, `--error`) | Dùng cho rỗng, lỗi, thành công: art + tiêu đề + mô tả + một nút |

## 3. Bố cục sau đăng nhập

```
Desktop ≥ 1025px                         Mobile ≤ 1024px
┌──────────┬──────────────────────────┐   ┌──────────────────────────┐
│ Sidebar  │ Topbar: số dư · ngôn ngữ │   │ Topbar: số dư · chuông   │
│ 252px    │ · chuông thông báo       │   ├──────────────────────────┤
│ sticky   ├──────────────────────────┤   │ Nội dung                 │
│ ──────── │ .page-head (tiêu đề,     │   │                          │
│ Chính    │   mô tả, hành động)      │   │                          │
│ Tài khoản│ Nội dung (.grid-main /   │   ├──────────────────────────┤
│ Vai trò  │   .grid-side)            │   │ Bottom nav (5 mục)       │
└──────────┴──────────────────────────┘   └──────────────────────────┘
```

- Shell do `app.js` dựng theo `data-shell` trên `<body>`: `app` (creator/brand), `settings`, `public`, `flow` (onboarding, có nút thoát).
- **Sidebar creator:** Tổng quan · Hộp thư duyệt (đếm mục chờ) · Điều khoản · Thu nhập | Hồ sơ công khai · Cài đặt.
- **Sidebar nhãn hàng:** Tổng quan · Tìm creator · Agent và hạn mức · Giấy phép và quảng cáo | Cài đặt.
- **Bottom nav (mobile):** 4 mục chính của vai trò + Cài đặt, nhãn rút gọn (Hộp thư, Creator, Agent, Chiến dịch).
- **Header:**
  - `.balance-chip`: số dư khả dụng của creator, hoặc số dư ví ký quỹ của nhãn hàng.
  - Chuyển ngôn ngữ VI/EN.
  - Chuông thông báo với `.bell-dot` (số chưa đọc) và popover thông báo.
- Khi có thanh hành động cố định (`body.has-action-bar`, ví dụ duyệt trên mobile), bottom nav ẩn để nhường vùng ngón cái.

## 4. Badge trạng thái (dùng chung mọi trang)

Mọi badge render qua `L.badge(kind, status)`, `L.licBadge(l)` hoặc `L.adBadge(a)`; không trang nào tự viết badge. Màu luôn đi kèm **hình chấm**, nên không phụ thuộc vào màu (WCAG 1.4.1).

**Giấy phép**

| Trạng thái | Nhãn | Màu | Chấm |
| --- | --- | --- | --- |
| `pending` | Chờ duyệt | warn | vòng rỗng |
| `active` | Đang hiệu lực | ok | tròn đặc |
| `rejected` | Bị từ chối | danger | tròn đặc |
| `revoked` | Đã thu hồi | danger | vuông |
| `expired` | Hết hạn | neutral | vòng rỗng |

**Quảng cáo**

| Trạng thái | Nhãn | Màu | Chấm |
| --- | --- | --- | --- |
| `pending` | Chờ duyệt | warn | vòng rỗng |
| `approved` | Đã duyệt | info | tròn đặc |
| `rendering` | Đang render | info | vòng xoay |
| `done` | Hoàn tất | ok | tròn đặc |
| `rejected` | Bị từ chối | danger | tròn đặc |
| `cancelled` | Đã hủy | neutral | vòng rỗng |

Quy tắc suy ra:

- Giấy phép chờ duyệt quá hạn 72 giờ hiển thị **Hết hạn**.
- Đề xuất quảng cáo chờ duyệt quá hạn hiển thị **Đã hủy**, vì bộ badge quảng cáo không có "Hết hạn". Chi phí của nó tính là 0.
- Trạng thái agent (đang chạy / tạm dừng) không phải badge: hiển thị bằng chữ `.micro` hoặc công tắc.

## 5. Nguyên tắc áp dụng

- **Kích thước:** thiết kế cho desktop 1440 và mobile 390.
- **Trạng thái:** mỗi trang có đủ đang tải, rỗng, lỗi và thành công. Xem trước bằng `?state=loading|empty|error`.
- **Ngôn ngữ:**
  - Chữ giao diện tiếng Việt; bản tiếng Anh nằm trong `i18n-app.js` (`?lang=en`).
  - Bố cục chừa chỗ cho chữ dài hơn 30%: nút không cố định chiều rộng, nhãn được xuống dòng.
- **Từ ngữ với creator:**
  - Nói "tiền", "số dư", "duyệt", "nhãn hàng giữ sẵn tiền".
  - "Ví", "mạng Arc", "mã giao dịch" chỉ xuất hiện trong khối "Chi tiết kỹ thuật" thu gọn.
- **Hành động có hậu quả** (thu hồi, từ chối, rút tiền, xóa, xoay khóa, duyệt ngoại lệ):
  - Luôn qua `L.confirm()` và liệt kê hậu quả.
  - Hành động không hoàn tác được thì bắt gõ xác nhận (`typed`).
- **Truy cập:**
  - Có link "Bỏ qua, đi tới nội dung chính"; focus ring hiện rõ; vùng bấm ≥ 40px.
  - Icon trang trí có `aria-hidden`; thông báo dùng `aria-live`.
  - Màu chữ đạt AA.
