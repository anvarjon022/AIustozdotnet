import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  AGENT_REGISTRY,
  getFastModel,
  getGeminiClient,
  getReasoningModel,
  PROFESSOR_CONSTITUTION,
  runCareerAudit,
  runFeynmanEvaluation,
  runMockInterviewStep,
  runOrchestratedAgents,
  runStructuredCodeReview,
} from './server/agents.ts';
import { computeLineDiff, MASTERY_THRESHOLD_PERCENT } from './server/pedagogy.ts';
import {
  ensureRuntimeSecrets,
  getAutoBootStatus,
  startInternalSchedulerDaemon,
  tryAutoRegisterTelegram,
} from './server/autoboot.ts';
import {
  getTelegramBotToken,
  getTelegramWebhookSecret,
  handleTelegramUpdate,
  registerTelegramWebhook,
  removeTelegramWebhook,
  sendTelegramMessage,
  TELEGRAM_COMMANDS_UZ,
  testTelegramConnection,
  verifyWebhookSecretHeader,
  type TelegramUpdate,
} from './server/telegram.ts';
import {
  detectAppBaseUrl,
  fetchGithubPortfolioSummary,
  formatAsiaTashkentNow,
  getAsiaTashkentTimeHHMM,
  isCustomJobProviderConfigured,
  isSandboxConfigured,
  runExternalSandboxIfConfigured,
  searchRealJobVacancies,
} from './server/integrations.ts';
import {
  createRateLimiter,
  getFirebaseProjectId,
  redactSecrets,
  requireFirebaseAuth,
  requireSchedulerAuth,
  securityHeadersMiddleware,
  type AuthedRequest,
} from './server/security.ts';
import {
  CareerAuditRequestSchema,
  CodeReviewRequestSchema,
  FeynmanRequestSchema,
  GithubSyncSchema,
  InterviewStepRequestSchema,
  JobSearchSchema,
  OrchestrateRequestSchema,
  TelegramSendSchema,
} from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Auto-generate internal cryptographic secrets if omitted from environment
ensureRuntimeSecrets();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '512kb' }));

const apiLimiter = createRateLimiter(60, 60_000);
const aiLimiter = createRateLimiter(25, 60_000);
const webhookLimiter = createRateLimiter(30, 60_000);
const schedulerLimiter = createRateLimiter(15, 60_000);

const ALLOWED_TEST_SERVICES = new Set([
  'gemini',
  'telegram',
  'github',
  'jobs',
  'scheduler',
  'sandbox',
]);

// Public health endpoint (zero secrets exposed)
app.get('/api/health', (req, res) => {
  const detected = detectAppBaseUrl({
    forwardedProto: req.headers['x-forwarded-proto'],
    forwardedHost: req.headers['x-forwarded-host'],
    host: req.headers.host,
    protocol: req.protocol,
  });
  if (detected.url.startsWith('https://')) {
    tryAutoRegisterTelegram(detected.url);
  }
  const autoBoot = getAutoBootStatus();
  res.json({
    ok: true,
    service: 'axon-mentor-ai',
    timestamp: new Date().toISOString(),
    timezone: 'Asia/Tashkent',
    localTime: formatAsiaTashkentNow(),
    hhmm: getAsiaTashkentTimeHHMM(),
    baseUrl: detected.url,
    baseUrlSource: detected.source,
    autoBoot: {
      schedulerDaemonActive: autoBoot.schedulerDaemonActive,
      webhookAutoRegistered: autoBoot.webhookAutoRegistered,
      commandsSynced: autoBoot.commandsSynced,
    },
  });
});

