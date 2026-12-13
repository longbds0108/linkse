# Kế hoạch xây dựng Likeness trên Arc

Cập nhật: 08/12/2026

## Tổng quan

Likeness trên Arc là một chợ cấp phép gương mặt cho quảng cáo do AI tạo: creator đặt điều khoản, agent của nhãn hàng đề xuất quảng cáo, creator duyệt từng quảng cáo, và tiền USDC chỉ được trả khi quảng cáo đã render xong. MVP mất khoảng 14–16 tuần với đội 4–5 người.

**Vì sao chọn Arc**

- Phí gas trả bằng USDC, xác nhận dưới 1 giây: creator nhận tiền ổn định, nhãn hàng không cần giữ token biến động.
- Arc được thiết kế cho AI agent làm tác nhân kinh tế, có sẵn Agent Wallets, nanopayments qua Circle Gateway và Arc Portal để đặt hạn mức chi tiêu cho agent.
- Tương thích EVM: viết contract bằng Solidity, dùng Foundry/Hardhat, viem, wagmi như trên Ethereum.
- Mainnet đã chạy từ 16/9/2026, validator là các tổ chức tài chính lớn: dễ thuyết phục nhãn hàng doanh nghiệp.

**Mục tiêu MVP**

1. Creator đăng ký, xác minh danh tính, tải ảnh tham chiếu và đặt điều khoản cấp phép.
2. Nhãn hàng nạp USDC vào escrow, agent đề xuất quảng cáo trong phạm vi điều khoản.
3. Creator duyệt giấy phép và từng quảng cáo; hệ thống render, ghi hash lên Arc và trả tiền.
4. Creator thu hồi giấy phép bằng một giao dịch, các quảng cáo đang chờ được hoàn tiền.
5. Trang kiểm chứng công khai: ai cũng tra được biên lai và đối chiếu hash file.

## Kiến trúc hệ thống

Hệ thống có ba lớp: ứng dụng cho người dùng, backend off-chain giữ dữ liệu nhạy cảm, và bốn smart contract trên Arc giữ tiền và bằng chứng.

![Kiến trúc Likeness trên Arc](kien-truc-likeness-arc.png)

Nhãn hàng nạp USDC thẳng từ ví vào `LicenseEscrow`; mọi hành động khác đi qua backend, nơi kiểm tra điều khoản và danh mục cấm trước khi gửi giao dịch lên Arc.

## Luồng nghiệp vụ chính

Mọi khoản tiền đi qua escrow trên Arc, và không có gì được render hay trả tiền khi creator chưa bấm duyệt.

1. **Creator đăng ký:** đăng nhập (email hoặc ví), xác minh danh tính (KYC + selfie liveness), tải 1–3 ảnh tham chiếu (ít nhất 1 ảnh hợp lệ là bắt buộc). Ảnh lưu mã hóa off-chain; chỉ hash của bộ ảnh được ghi on-chain.
2. **Creator đặt điều khoản:** giá mỗi lần render (USDC), ngành hàng được phép, số lần render tối đa, thời hạn giấy phép tối đa, kênh phát (social, web, OOH). Điều khoản ghi vào contract `TermsRegistry`.
3. **Nhãn hàng nạp tiền:** nạp USDC vào `LicenseEscrow`, tạo ví agent và đặt hạn mức chi tiêu (qua Arc Portal hoặc trong contract).
4. **Agent xin giấy phép:** agent gửi đề xuất giấy phép (thời hạn, số render, mục đích). Hệ thống kiểm tra điều khoản và danh sách cấm (chính trị, người lớn, trẻ vị thành niên, mạo danh, lừa đảo).
5. **Creator duyệt giấy phép:** ký giao dịch chấp thuận; tiền cho số render tối đa bị khóa trong escrow.
6. **Agent đề xuất từng quảng cáo:** gửi prompt, kịch bản, hình nền sản phẩm. Hệ thống tạo bản xem trước có watermark độ phân giải thấp.
7. **Creator duyệt từng quảng cáo:** chấp thuận hoặc từ chối kèm lý do. Từ chối thì tiền của lần đó quay lại hạn mức của nhãn hàng.
8. **Render bản cuối:** worker render bản chất lượng cao, tính hash SHA-256, gắn C2PA content credentials, rồi gọi `settleRender()` để ghi hash và trả USDC cho creator (trừ phí nền tảng).
9. **Thu hồi:** creator gọi `revokeLicense()`; mọi quảng cáo đang chờ bị hủy, tiền khóa còn lại hoàn về nhãn hàng.
10. **Kiểm chứng:** bất kỳ ai tải file lên trang Verify; hệ thống tính hash và đối chiếu với event on-chain.

## Thiết kế smart contract trên Arc

Bốn contract Solidity là đủ cho MVP; tiền luôn là USDC (giao diện ERC-20), không tự phát hành token.

