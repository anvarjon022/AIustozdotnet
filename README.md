# AXON Mentor AI

Personal AI learning, accountability, and engineering mentorship platform designed to transform its owner (**Anvarjon Olimjonov**, `Asia/Tashkent`) from a PHP/Laravel, PostgreSQL, Linux, and Cisco networking background into a job-ready C# and .NET Backend Engineer.

## Features
- **Telegram Bot Backend (natural Uzbek)**: 21 commands (`/start` through `/help`), inline & reply keyboards, callback queries, voice notes, screenshot analysis, `.cs` source file reviews, message splitting, retry backoff, secret token verification, owner allowlist, and deduplication.
- **12-Agent AI Orchestrator**: Cost-aware routing invoking only 1–2 necessary agents per turn via `@google/genai` Interactions API (`gemini-helium` default, configurable via env vars).
- **Adaptive 21-Day Curriculum & 120–150 Day Roadmap**: Prerequisite-locked lessons with theory, networking/Linux analogies, C# examples, PHP/Laravel comparisons, common mistakes, interview questions, exercises, and mastery checks.
- **Static AI Code Review (0–100)**: Explicitly separates static AI analysis from isolated sandbox compilation/testing (never executes arbitrary code on the main server).
- **Read-Only GitHub Portfolio (`anvarjon022`)**: Real REST API sync plus structured milestone trackers for `NetCalc.NET`, `ServerPulse`, `LogLens.NET`, `DiskInsight`, and `AlgoBench.NET`.
- **21-View Bilingual Web Admin Console**: Dark-first Apple / Linear-inspired UI with light toggle and English / Uzbek switch backed by Firebase Auth and Cloud Firestore (35 collections).
- **Live Career Center**: Queries real public job APIs (Remotive + optional custom `JOB_SEARCH_API_URL`) without fabricating vacancies.
- **Dual Deployment**: Ready for Google Cloud Run + Cloud Scheduler and Ubuntu Server Docker Compose + Nginx + cron.

## Quick Start
1. Copy `.env.example` to `.env` and populate server-side secrets (never commit `.env`).
2. Run `npm install`.
3. Run `npm run test` to execute automated unit tests.
4. Run `npm run dev` to start the Express + Vite server on port `3000`.
5. Sign in with Google via Firebase Auth and click **Initialize Workspace** once to seed the curriculum, roadmap, portfolio milestones, and daily schedule in Cloud Firestore.

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [SECURITY.md](./SECURITY.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [API.md](./API.md)
- [DATABASE.md](./DATABASE.md)
- [AGENTS.md](./AGENTS.md)
- [CHANGELOG.md](./CHANGELOG.md)
