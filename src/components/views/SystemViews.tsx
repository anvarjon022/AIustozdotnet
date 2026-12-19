import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../../lib/api';
import { testFirestoreConnection } from '../../lib/firebase';
import {
  createOwnerDoc,
  savePreferences,
  writeAuditLog,
  type WorkspaceSnapshot,
} from '../../lib/firestoreStore';
import { COPY, type UILanguage } from '../../lib/i18n';

interface SysProps {
  ownerId: string;
  lang: UILanguage;
  snapshot: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onThemeChange: (t: 'dark' | 'light') => void;
  onLangChange: (l: UILanguage) => void;
}

export const NotificationsView: React.FC<SysProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [message, setMessage] = useState('AXON Mentor AI sinov xabari: tizim ishlayapti.');
  const [baseUrl, setBaseUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [diag, setDiag] = useState<{
    ok?: boolean;
    username?: string;
    webhookConfigured?: boolean;
    webhookUrl?: string;
    pendingUpdateCount?: number;
    lastErrorMessage?: string;
    detectedBaseUrl?: string;
    detectedBaseUrlSource?: string;
    error?: string;
  } | null>(null);

  const loadDiagnostics = async () => {
    try {
      const info = await apiFetch<any>('/api/telegram/info');
      setDiag(info);
      if (info.detectedBaseUrl) {
        setBaseUrl((cur) => cur || info.detectedBaseUrl);
      }
    } catch {
      // Quietly handle when auth or network is unavailable
    }
  };

  useEffect(() => {
    loadDiagnostics();
  }, []);

  const sendTest = async () => {
    setSending(true);
    try {
      await apiFetch('/api/telegram/send', {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      await createOwnerDoc('notificationJobs', ownerId, `${ownerId}_job_${Date.now()}`, {
        idempotencyKey: `manual-${Date.now()}`,
        channel: 'telegram',
        message: message.slice(0, 4000),
        status: 'SENT',
        retries: 0,
      });
      await writeAuditLog(ownerId, 'TELEGRAM_TEST_SENT', 'Manual owner notification dispatched');
      await onRefresh();
      onToast(lang === 'uz' ? 'Telegram xabari yuborildi!' : 'Telegram message sent!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const sendAiBriefing = async () => {
    setSending(true);
    try {
      const mastered = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;
      const passed = snapshot.assignments.filter((a) => a.status === 'PASSED').length;
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/telegram/send-briefing', {
        method: 'POST',
        body: JSON.stringify({
          context: `Mastered lessons: ${mastered}/21, Passed assignments: ${passed}, Active portfolio projects: ${snapshot.githubProjects.length}.`,
        }),
      });
      await createOwnerDoc('notificationJobs', ownerId, `${ownerId}_brief_${Date.now()}`, {
        idempotencyKey: `brief-${Date.now()}`,
        channel: 'telegram',
        message: res.message.slice(0, 4000),
        status: 'SENT',
        retries: 0,
      });
      await onRefresh();
      onToast(lang === 'uz' ? 'AI brifing Telegramga yuborildi!' : 'AI Uzbek briefing sent to Telegram!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const registerWebhook = async () => {
    setSending(true);
    try {
      const res = await apiFetch<{ ok: boolean; webhookUrl?: string; error?: string }>(
        '/api/telegram/register-webhook',
        {
          method: 'POST',
          body: JSON.stringify({ baseUrl: baseUrl || undefined }),
        },
      );
      if (!res.ok) throw new Error(res.error || 'Webhook registration failed');
      await writeAuditLog(ownerId, 'TELEGRAM_WEBHOOK_REGISTERED', res.webhookUrl || 'registered');
      await loadDiagnostics();
      onToast(`Webhook registered: ${res.webhookUrl}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const deleteWebhook = async () => {
    setSending(true);
    try {
      await apiFetch('/api/telegram/delete-webhook', { method: 'POST' });
      await writeAuditLog(ownerId, 'TELEGRAM_WEBHOOK_REMOVED', 'Removed webhook via dashboard');
      await loadDiagnostics();
      onToast(lang === 'uz' ? 'Webhook o\'chirildi.' : 'Webhook removed.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Bildirishnomalar va Telegram Bot' : 'Notifications & Telegram Bot'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'Xabarlar doim tabiiy o\'zbek tilida yuboriladi.'
              : 'Real Telegram Bot API webhook controls with auto-detected base URL and owner allowlist.'}
          </p>
        </div>
        <button
          onClick={loadDiagnostics}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          {COPY[lang].refresh}
        </button>
      </div>

      {diag && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Bot Status</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {diag.ok ? `@${diag.username}` : 'Not Connected'}
            </div>
            {diag.error && <div className="text-amber-600 dark:text-amber-400">{diag.error}</div>}
          </div>
          <div className="space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Webhook State</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {diag.webhookConfigured ? `Active · ${diag.pendingUpdateCount ?? 0} pending` : 'Unregistered'}
            </div>
            {diag.lastErrorMessage && (
              <div className="text-amber-600 dark:text-amber-400 truncate">{diag.lastErrorMessage}</div>
            )}
          </div>
          <div className="space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Auto-Detected Base URL</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
              {diag.detectedBaseUrl || '—'}
            </div>
            <div className="text-slate-400">Source: {diag.detectedBaseUrlSource || '—'}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Sinov xabari va AI brifing' : 'Send Message or AI Briefing'}
          </h3>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              onClick={sendTest}
              disabled={sending || !message.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {sending ? '...' : (lang === 'uz' ? 'Telegramga yuborish' : 'Send Test Message')}
            </button>
            <button
              onClick={sendAiBriefing}
              disabled={sending}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {lang === 'uz' ? 'AI brifing yuborish' : 'Send AI Briefing (UZ)'}
            </button>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Webhookni ulash' : 'Register Telegram Webhook'}
          </h3>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={diag?.detectedBaseUrl || 'Auto-detected from server'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm font-mono"
          />
          <div className="flex flex-wrap gap-2">
            <button
              onClick={registerWebhook}
              disabled={sending}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {lang === 'uz' ? 'Webhookni ro\'yxatdan o\'tkazish' : 'Register Webhook'}
            </button>
            {diag?.webhookConfigured && (
              <button
                onClick={deleteWebhook}
                disabled={sending}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-500 disabled:opacity-50"
              >
                {lang === 'uz' ? 'Webhookni o\'chirish' : 'Remove Webhook'}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <code className="font-mono">APP_BASE_URL</code> is optional and auto-detected automatically. Required secrets: <code className="font-mono">TELEGRAM_BOT_TOKEN</code>, <code className="font-mono">TELEGRAM_WEBHOOK_SECRET</code>, <code className="font-mono">OWNER_TELEGRAM_ID</code>.
          </p>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        <div className="px-5 py-3 text-xs font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Xabarlar tarixi' : 'Delivery Log'}
        </div>
        {snapshot.notificationJobs.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">{COPY[lang].noData}</div>
        ) : (
          snapshot.notificationJobs.map((j) => (
            <div key={j.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
              <span className="text-slate-800 dark:text-slate-200 truncate">{j.message}</span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                {j.channel} · {j.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const IntegrationsView: React.FC<SysProps> = ({ ownerId, lang, onToast }) => {
  const [status, setStatus] = useState<any>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; latencyMs: number }>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [customBaseUrlPref, setCustomBaseUrlPref] = useState('');
  const [savingPref, setSavingPref] = useState(false);

  const loadStatus = () => {
    apiFetch<any>('/api/integrations/status')
      .then((res) => {
        setStatus(res);
        if (res?.appBaseUrl?.detectedUrl) {
          setCustomBaseUrlPref((cur) => cur || res.appBaseUrl.detectedUrl);
        }
      })
      .catch((err) => onToast(err instanceof Error ? err.message : String(err), 'error'));
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const runTest = async (service: string) => {
    setTesting(service);
    try {
      const res = await apiFetch<any>(`/api/integrations/test/${service}`, { method: 'POST' });
      setTestResults((prev) => ({
        ...prev,
        [service]: { ok: Boolean(res.ok), message: res.message || res.error || '', latencyMs: res.latencyMs || 0 },
      }));
      onToast(
        `${service}: ${res.ok ? 'Connected' : service === 'sandbox' ? 'Optional / Static AI mode' : 'Check configuration'}`,
        res.ok ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setTesting(null);
    }
  };

  const saveBaseUrlPreference = async () => {
    if (!customBaseUrlPref.trim().startsWith('http')) {
      onToast('Enter a valid http:// or https:// URL.', 'error');
      return;
    }
    setSavingPref(true);
    try {
      await createOwnerDoc('systemSettings', ownerId, `${ownerId}_app_base_url`, {
        key: 'APP_BASE_URL_OVERRIDE',
        value: customBaseUrlPref.trim().replace(/\/+$/, ''),
      });
      await writeAuditLog(ownerId, 'INTEGRATION_PREF_SAVED', `Saved preferred base URL: ${customBaseUrlPref.trim()}`);
      onToast(lang === 'uz' ? 'Asosiy URL saqlandi.' : 'Preferred base URL saved to Firestore.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSavingPref(false);
    }
  };

  const coreRows = [
    {
      key: 'gemini',
      name: 'Google Gemini API',
      stateLabel: status?.gemini?.configured ? 'Active' : 'Missing Key',
      stateTone: status?.gemini?.configured ? 'ok' : 'warn',
      meta: status?.gemini
        ? `Fast: ${status.gemini.fastModel} · Reasoning: ${status.gemini.reasoningModel} · Budget ${Number(status.gemini.dailyTokenBudget).toLocaleString()}/day`
        : '',
      envVars: 'GEMINI_API_KEY, GEMINI_FAST_MODEL (gemini-helium), GEMINI_REASONING_MODEL (gemini-helium)',
    },
    {
      key: 'firebase',
      name: 'Firebase Auth & Cloud Firestore',
      stateLabel: 'Active',
      stateTone: 'ok',
      meta: status?.firebase ? `Project: ${status.firebase.projectId}` : '',
      envVars: 'firebase-applet-config.json, FIREBASE_PROJECT_ID',
    },
    {
      key: 'telegram',
      name: 'Telegram Bot API',
      stateLabel: status?.telegram?.configured ? 'Active' : 'Pending Token',
      stateTone: status?.telegram?.configured ? 'ok' : 'warn',
      meta: status?.telegram
        ? `${status.telegram.commandsCount} Uzbek commands · Allowlist: ${status.telegram.ownerAllowlistConfigured ? 'set' : 'not set'}`
        : '',
      envVars: 'TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, OWNER_TELEGRAM_ID',
    },
    {
      key: 'github',
      name: 'GitHub REST API',
      stateLabel: 'Active (Read-Only)',
      stateTone: 'ok',
      meta: status?.github
        ? `@${status.github.username} · token: ${status.github.hasToken ? 'set (higher rate limit)' : 'public API (optional token)'}`
        : '',
      envVars: 'GITHUB_USERNAME, GITHUB_TOKEN (optional)',
    },
    {
      key: 'scheduler',
      name: 'Cloud Scheduler / Cron',
      stateLabel: status?.scheduler?.configured ? 'Active' : 'Pending Token',
      stateTone: status?.scheduler?.configured ? 'ok' : 'warn',
      meta: 'Asia/Tashkent · POST /api/scheduler/run',
      envVars: 'SCHEDULER_AUTH_TOKEN',
    },
  ];

  const optionalRows = [
    {
      key: 'jobs',
      name: 'Custom Job Search Provider',
      stateLabel: status?.jobs?.customProviderConfigured ? 'Custom + Public' : 'Optional · Public Fallback',
      stateTone: 'muted',
      meta: 'Remotive Public API runs with zero API keys. Add a custom provider later for local Tashkent/Fergana feeds.',
      envVars: 'JOB_SEARCH_API_URL, JOB_SEARCH_API_KEY (optional)',
    },
    {
      key: 'sandbox',
      name: 'Isolated Code Execution Sandbox',
      stateLabel: status?.sandbox?.configured ? 'Connected' : 'Optional · Disabled',
      stateTone: 'muted',
      meta: status?.sandbox?.configured
        ? 'Connected to isolated external runner.'
        : 'Gracefully disabled during development. Code reviews clearly run in Static AI Analysis mode.',
      envVars: 'SANDBOX_RUNNER_URL, SANDBOX_RUNNER_TOKEN (optional)',
    },
  ];

  const renderRow = (r: {
    key: string;
    name: string;
    stateLabel: string;
    stateTone: string;
    meta: string;
    envVars: string;
  }) => {
    const test = testResults[r.key];
    const toneClass =
      r.stateTone === 'ok'
        ? 'text-emerald-600 dark:text-emerald-400'
        : r.stateTone === 'warn'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-slate-500 dark:text-slate-400';

    return (
      <div key={r.key} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
            <span className={`text-xs font-medium ${toneClass}`}>{r.stateLabel}</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.meta}</div>
          <div className="text-[11px] font-mono text-slate-400">Env: {r.envVars}</div>
          {test && (
            <div className={`text-xs pt-1 ${test.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
              {test.message} ({test.latencyMs}ms)
            </div>
          )}
        </div>
        {r.key !== 'firebase' && (
          <button
            onClick={() => runTest(r.key)}
            disabled={testing === r.key}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {testing === r.key ? '...' : COPY[lang].testConnection}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'API Integratsiyalar markazi' : 'API Integration Center'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'Maxfiy kalitlar faqat server muhitida saqlanadi. Ixtiyoriy xizmatlar kalitsiz ham xavfsiz o\'chirib qo\'yiladi.'
              : 'Private tokens stay server-side only. Optional integrations disable gracefully during development.'}
          </p>
        </div>
        <button
          onClick={loadStatus}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          {COPY[lang].refresh}
        </button>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Asosiy integratsiyalar' : 'Core Integrations'}
        </h3>
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {coreRows.map(renderRow)}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Ixtiyoriy xizmatlar va avtomatik URL' : 'Optional During Development'}
        </h3>
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Application Base URL</span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Auto-detected ({status?.appBaseUrl?.source || 'pending'})
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <code className="font-mono">APP_BASE_URL</code> is optional during development. Detected URL:{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">{status?.appBaseUrl?.detectedUrl || '—'}</code>
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={customBaseUrlPref}
                onChange={(e) => setCustomBaseUrlPref(e.target.value)}
                placeholder="https://your-domain.example.com"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-xs font-mono"
              />
              <button
                onClick={saveBaseUrlPreference}
                disabled={savingPref}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {savingPref ? '...' : (lang === 'uz' ? 'URL ni saqlash' : 'Save Preference')}
              </button>
            </div>
          </div>
          {optionalRows.map(renderRow)}
        </div>
      </div>
    </div>
  );
};

export const ApiUsageView: React.FC<SysProps> = ({ lang, snapshot }) => {
  const byDate: Record<string, { dateKey: string; tokens: number; requests: number }> = {};
  for (const row of snapshot.apiUsage) {
    const dk = row.dateKey || 'unknown';
    if (!byDate[dk]) byDate[dk] = { dateKey: dk, tokens: 0, requests: 0 };
    byDate[dk].tokens += Number(row.estimatedTokens) || 0;
    byDate[dk].requests += Number(row.requests) || 0;
  }
  const chartData = Object.values(byDate).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const totalReq = chartData.reduce((s, x) => s + x.requests, 0);
  const totalTok = chartData.reduce((s, x) => s + x.tokens, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'API sarfi va token budjeti' : 'API Usage & Token Budget'}
        </h2>
        <p className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Requests: {totalReq} · Estimated Tokens: {totalTok.toLocaleString()} · Daily Budget: {snapshot.preferences.dailyTokenBudget.toLocaleString()}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6">
        {chartData.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">{COPY[lang].noData}</div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="dateKey" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip contentStyle={{ backgroundColor: '#111827', borderColor: '#1E293B', fontSize: 12 }} />
                <Bar dataKey="tokens" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};

export const SystemHealthView: React.FC<SysProps> = ({ lang }) => {
  const [serverHealth, setServerHealth] = useState<any>(null);
  const [fsOk, setFsOk] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/health').then((r) => r.json()).then(setServerHealth).catch(() => setServerHealth({ ok: false }));
    testFirestoreConnection().then((r) => setFsOk(r.ok));
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
        {lang === 'uz' ? 'Tizim holati' : 'System Health'}
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500">Backend API</div>
          <div className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100">
            {serverHealth?.ok ? 'Healthy' : 'Checking...'}
          </div>
          <div className="text-xs font-mono text-slate-400">{serverHealth?.localTime || '—'}</div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500">Cloud Firestore</div>
          <div className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100">
            {fsOk === null ? 'Checking...' : fsOk ? 'Reachable' : 'Offline'}
          </div>
          <div className="text-xs font-mono text-slate-400">Enterprise Edition</div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500">Timezone</div>
          <div className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100">
            Asia/Tashkent
          </div>
          <div className="text-xs font-mono text-slate-400">UTC+05:00</div>
        </div>
      </div>
    </div>
  );
};

export const AuditLogsView: React.FC<SysProps> = ({ lang, snapshot }) => {
  const [filter, setFilter] = useState('');
  const filtered = snapshot.auditLogs.filter(
    (l) =>
      !filter.trim() ||
      String(l.action || '').toLowerCase().includes(filter.toLowerCase()) ||
      String(l.details || '').toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Audit jurnali' : 'Audit Logs'}
        </h2>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter action or details..."
          className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-1.5 text-sm"
        />
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">{COPY[lang].noData}</div>
        ) : (
          filtered.map((l) => (
            <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{l.action}</div>
                <div className="text-slate-500 dark:text-slate-400">{l.details}</div>
              </div>
              <span className="font-mono tabular-nums text-slate-400 shrink-0">
                {String(l.createdAt || '').slice(0, 19).replace('T', ' ')}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const SettingsView: React.FC<SysProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
  onThemeChange,
  onLangChange,
}) => {
  const [strictMode, setStrictMode] = useState(snapshot.preferences.strictMode);
  const [paused, setPaused] = useState(snapshot.preferences.paused);
  const [quietStart, setQuietStart] = useState(snapshot.preferences.quietHoursStart);
  const [quietEnd, setQuietEnd] = useState(snapshot.preferences.quietHoursEnd);
  const [budget, setBudget] = useState(snapshot.preferences.dailyTokenBudget);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await savePreferences(ownerId, {
        strictMode,
        paused,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
        dailyTokenBudget: Number(budget) || 250000,
      });
      await writeAuditLog(ownerId, 'SETTINGS_UPDATED', `strictMode=${strictMode}, paused=${paused}, quiet=${quietStart}-${quietEnd}`);
      await onRefresh();
      onToast(lang === 'uz' ? 'Sozlamalar saqlandi.' : 'Settings saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
        {lang === 'uz' ? 'Shaxsiy sozlamalar' : 'Settings'}
      </h2>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Interfeys tili' : 'Dashboard Language'}
            </div>
            <div className="text-xs text-slate-500">Telegram messages remain in natural Uzbek.</div>
          </div>
          <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5">
            {(['en', 'uz'] as const).map((l) => (
              <button
                key={l}
                onClick={() => onLangChange(l)}
                className={`px-3 py-1 text-xs font-medium rounded-md ${lang === l ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Ko\'rinish mavzusi' : 'Appearance Theme'}
            </div>
          </div>
          <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5">
            {(['dark', 'light'] as const).map((t) => (
              <button
                key={t}
                onClick={() => onThemeChange(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md ${snapshot.preferences.theme === t ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
              >
                {t === 'dark' ? COPY[lang].dark : COPY[lang].light}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Qat\'iy intizom rejimi' : 'Strict Accountability Mode'}
            </div>
            <div className="text-xs text-slate-500">Enforce deadlines, prerequisite checks, and recovery plans.</div>
          </div>
          <input type="checkbox" checked={strictMode} onChange={(e) => setStrictMode(e.target.checked)} className="w-4 h-4 accent-blue-600" />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Bildirishnomalarni pauza qilish' : 'Pause Notifications'}
            </div>
          </div>
          <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} className="w-4 h-4 accent-blue-600" />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500">Quiet hours start</label>
            <input type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm font-mono" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500">Quiet hours end</label>
            <input type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm font-mono" />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-500">Daily token budget</label>
          <input type="number" value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm font-mono tabular-nums" />
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? '...' : COPY[lang].save}
        </button>
      </div>
    </div>
  );
};