| Contract | Vai trò | Hàm chính | Event |
| --- | --- | --- | --- |
| `CreatorRegistry` | Danh tính creator: địa chỉ ví, hash bộ ảnh, trạng thái KYC (do backend có quyền attester ký) | `registerCreator`, `updateLikenessHash`, `setVerified`, `pauseCreator` | `CreatorRegistered`, `CreatorVerified` |
| `TermsRegistry` | Điều khoản của creator, có phiên bản | `setTerms`, `getTerms`, `isUseAllowed` | `TermsUpdated` |
| `LicenseEscrow` | Giữ USDC của nhãn hàng, tạo và duyệt giấy phép, khóa tiền, thu hồi | `deposit`, `withdraw`, `proposeLicense`, `approveLicense`, `rejectLicense`, `revokeLicense` | `LicenseProposed`, `LicenseApproved`, `LicenseRevoked` |
| `AdLedger` | Đề xuất và duyệt từng quảng cáo, ghi hash và trả tiền | `proposeAd`, `approveAd`, `rejectAd`, `settleRender` | `AdProposed`, `AdApproved`, `RenderSettled` (kèm `fileHash`, `amount`) |

**Struct chính**

- `Terms { pricePerRender, maxRenders, maxDurationDays, allowedCategories (bitmask), allowedChannels (bitmask), version }`
- `License { creator, brand, agent, termsVersion, rendersAllowed, rendersUsed, lockedAmount, expiresAt, status }`
- `Ad { licenseId, promptHash, previewHash, fileHash, status }`

**Quy tắc cần mã hóa trong contract**

- `approveLicense`, `approveAd` chỉ creator gọi được (hoặc chữ ký EIP-712 của creator, để backend trả gas hộ).
- `settleRender` chỉ vai trò `RENDERER` gọi được, và chỉ khi Ad đã `Approved`, giấy phép còn hạn, `rendersUsed < rendersAllowed`.
- `revokeLicense` hủy toàn bộ Ad đang chờ và hoàn `lockedAmount - đã chi` về nhãn hàng trong một giao dịch. Giới hạn số Ad chờ mỗi giấy phép (ví dụ 50) để tránh hết gas.
- Phí nền tảng (ví dụ 10%) tách ra trong `settleRender` và chuyển vào ví treasury.
- Dùng `AccessControl`, `ReentrancyGuard`, `SafeERC20` của OpenZeppelin; cho phép `pause` khẩn cấp.

**Lưu ý kỹ thuật riêng của Arc** (kiểm tra lại trong tài liệu chính thức của Arc trước khi code)

- USDC vừa là gas gốc vừa có giao diện ERC-20: cần xác nhận số chữ số thập phân ở mỗi giao diện và địa chỉ contract USDC trên testnet/mainnet.
- Chain ID, RPC, block explorer của testnet và mainnet.
- Cách tích hợp Agent Wallets và nanopayments qua Gateway: có thể thay một phần logic hạn mức trong `LicenseEscrow`.
- Công cụ: Foundry để test và fuzz; Arc Studio có thể dùng để sinh khung code ban đầu.

## Backend, AI render và lưu trữ

Backend giữ mọi dữ liệu nhạy cảm (ảnh khuôn mặt, prompt, file gốc) off-chain; blockchain chỉ nhận hash, trạng thái và tiền.

| Thành phần | Công nghệ đề xuất | Việc chính |
| --- | --- | --- |
| API | Node.js (NestJS) hoặc Next.js API routes, TypeScript | Tài khoản, điều khoản, đề xuất, webhook duyệt |
| Cơ sở dữ liệu | PostgreSQL (Supabase hoặc Neon) | Hồ sơ, bản sao trạng thái on-chain để truy vấn nhanh |
| Indexer | Ponder hoặc tự viết bằng viem | Đọc event trên Arc, đồng bộ vào Postgres |
| Hàng đợi | Redis + BullMQ | Xếp job render, retry |
| Render worker | GPU (Replicate, Modal, RunPod) với mô hình ảnh/video hỗ trợ giữ khuôn mặt | Tạo bản xem trước và bản cuối |
| Kiểm duyệt nội dung | Bộ lọc prompt + mô hình phân loại ảnh, kiểm tra tuổi | Chặn danh mục cấm trước và sau khi render |
| Lưu trữ | S3/R2 có mã hóa phía server, URL ký có hạn | Ảnh tham chiếu, bản xem trước, file cuối |
| Ký giao dịch hệ thống | KMS (AWS KMS hoặc Turnkey) | Ví `RENDERER` và attester, không để private key trong code |
| Xác minh danh tính | Dịch vụ KYC có liveness (Persona, Sumsub, Veriff) | Đảm bảo người đăng ký đúng là chủ khuôn mặt |

**API cho agent của nhãn hàng**

