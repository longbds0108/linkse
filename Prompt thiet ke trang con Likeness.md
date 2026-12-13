# Prompt thiết kế các trang con của Likeness

Cách dùng: dán **Prompt A** trước, kèm ảnh chụp hoặc code trang chủ của bạn. Sau đó dán từng prompt trang (B1, B2, ...) để thiết kế lần lượt. Dùng được với Claude, v0, Lovable, Cursor, hoặc làm brief cho designer làm trong Figma. Nếu dùng để code luôn, thêm câu: "Code bằng Next.js App Router + TypeScript + Tailwind, dùng dữ liệu giả, chưa nối API."

Sơ đồ trang:

| Nhóm | Trang | Đường dẫn |
| --- | --- | --- |
| Chung | Đăng nhập / chọn vai trò | `/login` |
| Chung | Trang Verify công khai | `/verify` |
| Chung | Hồ sơ công khai của creator | `/c/[handle]` |
| Creator | Onboarding (4 bước) | `/creator/onboarding` |
| Creator | Tổng quan | `/creator` |
| Creator | Điều khoản cấp phép | `/creator/terms` |
| Creator | Hộp thư duyệt | `/creator/inbox` |
| Creator | Chi tiết giấy phép | `/creator/licenses/[id]` |
| Creator | Thu nhập | `/creator/earnings` |
| Nhãn hàng | Tổng quan + ví | `/brand` |
| Nhãn hàng | Tìm creator | `/brand/creators` |
| Nhãn hàng | Agent và hạn mức | `/brand/agents` |
| Nhãn hàng | Giấy phép và quảng cáo | `/brand/campaigns` |
| Chung | Cài đặt tài khoản | `/settings` |
| Chung | Trạng thái rỗng, lỗi, 404 | — |

---

## Prompt A — Bối cảnh và design system (dán đầu tiên)

```
Bạn là product designer cấp senior. Tôi đang làm "Likeness": nền tảng cấp phép gương mặt cho quảng cáo do AI tạo, chạy trên blockchain Arc, thanh toán bằng USDC.

Cách hoạt động:
- Creator (người cho thuê gương mặt) tự đặt điều khoản: giá mỗi lần render, ngành hàng được phép, kênh phát, số render tối đa, thời hạn tối đa.
- Agent AI của nhãn hàng đề xuất giấy phép và từng quảng cáo. Creator phải duyệt từng giấy phép VÀ từng quảng cáo trước khi bất kỳ thứ gì được render hay trả tiền.
- Tiền nằm trong escrow; creator nhận USDC sau mỗi lần render; creator thu hồi giấy phép bất kỳ lúc nào.
- Mỗi quảng cáo có biên lai on-chain; ai cũng kiểm chứng được bằng trang Verify.
- Danh mục luôn bị cấm: chính trị, người lớn, trẻ vị thành niên, mạo danh, lừa đảo.

Hai nhóm người dùng:
- Creator: phần lớn KHÔNG biết crypto. Giao diện phải nói "tiền", "số dư", "duyệt", không nói "gas", "ký giao dịch", "on-chain" trừ khi ở phần chi tiết cho người muốn xem.
- Nhãn hàng / đội marketing: quan tâm chi phí, tiến độ, quyền sử dụng hợp pháp.

Tôi đã có trang chủ (đính kèm). Hãy:
1. Rút ra design system từ trang chủ: màu (kể cả màu trạng thái), font, thang cỡ chữ, khoảng cách, bo góc, đổ bóng, nút, input, card, badge, bảng, icon. Trình bày ngắn gọn dưới dạng token.
2. Đề xuất bố cục chung cho khu vực sau đăng nhập: thanh điều hướng (sidebar desktop, bottom nav mobile), header có số dư và thông báo, vùng nội dung.
3. Thống nhất bộ badge trạng thái dùng cho mọi trang:
   Giấy phép: Chờ duyệt · Đang hiệu lực · Bị từ chối · Đã thu hồi · Hết hạn
   Quảng cáo: Chờ duyệt · Đã duyệt · Đang render · Hoàn tất · Bị từ chối · Đã hủy

Nguyên tắc cho mọi trang tiếp theo:
- Dùng đúng design system ở trên, không thêm phong cách mới.
- Mỗi trang thiết kế cho desktop (1440) và mobile (390).
- Mỗi trang có đủ trạng thái: đang tải, rỗng, lỗi, thành công.
- Dùng dữ liệu mẫu thực tế (tên, số tiền USDC, ngày), không dùng lorem ipsum.
- Hành động có hậu quả (thu hồi, từ chối, rút tiền) luôn có hộp thoại xác nhận nói rõ điều gì sẽ xảy ra.
- Đạt chuẩn tiếp cận WCAG AA: tương phản, focus, nhãn cho input.
- Giao diện tiếng Việt, chừa chỗ cho chuỗi tiếng Anh dài hơn khoảng 30%.

Trước khi thiết kế, xác nhận lại design system bạn rút ra và hỏi tôi nếu trang chủ thiếu thành phần nào.
```

