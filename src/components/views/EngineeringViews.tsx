import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { safeExternalUrl } from '../../lib/crypto';
import {
  addMemoryEntry,
  applyAutoMemoryUpdates,
  createOwnerDoc,
  deleteOwnerDoc,
  recordApiUsageAndExecution,
  recordDailyActivity,
  updateOwnerDoc,
  writeAuditLog,
  type WorkspaceSnapshot,
} from '../../lib/firestoreStore';
import { CareerAuditorPanel } from './PedagogyViews';
import { COPY, type UILanguage } from '../../lib/i18n';

interface EngProps {
  ownerId: string;
  lang: UILanguage;
  snapshot: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const GithubPortfolioView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [username, setUsername] = useState('anvarjon022');
  const [syncing, setSyncing] = useState(false);
  const [liveData, setLiveData] = useState<any>(null);

  const syncGithub = async () => {
    setSyncing(true);
    try {
      const data = await apiFetch<any>(`/api/github/portfolio?username=${encodeURIComponent(username)}`);
      setLiveData(data);
      await recordApiUsageAndExecution({ ownerId, service: 'github' });
      await writeAuditLog(ownerId, 'GITHUB_SYNC', `Synced read-only profile ${data.profile.login} (${data.profile.publicRepos} repos)`);
      onToast(`Synced ${data.profile.login} (${data.repos.length} repos)`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSyncing(false);
    }
  };

  const toggleMilestone = async (m: any) => {
    try {
      await updateOwnerDoc('projectMilestones', m.id, { completed: !m.completed });
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'GitHub Portfoliysi' : 'GitHub Portfolio'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{COPY[lang].readOnlyGithub}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-40 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm font-mono"
          />
          <button
            onClick={syncGithub}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {lang === 'uz' ? 'Sinxronlash' : 'Sync Live'}
          </button>
        </div>
      </div>

      {liveData && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={liveData.profile.avatarUrl}
                alt={liveData.profile.login}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-800"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {liveData.profile.name || liveData.profile.login}
                </div>
                <a
                  href={safeExternalUrl(liveData.profile.htmlUrl) || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  @{liveData.profile.login}
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
            {liveData.profile.bio && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{liveData.profile.bio}</p>
            )}
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              {liveData.profile.publicRepos} repos · {liveData.profile.followers} followers · {liveData.events.length} events
            </div>
          </div>

          <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Haqiqiy repozitoriylar' : 'Synced Repositories'}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {liveData.repos.map((r: any) => (
                <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <a
                      href={safeExternalUrl(r.htmlUrl) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 truncate block"
                    >
                      {r.name}
                    </a>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {r.language || 'Unknown'} · {r.stargazersCount} stars · {r.openIssuesCount} issues
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {String(r.updatedAt).slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? '5 ta asosiy .NET portfolio loyiha rejasi' : 'Five Core .NET Portfolio Roadmaps'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot.githubProjects.map((proj) => {
            const milestones = snapshot.projectMilestones.filter((m) => m.projectId === proj.id);
            const done = milestones.filter((m) => m.completed).length;
            return (
              <div
                key={proj.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{proj.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{proj.description}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {done}/{milestones.length}
                  </span>
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {milestones.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => toggleMilestone(m)}
                      className="w-full text-left flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      {m.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className={m.completed ? 'line-through text-slate-400' : ''}>{m.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AgentsView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [registry, setRegistry] = useState<any[]>([]);
  const [fastModel, setFastModel] = useState('gemini-helium');
  const [reasoningModel, setReasoningModel] = useState('gemini-helium');
  const [constitution, setConstitution] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<string>('');
  const [hintLevel, setHintLevel] = useState<number>(0);
  const [autoMemory, setAutoMemory] = useState<boolean>(true);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [transcript, setTranscript] = useState<Array<{ role: 'user' | 'assistant'; text: string; meta?: string }>>([]);

  useEffect(() => {
    apiFetch<{ agents: any[]; fastModel: string; reasoningModel: string; constitution?: string }>('/api/agents')
      .then((res) => {
        setRegistry(res.agents || []);
        setFastModel(res.fastModel);
        setReasoningModel(res.reasoningModel);
        if (res.constitution) setConstitution(res.constitution);
      })
      .catch(() => undefined);
  }, []);

  const sendToOrchestrator = async () => {
    if (!prompt.trim()) return;
    const text = prompt.trim();
    setPrompt('');
    setTranscript((t) => [...t, { role: 'user', text }]);
    setBusy(true);
    try {
      const memories = [
        ...snapshot.misconceptions
          .filter((x) => x.status === 'ACTIVE')
          .slice(0, 4)
          .map((x) => `[misconception:${x.topic}] ${x.summary}`),
        ...snapshot.aiMemories.slice(0, 6).map((m) => `[${m.category}] ${m.content}`),
      ];
      const masteredDays = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;
      const estMastery = Math.round((masteredDays / 21) * 100);
      const res = await apiFetch<any>('/api/ai/orchestrate', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          preferredAgent: selectedAgent || undefined,
          language: lang,
          memoryContext: memories,
          masteryPercent: estMastery,
          hintLevel,
          strictMode: snapshot.preferences.strictMode,
          extractMemory: autoMemory,
        }),
      });
      setTranscript((t) => [
        ...t,
        {
          role: 'assistant',
          text: res.reply,
          meta: `${res.selectedAgents.map((a: any) => a.name).join(', ')} · Hint ${hintLevel}/3 · ${res.model} · ~${res.estimatedTokens} tok · ${res.latencyMs}ms`,
        },
      ]);
      if (autoMemory && res.memoryUpdates) {
        const saved = await applyAutoMemoryUpdates(ownerId, res.memoryUpdates, 'web', 'misconception');
        if (saved > 0) {
          onToast(
            lang === 'uz'
              ? `AI xotiraga ${saved} ta yozuv/karta avtomatik saqlandi.`
              : `Auto-saved ${saved} memory/flashcard item(s).`,
            'success',
          );
        }
      }
      await recordDailyActivity(ownerId, { activeScore: 1 });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: res.selectedAgents[0]?.key || 'master_mentor',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? '12 ta AI Agent va Orkestrator' : '12 Specialized AI Agents'}
          </h2>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Fast: {fastModel} · Reasoning: {reasoningModel} · Mastery gate: 85%
          </p>
        </div>
        {constitution && (
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#172032] whitespace-nowrap shrink-0"
          >
            {showRules
              ? lang === 'uz'
                ? '13 qoidani yopish'
                : 'Hide 13 Rules'
              : lang === 'uz'
                ? '13 ta Professor qoidasi'
                : '13 Professor Rules'}
          </button>
        )}
      </div>

      {showRules && constitution && (
        <pre className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
          {constitution}
        </pre>
      )}

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Jonli Sokratik Mentor Konsoli' : 'Live Socratic Orchestrator Console'}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-xs">
              {[0, 1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setHintLevel(lvl)}
                  className={`px-2 py-1 rounded-md font-mono whitespace-nowrap ${
                    hintLevel === lvl ? 'bg-blue-600 text-white' : 'text-slate-500'
                  }`}
                >
                  {lvl === 0 ? 'Socratic' : `H${lvl}`}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoMemory}
                onChange={(e) => setAutoMemory(e.target.checked)}
                className="rounded"
              />
              {lang === 'uz' ? 'Avto-xotira' : 'Auto-memory'}
            </label>
            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-3 py-1.5 text-xs"
            >
              <option value="">Auto-route (recommended)</option>
              {registry.map((a) => (
                <option key={a.key} value={a.key}>{lang === 'uz' ? a.nameUz : a.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="min-h-40 max-h-96 overflow-y-auto space-y-3 border border-slate-100 dark:border-slate-800 rounded-lg p-4 bg-slate-50 dark:bg-[#0B0F17]">
          {transcript.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === 'uz'
                ? 'C# savol, algoritm masalasi yoki kod yuboring — orkestrator mos agentni tanlaydi.'
                : 'Ask a C#, algorithm, architecture, or career question. Only the relevant 1–2 agents are invoked.'}
            </p>
          ) : (
            transcript.map((m, i) => (
              <div key={i} className={`space-y-1 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                <div
                  className={`inline-block max-w-2xl rounded-lg px-3.5 py-2 text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white text-left'
                      : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
                {m.meta && (
                  <div className="text-[11px] font-mono text-slate-400">{m.meta}</div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="flex gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendToOrchestrator()}
            placeholder={lang === 'uz' ? 'Savolingizni yozing...' : 'Message AXON Mentor AI...'}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm"
          />
          <button
            onClick={sendToOrchestrator}
            disabled={busy || !prompt.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {busy ? '...' : COPY[lang].send}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {registry.map((a) => (
          <div key={a.key} className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? a.nameUz : a.name}
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {a.modelTier}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? a.roleUz : a.role}
            </p>
            <div className="text-[11px] font-mono text-slate-400 pt-1">
              Tools: {(a.allowedTools || []).join(', ')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const MemoryView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [category, setCategory] = useState<'mistake' | 'gap' | 'achievement' | 'preference' | 'goal' | 'summary'>('mistake');
  const [content, setContent] = useState('');

  const add = async () => {
    if (!content.trim()) return;
    try {
      await addMemoryEntry(ownerId, category, content.trim(), 3);
      setContent('');
      await onRefresh();
      onToast(lang === 'uz' ? 'Xotiraga saqlandi.' : 'Memory saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteOwnerDoc('aiMemories', id);
      await onRefresh();
      onToast(lang === 'uz' ? 'O\'chirildi.' : 'Memory deleted.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Uzoq muddatli AI xotira' : 'AI Learning Memory'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'uz'
            ? 'Faqat dolzarb yozuvlar Gemini so\'rovlariga qo\'shiladi.'
            : 'Compressed context retrieved on demand instead of replaying entire chat histories.'}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 flex flex-col sm:flex-row gap-3">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as any)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm"
        >
          <option value="mistake">mistake</option>
          <option value="gap">gap</option>
          <option value="achievement">achievement</option>
          <option value="preference">preference</option>
          <option value="goal">goal</option>
          <option value="summary">summary</option>
        </select>
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={lang === 'uz' ? 'Masalan: TryParse o\'rniga Parse ishlatmaslik...' : 'e.g., Often forgets using statement for StreamReader...'}
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm"
        />
        <button
          onClick={add}
          disabled={!content.trim()}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {COPY[lang].add}
        </button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {snapshot.aiMemories.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">{COPY[lang].noData}</div>
        ) : (
          snapshot.aiMemories.map((m) => (
            <div key={m.id} className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{m.category}</div>
                <div className="text-sm text-slate-800 dark:text-slate-200">{m.content}</div>
              </div>
              <button
                onClick={() => remove(m.id)}
                className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                aria-label="Delete memory"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="space-y-3 pt-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Avtomatik aniqlangan xato va bo\'shliqlar' : 'Auto-Tracked Misconceptions'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'Code review, Feynman va AI suhbatlardan avtomatik ajratib olingan xatolar.'
              : 'Recurring mistakes extracted from code reviews, Feynman checks, and mentoring sessions.'}
          </p>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {snapshot.misconceptions.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              {lang === 'uz' ? 'Hozircha aniqlangan xato yo\'q.' : 'No tracked misconceptions yet.'}
            </div>
          ) : (
            snapshot.misconceptions.map((item) => {
              const resolved = item.status === 'RESOLVED';
              return (
                <div key={item.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>{item.topic || 'general'}</span>
                      <span>·</span>
                      <span>{item.severity || 'medium'}</span>
                      {item.occurrences ? (
                        <>
                          <span>·</span>
                          <span>×{item.occurrences}</span>
                        </>
                      ) : null}
                      {item.sourceChannel ? (
                        <>
                          <span>·</span>
                          <span>{item.sourceChannel}</span>
                        </>
                      ) : null}
                      <span>·</span>
                      <span className={resolved ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {resolved ? (lang === 'uz' ? 'YOPILGAN' : 'RESOLVED') : (lang === 'uz' ? 'FAOL' : 'ACTIVE')}
                      </span>
                    </div>
                    <div className={`text-sm ${resolved ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      {item.summary || item.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={async () => {
                        try {
                          await updateOwnerDoc('misconceptions', item.id, {
                            status: resolved ? 'ACTIVE' : 'RESOLVED',
                          });
                          await onRefresh();
                          onToast(
                            lang === 'uz'
                              ? (resolved ? 'Qayta faollashtirildi.' : 'Yopilgan deb belgilandi.')
                              : (resolved ? 'Reopened misconception.' : 'Marked as resolved.'),
                            'success',
                          );
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : String(err), 'error');
                        }
                      }}
                      className="p-2 text-slate-400 hover:text-emerald-500 transition-colors"
                      aria-label={resolved ? 'Reopen misconception' : 'Resolve misconception'}
                    >
                      <CheckSquare className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await deleteOwnerDoc('misconceptions', item.id);
                          await onRefresh();
                          onToast(lang === 'uz' ? 'O\'chirildi.' : 'Misconception deleted.', 'info');
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : String(err), 'error');
                        }
                      }}
                      className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                      aria-label="Delete misconception"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const FocusSessionsView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [topic, setTopic] = useState('Day 1: .NET CLI & CLR Notes');
  const [minutes, setMinutes] = useState(45);
  const [remainingSec, setRemainingSec] = useState(45 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const finishSession = async () => {
    setRunning(false);
    const elapsed = Math.max(1, Math.round((minutes * 60 - remainingSec) / 60));
    try {
      await createOwnerDoc('focusSessions', ownerId, `${ownerId}_focus_${Date.now()}`, {
        topic: topic.slice(0, 200),
        plannedMinutes: minutes,
        elapsedMinutes: elapsed,
        status: 'COMPLETED',
      });
      await onRefresh();
      setRemainingSec(minutes * 60);
      onToast(`Saved ${elapsed} min focus session.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
        {lang === 'uz' ? 'Fokus sessiyalari' : 'Focus Sessions'}
      </h2>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-8 flex flex-col items-center gap-6">
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-lg">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm"
          />
          <select
            value={minutes}
            onChange={(e) => {
              const v = Number(e.target.value);
              setMinutes(v);
              setRemainingSec(v * 60);
              setRunning(false);
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm font-mono tabular-nums"
          >
            <option value={25}>25 min</option>
            <option value={45}>45 min</option>
            <option value={60}>60 min</option>
          </select>
        </div>

        <div className="text-6xl font-mono font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
          {mm}:{ss}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? (lang === 'uz' ? 'Pauza' : 'Pause') : (lang === 'uz' ? 'Boshlash' : 'Start')}
          </button>
          <button
            onClick={() => {
              setRunning(false);
              setRemainingSec(minutes * 60);
            }}
            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Reset timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={finishSession}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
          >
            {lang === 'uz' ? 'Saqlash' : 'Log Session'}
          </button>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {snapshot.focusSessions.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">{COPY[lang].noData}</div>
        ) : (
          snapshot.focusSessions.map((f) => (
            <div key={f.id} className="px-5 py-3 flex items-center justify-between text-sm">
              <span className="text-slate-800 dark:text-slate-200">{f.topic}</span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {f.elapsedMinutes} / {f.plannedMinutes} min · {f.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const CalendarView: React.FC<EngProps> = ({ lang, snapshot }) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Taqvim va kunlik bloklar' : 'Calendar & Daily Cadence'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Asia/Tashkent (UTC+5)</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {snapshot.dailyPlans.map((b) => (
          <div
            key={b.id}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-4 space-y-1"
          >
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{b.time}</span>
              <span>{b.enabled ? 'ACTIVE' : 'OFF'}</span>
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? b.titleUz : b.title}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CareerCenterView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [query, setQuery] = useState('dotnet');
  const [location, setLocation] = useState<'All' | 'Tashkent' | 'Fergana' | 'Remote'>('All');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ jobs: any[]; sourcesChecked: string[]; note: string } | null>(null);

  const search = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ jobs: any[]; sourcesChecked: string[]; note: string }>(
        `/api/jobs/search?q=${encodeURIComponent(query)}&location=${encodeURIComponent(location)}`,
      );
      setResult(data);
      await recordApiUsageAndExecution({ ownerId, service: 'jobs' });
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Karyera markazi va vakansiyalar' : 'Career Center'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'uz'
            ? 'Faqat real ochiq manbalardan olingan vakansiyalar (soxta e\'lonlar yo\'q).'
            : 'Live listings queried directly from permitted public job APIs—never invented.'}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 flex flex-col sm:flex-row gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="dotnet, c#, laravel, backend"
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm"
        />
        <select
          value={location}
          onChange={(e) => setLocation(e.target.value as any)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm"
        >
          <option value="All">All</option>
          <option value="Tashkent">Tashkent</option>
          <option value="Fergana">Fergana</option>
          <option value="Remote">Remote</option>
        </select>
        <button
          onClick={search}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? '...' : (lang === 'uz' ? 'Qidirish' : 'Search Live Jobs')}
        </button>
      </div>

      {result && (
        <div className="space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {result.sourcesChecked.join(' · ')} — {result.note}
          </div>
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {result.jobs.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">No matching live listings returned.</div>
            ) : (
              result.jobs.map((j) => (
                <div key={j.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{j.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {j.company} · {j.location} {j.salary ? `· ${j.salary}` : ''} · {j.source}
                    </div>
                  </div>
                  <a
                    href={safeExternalUrl(j.url) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Apply
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <CareerAuditorPanel
        ownerId={ownerId}
        lang={lang}
        snapshot={snapshot}
        onRefresh={onRefresh}
        onToast={onToast}
      />
    </div>
  );
};

export const ProjectIdeasView: React.FC<EngProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [busy, setBusy] = useState(false);

  const generateIdea = async () => {
    setBusy(true);
    try {
      const mastered = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;
      const res = await apiFetch<{ reply: string; model: string; estimatedTokens: number; latencyMs: number }>(
        '/api/ai/orchestrate',
        {
          method: 'POST',
          body: JSON.stringify({
            message: `Generate one practical 1-2 hour C#/.NET mini-project idea matching a learner who mastered ${mastered}/21 foundational days and already knows Linux, networking/Cisco, PostgreSQL, and Laravel. Include title on the first line, scope, and acceptance criteria.`,
            preferredAgent: 'project_idea_generator',
            language: lang,
          }),
        },
      );
      const firstLine = res.reply.split('\n')[0].replace(/^[#*\s]+/, '').slice(0, 180);
      await createOwnerDoc('projectIdeas', ownerId, `${ownerId}_idea_${Date.now()}`, {
        title: firstLine || 'Daily C# Mini-Project',
        description: res.reply.slice(0, 3000),
        difficulty: mastered < 7 ? 'beginner' : mastered < 15 ? 'intermediate' : 'advanced',
        saved: true,
      });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'project_idea_generator',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
      await onRefresh();
      onToast(lang === 'uz' ? 'Yangi g\'oya saqlandi.' : 'New project idea saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Kunlik loyiha g\'oyalari' : 'Project Ideas'}
        </h2>
        <button
          onClick={generateIdea}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {busy ? '...' : (lang === 'uz' ? 'G\'oya yaratish' : 'Generate Daily Idea')}
        </button>
      </div>

      {snapshot.projectIdeas.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
          {COPY[lang].noData}
        </div>
      ) : (
        <div className="space-y-4">
          {snapshot.projectIdeas.map((idea) => (
            <div key={idea.id} className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-2">
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{idea.difficulty}</div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{idea.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{idea.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