- REST + MCP server: agent gọi `search_creators`, `get_terms`, `propose_license`, `propose_ad`, `get_status`.
- Xác thực bằng API key gắn với ví agent; mỗi lời gọi có chữ ký để truy vết.
- Webhook báo khi creator duyệt hoặc từ chối.

**Nguyên tắc render**

- Không render bản cuối khi Ad chưa `Approved` on-chain: worker đọc trạng thái từ contract, không tin vào DB.
- Mọi file cuối được gắn watermark ẩn và C2PA để truy nguồn khi bị lan truyền.
- Xóa ảnh tham chiếu khi creator rời nền tảng; giữ lại hash để kiểm chứng biên lai cũ.

## Frontend và trải nghiệm người dùng

Frontend dùng Next.js (App Router) + TypeScript + Tailwind, kết nối Arc qua viem/wagmi; creator không cần biết gì về crypto.

- **Đăng nhập:** email hoặc Google qua ví nhúng (Circle Wallets, Privy hoặc Dynamic); người dùng có ví sẵn thì kết nối MetaMask/Rabby.
- **Trả gas hộ:** creator ký thông điệp EIP-712, backend gửi giao dịch và trả phí USDC, để creator không phải nạp tiền mới duyệt được.
- **Màn hình cho creator:** hồ sơ và ảnh tham chiếu; trình đặt điều khoản; hộp thư duyệt (giấy phép, quảng cáo kèm bản xem trước); thu nhập và rút tiền; nút thu hồi.
- **Màn hình cho nhãn hàng:** nạp/rút USDC; tìm creator theo ngành hàng và giá; quản lý agent và hạn mức; danh sách quảng cáo và file tải về.
- **Trang Verify công khai:** tải file hoặc dán hash → hiện creator, giấy phép, thời điểm render và liên kết giao dịch trên explorer của Arc.
- **Thông báo:** email và push khi có đề xuất mới; mỗi đề xuất có hạn duyệt (ví dụ 72 giờ) rồi tự hết hạn.

## Bảo mật, quyền riêng tư, pháp lý

Ảnh khuôn mặt là dữ liệu sinh trắc học, nên rủi ro lớn nhất của dự án là pháp lý và lạm dụng, không phải kỹ thuật.

**Bảo mật kỹ thuật**

- Audit smart contract bởi bên thứ ba trước mainnet; test coverage trên 95%, fuzz test cho escrow.
- Khóa hệ thống nằm trong KMS; vai trò admin dùng multisig (Safe) nếu Arc hỗ trợ.
- Giới hạn tốc độ và kiểm tra chữ ký cho API của agent; ghi log mọi đề xuất.
- Bug bounty sau khi ra mainnet.

**Quyền riêng tư**

- Không bao giờ đưa ảnh, embedding khuôn mặt hay thông tin cá nhân lên chain; chỉ hash và địa chỉ ví.
- Creator có quyền xóa dữ liệu; chính sách lưu trữ rõ ràng.
- Tuân thủ GDPR, luật sinh trắc học như BIPA (Illinois), và Nghị định 13/2023 cùng Luật Bảo vệ dữ liệu cá nhân nếu phục vụ người dùng Việt Nam.

**Pháp lý và chống lạm dụng**

- Hợp đồng cấp phép chuẩn (do luật sư soạn) gắn với mỗi giấy phép on-chain qua hash.
- KYC bắt buộc cho creator, KYB cho nhãn hàng; chặn người dưới 18 tuổi.
- Chống đăng ký mạo danh: so khớp khuôn mặt giữa selfie liveness và ảnh tham chiếu; không cho đăng ký người nổi tiếng nếu không phải chính họ.
- Quy trình gỡ nội dung và khiếu nại cho người bị dùng khuôn mặt trái phép.
- Thanh toán bằng USDC có thể cần giấy phép hoặc đối tác chuyển tiền tùy quốc gia: cần tư vấn luật sư trước khi ra mắt.

## Lộ trình theo giai đoạn

Từ con số 0 đến mainnet công khai mất khoảng 22 tuần; bản demo trên testnet có thể xong ở tuần 10.