---

## B1 — Đăng nhập và chọn vai trò `/login`

```
Thiết kế trang đăng nhập.
- Lựa chọn chính: "Tiếp tục với email" và "Tiếp tục với Google". Lựa chọn phụ, nhỏ hơn: "Kết nối ví" (MetaMask, Rabby).
- Lần đầu đăng nhập: màn chọn vai trò với 2 thẻ lớn — "Tôi là creator — cho thuê gương mặt và nhận tiền" và "Tôi là nhãn hàng — tạo quảng cáo với gương mặt được cấp phép".
- Một dòng nhỏ giải thích: tài khoản đi kèm ví được tạo tự động, không cần biết crypto.
- Trạng thái: đang gửi mã email, nhập mã OTP, mã sai, đăng nhập thành công.
```

## B2 — Onboarding creator `/creator/onboarding`

```
Thiết kế luồng onboarding 4 bước với thanh tiến trình:
1. Thông tin: tên hiển thị, handle (likeness/c/[handle]), quốc gia, mô tả ngắn, ảnh đại diện.
2. Xác minh danh tính: giải thích ngắn vì sao cần (chống mạo danh), nút bắt đầu xác minh (mở dịch vụ KYC bên ngoài), các trạng thái Đang xác minh / Thành công / Cần làm lại. Ghi rõ: phải từ 18 tuổi.
3. Ảnh tham chiếu: kéo-thả 1–3 ảnh; bắt buộc ít nhất 1 ảnh hợp lệ để tiếp tục. Có lưới xem trước, hướng dẫn chụp (đủ sáng, nhiều góc, không đeo kính râm, không có người khác), chỉ báo chất lượng từng ảnh, đếm số ảnh hợp lệ. Ghi chú quyền riêng tư: ảnh được mã hóa, không công khai, không đưa lên blockchain.
4. Đặt điều khoản lần đầu: dùng lại form của trang Điều khoản (B4) dạng rút gọn, có giá trị gợi ý.
Kết thúc: màn hình chúc mừng, hồ sơ đã sẵn sàng nhận đề xuất, nút tới Tổng quan.
Cho phép lưu nháp và quay lại bước trước.
```

## B3 — Tổng quan creator `/creator`

```
Thiết kế dashboard tổng quan của creator.
- Hàng thẻ số liệu: Số dư có thể rút (USDC), Thu nhập tháng này, Số đề xuất đang chờ duyệt (nổi bật nếu > 0), Số giấy phép đang hiệu lực.
- Khối "Cần bạn duyệt": 3–5 đề xuất mới nhất kèm thời gian còn lại để duyệt (hạn 72 giờ), nút "Xem tất cả" tới Hộp thư.
- Biểu đồ thu nhập 30 ngày gần nhất.
- Danh sách giấy phép đang hiệu lực: tên nhãn hàng, số render đã dùng / tối đa (thanh tiến trình), ngày hết hạn.
- Hoạt động gần đây: render hoàn tất, nhận tiền, giấy phép mới.
- Trạng thái rỗng cho creator mới: hướng dẫn chia sẻ hồ sơ công khai.
```

## B4 — Điều khoản cấp phép `/creator/terms`

```
Thiết kế trang đặt điều khoản.
- Giá mỗi lần render (USDC), kèm gợi ý mức giá thị trường.
- Ngành hàng được phép: lưới checkbox có icon (thời trang, mỹ phẩm, đồ uống, công nghệ, du lịch, thể thao, giáo dục, tài chính...). Nhóm danh mục cấm hiển thị riêng, bị khóa, có icon ổ khóa và giải thích ngắn.
- Kênh phát: mạng xã hội, website, quảng cáo ngoài trời, TV.
- Số render tối đa mỗi giấy phép, thời hạn tối đa (ngày).
- Ô "Ghi chú cho nhãn hàng" (ví dụ: không dùng cho sản phẩm có cồn).
- Khung xem trước bên phải: "Nhãn hàng sẽ thấy điều khoản của bạn như thế này".
- Ghi chú phiên bản: thay đổi chỉ áp dụng cho giấy phép mới, giấy phép đang hiệu lực giữ điều khoản cũ.
- Nút Lưu và trạng thái Đang lưu / Đã lưu.
```

## B5 — Hộp thư duyệt `/creator/inbox` (trang quan trọng nhất)

