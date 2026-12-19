# Changelog

## [1.0.0] - 2026-12-19
### Added
- Provisioned Firebase Authentication (Google Sign-In) and Cloud Firestore Enterprise database.
- Authored `firebase-blueprint.json` and hardened owner-isolated `firestore.rules` covering all 35 collections.
- Built Express full-stack backend (`server.ts`) with security middleware, secret redaction, SSRF checks, prompt-injection delimiters, rate limiting, and Firebase JWT verification.
- Implemented real Telegram Bot API webhook engine supporting 21 Uzbek commands, inline/reply keyboards, callback queries, voice notes, screenshots, `.cs` document review, long message splitting, retry backoff, and duplicate `update_id` protection.
- Implemented 12-agent Gemini Orchestrator (`@google/genai` Interactions API, `gemini-helium` default) with cost-aware routing (max 2 agents/turn) and structured static AI code review.
- Built read-only GitHub REST API integration (`anvarjon022`), 5 portfolio project roadmaps, and live public job API connector (Remotive + optional custom provider).
- Built bilingual (`EN | UZ`), dark-first (`Dark | Light` toggle) Apple/Linear web administration console with all 21 views connected to real Firestore data.
- Added automated unit test suite (`tests/core.test.ts`), dual deployment configs (Cloud Run + Cloud Scheduler and Ubuntu Docker Compose + Nginx + cron), and full project documentation.
