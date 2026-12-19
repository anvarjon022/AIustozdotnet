# Database Schema (Cloud Firestore)

All 35 collections are declared in `firebase-blueprint.json` and enforced by `firestore.rules`. Every document includes `ownerId` scoped strictly to `request.auth.uid`.

## Collection Groups
- **Identity & Configuration**: `users`, `userPreferences`, `telegramAccounts`, `systemSettings`, `auditLogs`, `apiUsage`
- **Learning Engine**: `learningPaths`, `curriculumModules`, `lessons`, `lessonProgress`, `skillMastery`
- **Execution & Assessment**: `dailyPlans`, `assignments`, `submissions`, `codeReviews`, `examinations`, `examResults`, `focusSessions`
- **Accountability & Messaging**: `reminders`, `notificationJobs`, `processedTelegramUpdates`, `dailyReports`, `weeklyReports`
- **AI Orchestration & Memory**: `conversations`, `messages`, `aiMemories`, `agentConfigurations`, `agentExecutions`, `motivationHistory`
- **Portfolio & Career**: `githubConnections`, `githubProjects`, `githubActivity`, `projectMilestones`, `projectIdeas`, `jobVacancies`

## Key Invariants
- `assignments.status` follows `PENDING → IN_PROGRESS → SUBMITTED → REVIEWING → PASSED | NEEDS_REVISION` via Firestore transactions.
- Once an assignment reaches `PASSED`, further client updates are blocked by Firestore Security Rules.
- `submissions`, `codeReviews`, `examResults`, `githubActivity`, `messages`, `agentExecutions`, `motivationHistory`, `auditLogs`, and `processedTelegramUpdates` are immutable after creation (`allow update: if false`).
- `users/{userId}.role` and `createdAt` are immutable after creation.