```
Thiết kế hộp thư duyệt. Đây là trang creator dùng nhiều nhất, phải duyệt nhanh trên điện thoại.
- Hai tab: Giấy phép · Quảng cáo, có số đếm. Bộ lọc: nhãn hàng, sắp hết hạn duyệt.
- Danh sách bên trái, chi tiết bên phải (desktop); trên mobile là danh sách → màn chi tiết.

Chi tiết đề xuất GIẤY PHÉP:
- Nhãn hàng (logo, tên, đã xác minh), agent đề xuất, mục đích sử dụng, ngành hàng, kênh phát, số render, thời hạn, tổng tiền sẽ được khóa trong escrow.
- Đối chiếu với điều khoản của creator: dấu tick xanh cho mục khớp.
- Nút Duyệt (chính), Từ chối (phụ, mở ô nhập lý do).

Chi tiết đề xuất QUẢNG CÁO:
- Bản xem trước lớn (ảnh hoặc video có watermark), kịch bản/caption, kênh phát, số tiền nhận được nếu duyệt.
- Thông tin giấy phép liên quan và số render còn lại.
- Nút Duyệt / Từ chối kèm lý do nhanh (chip): "Không giống tôi", "Nội dung không phù hợp", "Sai ngành hàng", "Khác".
- Mobile: thanh nút cố định ở cuối màn hình, vuốt để chuyển đề xuất tiếp theo.

Trạng thái: không còn gì để duyệt (màn hình rỗng tích cực), đề xuất đã hết hạn, đang xử lý sau khi bấm duyệt, duyệt thành công (toast + chuyển sang đề xuất tiếp theo).
```

## B6 — Chi tiết giấy phép `/creator/licenses/[id]`

```
Thiết kế trang chi tiết một giấy phép.
- Header: nhãn hàng, badge trạng thái, ngày bắt đầu – hết hạn.
- Thẻ: số render đã dùng / tối đa, tiền đã nhận, tiền còn khóa trong escrow.
- Danh sách quảng cáo thuộc giấy phép: ảnh thu nhỏ, trạng thái, ngày, số tiền, link "Xem biên lai".
- Dòng thời gian sự kiện: đề xuất → duyệt → các lần render → (thu hồi/hết hạn).
- Vùng nguy hiểm ở cuối: nút "Thu hồi giấy phép". Hộp thoại xác nhận nói rõ: các quảng cáo đang chờ sẽ bị hủy, tiền còn khóa hoàn về nhãn hàng, quảng cáo đã hoàn tất không bị ảnh hưởng, không thể hoàn tác.
- Mục "Chi tiết kỹ thuật" thu gọn: mã giấy phép, link giao dịch trên explorer.
```

## B7 — Thu nhập `/creator/earnings`

```
Thiết kế trang thu nhập.
- Số dư có thể rút (lớn, nổi bật), nút Rút tiền.
- Biểu đồ thu nhập theo tuần/tháng, bộ chọn khoảng thời gian.
- Bảng giao dịch: ngày, nhãn hàng, quảng cáo, số tiền gộp, phí nền tảng, thực nhận, link biên lai. Có tìm kiếm, lọc, xuất CSV.
- Luồng rút tiền (modal): chọn số tiền, chọn nơi nhận (ví ngoài hoặc đối tác chuyển sang tiền ngân hàng nếu có), xem phí, xác nhận, trạng thái thành công kèm mã giao dịch.
```

## B8 — Tổng quan nhãn hàng `/brand`

```
Thiết kế dashboard của nhãn hàng.
- Khối ví: số dư tự do, số dư đang khóa trong giấy phép, đã chi tháng này. Nút Nạp tiền và Rút tiền.
- Luồng nạp tiền (modal): nhập số USDC, giải thích ngắn, 2 bước (cho phép → nạp) hiển thị dưới dạng tiến trình, trạng thái thành công.
- Thẻ số liệu: giấy phép đang hiệu lực, quảng cáo chờ creator duyệt, quảng cáo hoàn tất tháng này, tỉ lệ được duyệt.
- Danh sách việc gần đây: đề xuất của agent, creator duyệt/từ chối, render hoàn tất.
- Trạng thái rỗng: hướng dẫn 3 bước — nạp tiền, tạo agent, tìm creator.
```

## B9 — Tìm creator `/brand/creators`

```
Thiết kế trang tìm creator.
- Thanh tìm kiếm + bộ lọc: ngành hàng được phép, kênh phát, khoảng giá mỗi render, quốc gia, thời gian duyệt trung bình.
- Lưới thẻ creator: ảnh đại diện (ảnh hồ sơ, không phải ảnh tham chiếu), tên, đã xác minh, giá mỗi render, ngành hàng (chip), tỉ lệ duyệt, thời gian duyệt trung bình.
- Bấm thẻ mở bảng chi tiết: điều khoản đầy đủ, ghi chú của creator, nút "Đề xuất giấy phép".
- Form đề xuất giấy phép: mục đích, ngành hàng, kênh, số render, thời hạn; tự tính tổng tiền sẽ khóa; cảnh báo nếu số dư không đủ; báo lỗi ngay nếu vượt điều khoản của creator.
```

