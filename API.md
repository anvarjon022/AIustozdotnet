# API Reference

All protected routes require `Authorization: Bearer <FIREBASE_ID_TOKEN>` unless otherwise stated.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server liveness, UTC timestamp, and `Asia/Tashkent` local time |
| `GET` | `/api/integrations/status` | Firebase JWT | Configured booleans (no secrets) for Gemini, Telegram, Firebase, GitHub, Scheduler, Jobs, Sandbox |
| `POST` | `/api/integrations/test/:service` | Firebase JWT | Live connectivity check (`gemini`, `telegram`, `github`, `jobs`, `scheduler`, `sandbox`) |
| `GET` | `/api/agents` | Firebase JWT | Registry of the 12 specialized AI agents and active model identifiers |
| `POST` | `/api/ai/orchestrate` | Firebase JWT | Routes a prompt to 1–2 relevant agents using `@google/genai` |
| `POST` | `/api/ai/review` | Firebase JWT | Structured 0–100 C# code review (static AI unless sandbox URL configured) |
| `POST` | `/api/telegram/webhook` | `X-Telegram-Bot-Api-Secret-Token` | Receives Telegram updates (allowlist + dedup + Uzbek commands + media) |
| `POST` | `/api/telegram/register-webhook` | Firebase JWT | Calls Telegram `setWebhook` with HTTPS URL and configured secret token |
| `POST` | `/api/telegram/send` | Firebase JWT | Sends a message to `OWNER_TELEGRAM_ID` |
| `GET` | `/api/github/portfolio?username=` | Firebase JWT | Read-only GitHub profile, repos, and public events |
| `GET` | `/api/jobs/search?q=&location=` | Firebase JWT | Queries real public job APIs (never returns fabricated listings) |
| `POST` | `/api/scheduler/run` | `SCHEDULER_AUTH_TOKEN` | Executes scheduled accountability check in `Asia/Tashkent` |