| Giai đoạn | Tuần | Kết quả cần có | Điều kiện để sang giai đoạn sau |
| --- | --- | --- | --- |
| 0. Khám phá | 1–2 | Phỏng vấn 10 creator và 5 nhãn hàng; chọn mô hình render; tư vấn pháp lý sơ bộ | Có mức giá và danh mục được phép mà hai bên đều chấp nhận |
| 1. Thiết kế | 3–4 | Đặc tả contract, sơ đồ dữ liệu, wireframe, danh sách API cho agent | Đặc tả được duyệt; môi trường Foundry + testnet Arc chạy được |
| 2. Smart contract | 5–8 | 4 contract, unit test + fuzz test, deploy testnet | Toàn bộ luồng chạy được bằng script trên testnet |
| 3. Backend + render | 6–10 | API, indexer, hàng đợi, worker render, kiểm duyệt nội dung, KYC | Render một quảng cáo end-to-end với hash ghi on-chain |
| 4. Frontend | 8–12 | Ứng dụng creator, ứng dụng nhãn hàng, trang Verify, ví nhúng, trả gas hộ | Người không biết crypto tự hoàn thành luồng trong 10 phút |
| 5. Agent SDK | 10–12 | REST + MCP server, SDK TypeScript, agent mẫu | Agent mẫu tự đề xuất và nhận quảng cáo đã duyệt |
| 6. Pilot đóng | 13–16 | 20–50 creator, 3–5 nhãn hàng trên testnet hoặc mainnet giới hạn | Không lỗi nghiêm trọng; creator duyệt trung bình dưới 24 giờ |
| 7. Audit + pháp lý | 15–19 | Audit contract, sửa lỗi, điều khoản sử dụng, hợp đồng cấp phép | Báo cáo audit không còn lỗi mức High/Critical |
| 8. Mainnet | 20–22 | Deploy mainnet Arc, bug bounty, giám sát | Ra mắt công khai |

## Đội ngũ, chi phí, rủi ro và bước tiếp theo

Một đội 4–5 người là đủ cho MVP; khoản chi khó đoán nhất là GPU render và audit.

**Đội ngũ tối thiểu**

- 1 kỹ sư smart contract (Solidity, Foundry)
- 1–2 kỹ sư full-stack (Next.js, Node, Postgres)
- 1 kỹ sư AI/ML (pipeline render giữ khuôn mặt, kiểm duyệt nội dung)
- 1 product/designer kiêm vận hành pilot
- Luật sư thuê ngoài theo giờ

**Các khoản chi cần ước tính** (chưa có số liệu, cần báo giá)

- GPU render theo số quảng cáo mỗi tháng
- Audit smart contract (phụ thuộc số dòng code và đơn vị audit)
- KYC theo lượt xác minh
- Hạ tầng (hosting, DB, lưu trữ) và gas USDC cho giao dịch trả hộ
- Tư vấn pháp lý

**Rủi ro chính**

| Rủi ro | Ảnh hưởng | Cách giảm |
| --- | --- | --- |
| Người đăng ký khuôn mặt của người khác | Kiện tụng, mất uy tín | KYC + liveness + so khớp khuôn mặt, quy trình khiếu nại |
| AI sinh nội dung cấm dù đã duyệt prompt | Vi phạm pháp luật, hại creator | Kiểm duyệt sau render, creator xem bản xem trước trước khi trả tiền |
| Lỗi contract làm kẹt hoặc mất USDC | Mất tiền người dùng | Audit, giới hạn số dư escrow giai đoạn đầu, `pause` khẩn cấp |
| Creator duyệt chậm, nhãn hàng bỏ đi | Không có doanh thu | Thông báo di động, duyệt một chạm, tùy chọn tự duyệt có giới hạn trong tương lai |
| Arc thay đổi hoặc validator có quyền kiểm duyệt | Phụ thuộc nền tảng | Contract EVM chuẩn, có thể triển khai lại trên chuỗi EVM khác |

**Bước tiếp theo (2 tuần tới)**

- [ ] Đọc tài liệu nhà phát triển Arc: chain ID, địa chỉ USDC, Agent Wallets, Gateway
- [ ] Lấy USDC testnet từ faucet, deploy một contract escrow đơn giản để thử
- [ ] Thử 2–3 mô hình render giữ khuôn mặt, đo chất lượng và giá mỗi lần render
- [ ] Phỏng vấn creator và nhãn hàng về mức giá và danh mục được phép
- [ ] Hẹn luật sư về dữ liệu sinh trắc học và thanh toán USDC

## Nguồn

- [Circle launches Arc mainnet (The Block, 16/9/2026)](https://www.theblock.co/news/ecosystems/2026-09-16-circle-launches-arc-mainnet-blackrock-and-visa-among-validators-mints-10-billion-arc-tokens-415250)
- [Circle launches Arc, a layer 1 blockchain for institutions (The Paypers)](https://thepaypers.com/crypto-web3-and-cbdc/news/circle-launches-arc-a-layer-1-blockchain-for-institutions)
- [Circle launches Arc mainnet with USDC as native gas (Cointelegraph)](https://cointelegraph.com/news/circle-arc-mainnet-launch-usdc-native-gas)
- [Circle launches Arc mainnet with BlackRock, DTCC and Visa producing blocks (The Defiant)](https://thedefiant.io/news/blockchains/circle-launches-arc-mainnet-with-blackrock-dtcc-and-visa-producing-blocks)
- [Likeness (bản gốc trên NEAR)](https://likenesss.onrender.com/)
