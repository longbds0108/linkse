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

The migration creates the account, persistent session, creator profile, brand profile, agent, proposal, and audit tables.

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

Never add private keys or API secrets to source code or frontend variables.

## 4. Configure provider origins

Add the deployed Vercel domain to the authorized JavaScript origins in Google Cloud Console and the allowed origins in Circle. Redeploy after changing Environment Variables.

## Data scope

This schema makes Google accounts, persistent sign-in sessions, selected role, creator and brand profiles, small creator avatars, brand agents, transaction proposals, and audit events database-backed. Circle's User-Controlled Wallet still signs the USDC transfer after the brand confirms a saved proposal.

Marketplace licenses, creator reference photos, campaign and ad records, inbox, earnings, withdrawals, and real-time wallet balances are not database-backed yet. The KYC control is not an identity verification service; database-backed onboarding leaves profiles unverified. Agent proposals are entered through the current dashboard form; an external autonomous agent API is not connected yet.