// Integration status matrix (reports configured booleans only, never secret values)
app.get('/api/integrations/status', apiLimiter, requireFirebaseAuth, (req, res) => {
  const dailyBudget = Number(process.env.DAILY_TOKEN_BUDGET || '250000') || 250000;
  const detected = detectAppBaseUrl({
    forwardedProto: req.headers['x-forwarded-proto'],
    forwardedHost: req.headers['x-forwarded-host'],
    host: req.headers.host,
    protocol: req.protocol,
  });
  const sandboxReady = isSandboxConfigured();
  const customJobsReady = isCustomJobProviderConfigured();

  res.json({
    appBaseUrl: {
      detectedUrl: detected.url,
      source: detected.source,
      isHttps: detected.url.startsWith('https://'),
      optionalInDev: true,
    },
    gemini: {
      configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      fastModel: getFastModel(),
      reasoningModel: getReasoningModel(),
      dailyTokenBudget: dailyBudget,
      priority: 'core',
    },
    telegram: {
      configured: Boolean(getTelegramBotToken()),
      webhookSecretConfigured: Boolean(getTelegramWebhookSecret()),
      ownerAllowlistConfigured: Boolean((process.env.OWNER_TELEGRAM_ID || '').trim()),
      commandsCount: Object.keys(TELEGRAM_COMMANDS_UZ).length,
      priority: 'core',
    },
    firebase: {
      configured: true,
      projectId: getFirebaseProjectId(),
      mode: 'client_sdk_and_jwt_verifier',
      priority: 'core',
    },
    github: {
      configured: true,
      hasToken: Boolean((process.env.GITHUB_TOKEN || '').trim()),
      username: process.env.GITHUB_USERNAME || 'anvarjon022',
      permissionMode: 'read_only',
      priority: 'core',
    },
    scheduler: {
      configured: Boolean((process.env.SCHEDULER_AUTH_TOKEN || '').trim()),
      timezone: 'Asia/Tashkent',
      priority: 'core',
    },
    sandbox: {
      configured: sandboxReady,
      optional: true,
      status: sandboxReady ? 'configured' : 'disabled_optional',
      analysisMode: sandboxReady ? 'isolated_sandbox' : 'static_ai',
    },
    jobs: {
      configured: true,
      optionalCustomProvider: true,
      customProviderConfigured: customJobsReady,
      publicSource: 'Remotive Public API',
      status: customJobsReady ? 'custom_and_public' : 'public_only',
    },
    autoBoot: getAutoBootStatus(),
  });
});

