# Specialized AI Agents

The centralized AI Orchestrator routes each request to at most 2 specialized agents to conserve tokens and latency. Active models are configured via `GEMINI_FAST_MODEL` and `GEMINI_REASONING_MODEL` (both default to `gemini-helium`).

1. **Master Mentor Agent** (`master_mentor`, fast) — Central CS professor & .NET orchestrator.
2. **C# Teacher Agent** (`csharp_teacher`, fast) — C#, CLR, memory, and OOP with PHP/Laravel parallels.
3. **Algorithm Coach Agent** (`algorithm_coach`, reasoning) — Big O, data structures, recursion, interview problem-solving.
4. **Code Reviewer Agent** (`code_reviewer`, reasoning) — Strict 0–100 C# static code review (clearly separated from sandbox execution).
5. **Software Architect Agent** (`software_architect`, reasoning) — SOLID, Clean Architecture, ASP.NET Core, EF Core, Redis, Docker.
6. **GitHub Manager Agent** (`github_manager`, fast) — Read-only portfolio reviewer for the 5 core .NET projects.
7. **Discipline Coach Agent** (`discipline_coach`, fast) — `Asia/Tashkent` accountability & respectful overdue recovery plans.
8. **Motivation Agent** (`motivation_agent`, fast) — Evidence-based contextual encouragement tied strictly to real progress.
9. **Project Idea Generator Agent** (`project_idea_generator`, fast) — Daily ability-matched mini-project ideas.
10. **Career Coach Agent** (`career_coach`, reasoning) — Interview prep & skill gaps for Tashkent/Fergana/Remote backend roles.
11. **Examination Agent** (`examination_agent`, reasoning) — Prerequisite mastery quizzes & module exams.
12. **Learning Memory Agent** (`learning_memory`, fast) — Compresses conversations into concise durable facts.