## B10 — Agent và hạn mức `/brand/agents`

```
Thiết kế trang quản lý agent AI của nhãn hàng.
- Danh sách agent: tên, trạng thái (bật/tắt), hạn mức chi, đã dùng (thanh tiến trình), lần hoạt động gần nhất.
- Tạo agent: đặt tên, hạn mức USDC, giới hạn ngành hàng/kênh agent được đề xuất. Sau khi tạo, hiển thị API key MỘT LẦN kèm nút sao chép và cảnh báo lưu lại.
- Chi tiết agent: nhật ký đề xuất của agent, nút tạm dừng, xoay vòng API key, xóa agent.
- Khối hướng dẫn cho dev: link tài liệu API, đoạn cấu hình MCP mẫu.
```

## B11 — Giấy phép và quảng cáo của nhãn hàng `/brand/campaigns`

```
Thiết kế trang theo dõi giấy phép và quảng cáo.
- Hai chế độ xem: Bảng và Kanban (cột theo trạng thái quảng cáo).
- Bảng: creator, giấy phép, quảng cáo, trạng thái, chi phí, ngày, hành động (tải file, xem biên lai).
- Chi tiết quảng cáo: bản cuối (ảnh/video), nút tải xuống, thông tin quyền sử dụng (kênh, thời hạn), hash file và link kiểm chứng, lý do nếu bị từ chối.
- Thông báo rõ khi creator thu hồi giấy phép: những quảng cáo nào bị hủy, bao nhiêu tiền được hoàn.
```

## B12 — Trang Verify công khai `/verify`

```
Thiết kế trang kiểm chứng công khai, ai cũng dùng được, không cần đăng nhập.
- Vùng kéo-thả file lớn ở giữa + ô "hoặc dán mã hash". Ghi chú: file được kiểm tra ngay trên trình duyệt, không tải lên máy chủ.
- Kết quả HỢP LỆ: dấu tick lớn, creator (tên, ảnh hồ sơ, đã xác minh), nhãn hàng, ngày render, kênh và thời hạn được phép, trạng thái giấy phép hiện tại, link giao dịch trên explorer.
- Kết quả KHÔNG TÌM THẤY: giải thích file này không có biên lai trên Likeness, có thể đã bị chỉnh sửa hoặc không được cấp phép; nút "Báo cáo sử dụng trái phép".
- Kết quả GIẤY PHÉP ĐÃ HẾT HẠN / BỊ THU HỒI: cảnh báo màu vàng.
- Phong cách tin cậy, đơn giản, giống trang tra cứu chính thức.
```

## B13 — Hồ sơ công khai của creator `/c/[handle]`

```
Thiết kế trang hồ sơ công khai để creator chia sẻ với nhãn hàng.
- Ảnh đại diện, tên, đã xác minh, mô tả, quốc gia.
- Điều khoản tóm tắt: giá, ngành hàng, kênh, thời gian duyệt trung bình.
- Số liệu uy tín: số quảng cáo đã hoàn tất, số nhãn hàng đã hợp tác.
- Nút "Đề xuất hợp tác" (đăng nhập nếu chưa).
- Nút chia sẻ, ảnh xem trước Open Graph đẹp khi gửi link.
```

## B14 — Cài đặt và các trạng thái chung

```
Thiết kế:
1. Trang Cài đặt /settings với các tab: Hồ sơ, Bảo mật (phiên đăng nhập, ví), Thông báo (email/push cho từng loại sự kiện), Dữ liệu và quyền riêng tư (tải dữ liệu, xóa ảnh tham chiếu, xóa tài khoản — có cảnh báo hậu quả), Ngôn ngữ.
2. Bộ trạng thái dùng chung: skeleton loading cho bảng/thẻ/danh sách; trạng thái rỗng có minh họa đơn giản; lỗi mạng có nút thử lại; trang 404 và 500 theo phong cách trang chủ; toast thành công/lỗi; hộp thoại xác nhận hành động nguy hiểm.
3. Trung tâm thông báo (dropdown từ chuông ở header): nhóm theo Hôm nay / Trước đó, đánh dấu đã đọc.
```

---

## Prompt kiểm tra cuối

```
Rà soát toàn bộ các trang vừa thiết kế:
- Có trang nào lệch design system (màu, font, khoảng cách, component) không?
- Badge trạng thái có thống nhất giữa trang creator và nhãn hàng không?
- Có chỗ nào dùng thuật ngữ crypto khó hiểu với creator không?
- Mọi hành động nguy hiểm đã có xác nhận rõ hậu quả chưa?
- Bản mobile của Hộp thư duyệt có duyệt được bằng một tay không?
Liệt kê vấn đề theo mức độ và sửa.
```