// Test live connectivity for individual integrations
app.post('/api/integrations/test/:service', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const service = String(req.params.service || '');
  if (!ALLOWED_TEST_SERVICES.has(service)) {
    res.status(400).json({ ok: false, message: 'Unknown integration service.' });
    return;
  }
  const started = Date.now();
  try {
    if (service === 'gemini') {
      const client = getGeminiClient();
      if (!client) {
        res.json({ ok: false, service, latencyMs: 0, message: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
        return;
      }
      const response = await client.interactions.create({
        model: getFastModel(),
        input: 'Reply with OK only.',
        store: false,
      });
      res.json({
        ok: Boolean(response.output_text),
        service,
        model: getFastModel(),
        latencyMs: Date.now() - started,
        message: 'Gemini API responded successfully.',
      });
      return;
    }

    if (service === 'telegram') {
      const result = await testTelegramConnection();
      res.json({ ...result, service, latencyMs: Date.now() - started });
      return;
    }

    if (service === 'github') {
      const username = process.env.GITHUB_USERNAME || 'anvarjon022';
      const data = await fetchGithubPortfolioSummary(username);
      res.json({
        ok: true,
        service,
        latencyMs: Date.now() - started,
        message: `Connected read-only to github.com/${data.profile.login} (${data.profile.publicRepos} public repos).`,
      });
      return;
    }

    if (service === 'jobs') {
      const data = await searchRealJobVacancies('dotnet', 'All');
      res.json({
        ok: true,
        service,
        latencyMs: Date.now() - started,
        message: `Retrieved ${data.jobs.length} live listing(s) from ${data.sourcesChecked.join(', ')}.`,
      });
      return;
    }

    if (service === 'scheduler') {
      const configured = Boolean((process.env.SCHEDULER_AUTH_TOKEN || '').trim());
      res.json({
        ok: configured,
        service,
        latencyMs: Date.now() - started,
        message: configured
          ? 'SCHEDULER_AUTH_TOKEN is configured. Ready for Cloud Scheduler or Ubuntu cron.'
          : 'SCHEDULER_AUTH_TOKEN is not set in server environment secrets.',
      });
      return;
    }

    if (service === 'sandbox') {
      const configured = Boolean((process.env.SANDBOX_RUNNER_URL || '').trim());
      res.json({
        ok: configured,
        service,
        latencyMs: Date.now() - started,
        message: configured
          ? 'Sandbox runner URL configured.'
          : 'No isolated execution sandbox configured. Code reviews clearly run in static AI mode.',
      });
      return;
    }

    res.status(400).json({ ok: false, message: 'Unknown integration service.' });
  } catch (err) {
    res.json({
      ok: false,
      service,
      latencyMs: Date.now() - started,
      message: redactSecrets(err instanceof Error ? err.message : String(err)),
    });
  }
});

// List the 12 specialized AI agents + 13-rule Professor Constitution
app.get('/api/agents', apiLimiter, requireFirebaseAuth, (_req, res) => {
  res.json({
    fastModel: getFastModel(),
    reasoningModel: getReasoningModel(),
    masteryThreshold: MASTERY_THRESHOLD_PERCENT,
    constitution: PROFESSOR_CONSTITUTION,
    agents: AGENT_REGISTRY,
  });
});

// AI Orchestrator endpoint (routes to 1–2 necessary agents with Socratic pedagogy + optional auto-memory)
app.post('/api/ai/orchestrate', aiLimiter, requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const parsed = OrchestrateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload.', issues: parsed.error.issues });
    return;
  }
  try {
    const result = await runOrchestratedAgents(parsed.data);
    res.json(result);
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : String(err));
    const status = message.includes('not configured') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// AI Static Code Review (with Hint-first Socratic mode, Final Before/After Diff, and optional sandbox)
app.post('/api/ai/review', aiLimiter, requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const parsed = CodeReviewRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid code review payload.', issues: parsed.error.issues });
    return;
  }
  try {
    const sandboxOutput = await runExternalSandboxIfConfigured(parsed.data.code);
    const review = await runStructuredCodeReview({
      code: parsed.data.code,
      language: parsed.data.language,
      assignmentTitle: parsed.data.assignmentTitle,
      assignmentPrompt: parsed.data.assignmentPrompt,
      sandboxOutput: sandboxOutput || undefined,
      reviewMode: parsed.data.reviewMode,
      attemptNumber: parsed.data.attemptNumber,
    });
    const diff =
      review.reviewMode === 'final' && review.improvedCode.trim().length > 0
        ? computeLineDiff(parsed.data.code, review.improvedCode)
        : [];
    res.json({ ...review, diff });
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : String(err));
    const status = message.includes('not configured') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// Feynman Technique explain-back evaluator (85% mastery threshold)
app.post('/api/pedagogy/feynman', aiLimiter, requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const parsed = FeynmanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Feynman payload.', issues: parsed.error.issues });
    return;
  }
  try {
    const result = await runFeynmanEvaluation(parsed.data);
    res.json(result);
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : String(err));
    const status = message.includes('not configured') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// Adaptive Mock Interview stepper (5-question rubric session)
app.post('/api/pedagogy/interview/step', aiLimiter, requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const parsed = InterviewStepRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mock interview payload.', issues: parsed.error.issues });
    return;
  }
  try {
    const result = await runMockInterviewStep(parsed.data);
    res.json(result);
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : String(err));
    const status = message.includes('not configured') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// ATS CV / Job Match and GitHub README Auditor
app.post('/api/career/audit', aiLimiter, requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const parsed = CareerAuditRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid career audit payload.', issues: parsed.error.issues });
    return;
  }
  try {
    const result = await runCareerAudit(parsed.data);
    res.json(result);
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : String(err));
    const status = message.includes('not configured') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// Telegram webhook (verified via secret token header + owner allowlist)
app.post('/api/telegram/webhook', webhookLimiter, async (req, res) => {
  const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
  const headerStr = Array.isArray(secretHeader) ? secretHeader[0] : secretHeader;
  if (!verifyWebhookSecretHeader(headerStr)) {
    res.status(401).json({ error: 'Invalid webhook secret token.' });
    return;
  }
  const update = req.body as TelegramUpdate;
  if (!update || typeof update.update_id !== 'number') {
    res.status(400).json({ error: 'Invalid Telegram update object.' });
    return;
  }
  // Respond 200 promptly after handling (bounded retries inside telegram service)
  try {
    const outcome = await handleTelegramUpdate(update);
    res.json({ ok: true, ...outcome });
  } catch (err) {
    console.error('Telegram webhook error:', redactSecrets(err instanceof Error ? err.message : String(err)));
    res.status(500).json({ ok: false, error: 'Webhook processing error.' });
  }
});

// Live Telegram bot diagnostics (no secrets exposed)
app.get('/api/telegram/info', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const detected = detectAppBaseUrl({
    forwardedProto: req.headers['x-forwarded-proto'],
    forwardedHost: req.headers['x-forwarded-host'],
    host: req.headers.host,
    protocol: req.protocol,
  });
  const diag = await testTelegramConnection();
  res.json({
    ...diag,
    detectedBaseUrl: detected.url,
    detectedBaseUrlSource: detected.source,
    expectedWebhookUrl: `${detected.url}/api/telegram/webhook`,
  });
});

