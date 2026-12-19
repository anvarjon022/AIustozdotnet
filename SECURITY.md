# Security Architecture

## Safeguards Implemented
- **Secret Isolation**: `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `OWNER_TELEGRAM_ID`, `GITHUB_TOKEN`, and `SCHEDULER_AUTH_TOKEN` exist strictly in server-side `process.env`. Never sent to browser bundles, Firestore documents, logs, or Telegram replies.
- **Secret Redaction**: Outbound errors and AI outputs pass through `redactSecrets()` matching Gemini, GitHub, OpenAI-style, and Telegram token patterns.
- **Owner-Only Access Control**:
  - Web console enforces Firebase Authentication (`GoogleAuthProvider`) and strict `ownerId == request.auth.uid` rules across all 35 Firestore collections.
  - Telegram webhook enforces constant-time `X-Telegram-Bot-Api-Secret-Token` verification and `OWNER_TELEGRAM_ID` allowlist rejection.
- **Prompt Injection Defense**: All uploaded source files, code review payloads, user chat messages, and lesson contexts are wrapped inside `<<<UNTRUSTED_DATA_START>>> ... <<<UNTRUSTED_DATA_END>>>` delimiters with directive neutralization.
- **No Arbitrary Code Execution**: Submitted C# code is never executed inside the main Node.js server. Without an external isolated `SANDBOX_RUNNER_URL`, reviews run strictly as static AI analysis and disclose this clearly.
- **SSRF Protection**: Optional outbound integration URLs (`JOB_SEARCH_API_URL`, `SANDBOX_RUNNER_URL`) validate `http:`/`https:` schemes and block loopback, private RFC1918, and cloud metadata (`169.254.169.254`) addresses.
- **Rate Limiting**: Express middleware enforces sliding-window per-IP/route limits on API and AI endpoints.
- **Role Protection**: `users/{userId}` prevents self-assigning `owner` role unless verified against the owner email, and locks `role` and `createdAt` against client updates.

> Review and adjust `firestore.rules` before sharing the app beyond the single owner account.
