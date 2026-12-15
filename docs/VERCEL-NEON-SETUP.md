# Deploy Likeness with Neon and Vercel

## 1. Create the Neon database

1. Open [Neon Console](https://console.neon.tech), sign in, and choose **Create project**.
2. Name it `likeness`; choose **AWS Singapore** if offered (closest listed region to Vietnam), then create the project.
3. Open **Connect**, select the default database and role, enable **Pooled connection**, and copy the connection string.
4. In this project, put that value in `.env` as `DATABASE_URL=...`. Keep it private; `.env` is ignored by Git. Do not paste the password into chat.

## 2. Create the schema

Run this from the project root:

```sh
npm run db:migrate
```

The migration creates the account, persistent session, creator profile, brand profile, agent, license, ad, withdrawal, escrow transaction, notification, reference photo, abuse report, and audit tables. It applies 34 statements.

## 3. Connect the repository to Vercel

Import `longbds0108/linkse` in Vercel. Use the repository root as the project root and Node.js 20 or newer. `vercel.json` runs `npm run build` and places the Express Function in Singapore (`sin1`), near the Neon database region; the static site is generated into `public/` and served by Vercel's CDN.

Add these Environment Variables for Production, Preview, and Development as appropriate:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `SESSION_SECRET` | Random secret with at least 32 bytes of entropy |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `CIRCLE_APP_ID` | Circle Wallets app ID |
| `CIRCLE_API_KEY` | Circle API key; use a production key only for production |
| `CIRCLE_BLOCKCHAIN` | `ARC-TESTNET` while testing |
| `CIRCLE_ACCOUNT_TYPE` | `SCA` |
| `ESCROW_ADDRESS` | Địa chỉ contract LikenessEscrow trên Arc Testnet (`0x9244e2a72A6e4D7feC569F7F1D6E6C02eeE083F4`) |
| `OPERATOR_PRIVATE_KEY` | Khóa ví vận hành của Likeness, dùng để ký `lockLicense`, `settleRender`, `closeLicense`. Server only; ví này cần USDC thử nghiệm để trả phí gas |
| `ARC_RPC_URL` | RPC của Arc Testnet, mặc định `https://rpc.testnet.arc.io` |
| `DIDIT_API_KEY` | Khóa API của Didit (cần quyền `write:sessions` và `read`). Server only |
| `DIDIT_WORKFLOW_ID` | ID workflow KYC (User Verification) tạo trong Didit Console |
| `DIDIT_WEBHOOK_SECRET` | Secret của webhook destination trong Didit Console. Server only |
| `PUBLIC_URL` | Địa chỉ công khai của site, ví dụ `https://linkse-rho.vercel.app`, dùng làm callback sau khi xác minh |
| `FEE_BPS` | Phí nền tảng theo basis points, mặc định `1000` (10%). Phải khớp với contract |

`OPERATOR_PRIVATE_KEY` is a server secret. Never add it to source code, frontend variables, or chat. Run the migration again after changing the schema; it is idempotent.

Run `npm run db:migrate` against the Neon database (with `DATABASE_URL` set locally) whenever `db/schema.sql` changes. The Vercel build also runs the migration.

## 4. Configure provider origins

Add the deployed Vercel domain to the authorized JavaScript origins in Google Cloud Console and the allowed origins in Circle. Redeploy after changing Environment Variables.

## Data scope

All app data is read from Neon through the server. Account, roles, creator and brand profiles, creator terms, reference photos, licenses, ads, agents, notifications, withdrawals and escrow transactions come from the database. Wallet balances and escrow state are read from Arc Testnet.

Brands fund the escrow contract (deposit); licenses lock funds on Arc when a creator approves; settlement and refunds run on Arc. Circle User-Controlled Wallets sign each user's transfers after a Google sign-in.

Identity verification (KYC) is not connected: profiles show as unverified. Agent integration is available through the REST API described in `docs/AGENT-API.md`.

## Xác minh danh tính (Didit)

1. Trong Didit Console, tạo một workflow KYC (User Verification) và lấy `DIDIT_WORKFLOW_ID`.
2. Tạo API key có quyền `write:sessions`, đặt vào `DIDIT_API_KEY`.
3. Thêm webhook destination với URL `https://<tên-miền>/api/kyc/webhook`, copy secret vào `DIDIT_WEBHOOK_SECRET`. Không thể nhận webhook trên `localhost`; khi chạy local, bấm "Kiểm tra lại" để lấy kết quả.
4. Nếu Didit yêu cầu danh sách domain cho callback, thêm domain của `PUBLIC_URL`.

Likeness chỉ lưu trạng thái (`kyc_status`), không lưu ảnh giấy tờ hay video. Mã gửi cho Didit là mã nội bộ ngẫu nhiên, không chứa tên hay email.