// Register Telegram webhook from the dashboard (auto-detects base URL when omitted)
app.post('/api/telegram/register-webhook', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const detected = detectAppBaseUrl({
    forwardedProto: req.headers['x-forwarded-proto'],
    forwardedHost: req.headers['x-forwarded-host'],
    host: req.headers.host,
    protocol: req.protocol,
  });
  const baseUrl = String(req.body?.baseUrl || detected.url).trim();
  if (!baseUrl.startsWith('https://')) {
    res.status(400).json({
      ok: false,
      error: `Telegram requires an HTTPS webhook URL. Detected '${baseUrl}'. Provide an https:// URL or deploy with HTTPS.`,
    });
    return;
  }
  const result = await registerTelegramWebhook(baseUrl);
  res.status(result.ok ? 200 : 400).json(result);
});

// Remove Telegram webhook gracefully
app.post('/api/telegram/delete-webhook', apiLimiter, requireFirebaseAuth, async (_req, res) => {
  const result = await removeTelegramWebhook();
  res.status(result.ok ? 200 : 400).json(result);
});

// Generate and send a real contextual Uzbek daily briefing via Gemini + Telegram
app.post('/api/telegram/send-briefing', aiLimiter, requireFirebaseAuth, async (req, res) => {
  const ownerChatId = (process.env.OWNER_TELEGRAM_ID || '').split(',')[0].trim();
  if (!ownerChatId || !getTelegramBotToken()) {
    res.status(503).json({
      error: 'Telegram is not fully configured yet (requires TELEGRAM_BOT_TOKEN and OWNER_TELEGRAM_ID).',
    });
    return;
  }
  try {
    const context = String(req.body?.context || 'Bugungi reja: 21 kunlik C#/.NET dasturi davom etmoqda.').slice(0, 1500);
    const aiRes = await runOrchestratedAgents({
      message: `Toshkent vaqti (${formatAsiaTashkentNow()}) bo'yicha qisqa, amaliy va ruhlantiruvchi ertalabki o'zbekcha brifing tuzing. Progress konteksti: ${context}`,
      preferredAgent: 'discipline_coach',
      channel: 'telegram',
      language: 'uz',
    });
    await sendTelegramMessage(ownerChatId, aiRes.reply);
    res.json({
      ok: true,
      message: aiRes.reply,
      model: aiRes.model,
      estimatedTokens: aiRes.estimatedTokens,
    });
  } catch (err) {
    res.status(502).json({ error: redactSecrets(err instanceof Error ? err.message : String(err)) });
  }
});

