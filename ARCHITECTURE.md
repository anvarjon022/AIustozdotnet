# Architecture

## System Overview
AXON Mentor AI uses a unified TypeScript full-stack architecture:
- **Primary User Interface**: Telegram Bot API webhook (`POST /api/telegram/webhook`) delivering natural Uzbek mentorship messages, multimodal analysis, and C# file reviews.
- **Administration Console**: React 19 + Vite + Tailwind CSS v4 SPA communicating with Firebase Auth, Cloud Firestore (via official Web SDK and hardened security rules), and authenticated Express `/api/*` endpoints.
- **Server-Side Backend**: Node.js + Express (`server.ts`) hosting all secret-bearing integrations: Gemini API (`@google/genai`), Telegram Bot API, GitHub REST API (read-only), real public job feeds, optional isolated code execution sandbox, and scheduler endpoint (`POST /api/scheduler/run`).

## Key Boundaries
1. **Browser → Firebase**: Direct authenticated reads/writes scoped strictly by `ownerId == request.auth.uid` in `firestore.rules`.
2. **Browser → Express API**: Protected by Firebase ID token verification using Google's public JWKS (`jose`), requiring zero IAM permissions on Starter Tier projects.
3. **Telegram → Express Webhook**: Verified via constant-time `X-Telegram-Bot-Api-Secret-Token` comparison, `OWNER_TELEGRAM_ID` allowlist, and `update_id` deduplication.
4. **Scheduler → Express Cron Endpoint**: Verified via constant-time `SCHEDULER_AUTH_TOKEN` bearer token.

## Starter Tier vs User-Owned Firebase Note
- Client-side Firebase SDK + Firestore Security Rules + server-side `verifyIdToken` work immediately on AI Studio Starter Tier projects.
- Full server-side Firestore mutations from webhook/scheduler workers via `firebase-admin` require a user-owned Google Cloud / Firebase project with IAM enabled (documented in `DEPLOYMENT.md`).