// Send a manual message to the configured owner Telegram chat
app.post('/api/telegram/send', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const parsed = TelegramSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Telegram message payload.' });
    return;
  }
  const ownerChatId = (process.env.OWNER_TELEGRAM_ID || '').split(',')[0].trim();
  if (!ownerChatId) {
    res.status(503).json({ error: 'OWNER_TELEGRAM_ID is not configured in server secrets.' });
    return;
  }
  try {
    await sendTelegramMessage(ownerChatId, parsed.data.message, {
      parseMode: parsed.data.parseMode,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: redactSecrets(err instanceof Error ? err.message : String(err)) });
  }
});

// GitHub read-only portfolio sync
app.get('/api/github/portfolio', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const parsed = GithubSyncSchema.safeParse({ username: req.query.username || process.env.GITHUB_USERNAME || 'anvarjon022' });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid GitHub username.' });
    return;
  }
  try {
    const data = await fetchGithubPortfolioSummary(parsed.data.username);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: redactSecrets(err instanceof Error ? err.message : String(err)) });
  }
});

// Live developer job vacancies (never fabricated)
app.get('/api/jobs/search', apiLimiter, requireFirebaseAuth, async (req, res) => {
  const parsed = JobSearchSchema.safeParse({
    query: req.query.q ? String(req.query.q) : 'backend',
    location: req.query.location ? String(req.query.location) : 'All',
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid job search parameters.' });
    return;
  }
  const data = await searchRealJobVacancies(parsed.data.query, parsed.data.location);
  res.json(data);
});

// Scheduler execution endpoint for Cloud Scheduler / Ubuntu Cron
app.post('/api/scheduler/run', schedulerLimiter, requireSchedulerAuth, async (_req, res) => {
  const hhmm = getAsiaTashkentTimeHHMM();
  const ownerChatId = (process.env.OWNER_TELEGRAM_ID || '').split(',')[0].trim();
  let telegramNotified = false;

  if (ownerChatId && getTelegramBotToken()) {
    try {
      await sendTelegramMessage(
        ownerChatId,
        `AXON Mentor AI (${hhmm}, Asia/Tashkent): Kunlik rejangizni tekshirish vaqti keldi. /today buyrug'ini yuboring.`,
      );
      telegramNotified = true;
    } catch (err) {
      console.error('Scheduler Telegram notify error:', redactSecrets(err instanceof Error ? err.message : String(err)));
    }
  }

  res.json({
    ok: true,
    executedAt: new Date().toISOString(),
    tashkentTime: hhmm,
    telegramNotified,
  });
});

// Global JSON / error handler preventing stack trace leaks
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (
    err &&
    typeof err === 'object' &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.parse.failed'
  ) {
    res.status(400).json({ error: 'Invalid JSON payload.' });
    return;
  }
  if (
    err &&
    typeof err === 'object' &&
    'status' in err &&
    (err as { status?: number }).status === 413
  ) {
    res.status(413).json({ error: 'Payload too large.' });
    return;
  }
  console.error('Unhandled server error:', redactSecrets(err instanceof Error ? err.message : String(err)));
  res.status(500).json({ error: 'Internal server error.' });
});

// Serve Vite in dev mode or static build in production
async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';
  const distCandidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    __dirname,
  ];
  const distPath = distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

  if (!isProd || !distPath) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AXON Mentor AI server listening on port ${port}`);
    startInternalSchedulerDaemon();
    tryAutoRegisterTelegram();
  });
}

startServer().catch((err) => {
  console.error('Failed to start AXON Mentor AI server:', err);
  process.exit(1);
});
