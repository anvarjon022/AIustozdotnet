import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  applyAutoMemoryUpdates,
  createFlashcard,
  createOwnerDoc,
  deleteOwnerDoc,
  getTashkentDateKey,
  recordApiUsageAndExecution,
  recordDailyActivity,
  updateOwnerDoc,
  writeAuditLog,
  type WorkspaceSnapshot,
} from '../../lib/firestoreStore';
import { addDaysToKey, computeSM2Client, computeStreakStats, MASTERY_THRESHOLD } from '../../lib/pedagogyClient';
import { type UILanguage } from '../../lib/i18n';

interface PedagogyProps {
  ownerId: string;
  lang: UILanguage;
  snapshot: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ActivityHeatmapPanel: React.FC<{
  lang: UILanguage;
  activityDays: Array<Record<string, any>>;
}> = ({ lang, activityDays }) => {
  const todayKey = getTashkentDateKey();
  const { currentStreak, longestStreak, activeDaysCount, totalScore, map } = useMemo(
    () => computeStreakStats(activityDays, todayKey),
    [activityDays, todayKey],
  );

  // Build 140 days (20 weeks x 7 days) ending today
  const cells = useMemo(() => {
    const out: Array<{ dateKey: string; score: number }> = [];
    for (let i = 139; i >= 0; i--) {
      const dk = addDaysToKey(todayKey, -i);
      out.push({ dateKey: dk, score: map.get(dk) || 0 });
    }
    return out;
  }, [map, todayKey]);

  const cellClass = (score: number) => {
    if (score <= 0) return 'bg-slate-100 dark:bg-slate-800/70';
    if (score <= 2) return 'bg-blue-200 dark:bg-blue-900/70';
    if (score <= 5) return 'bg-blue-400 dark:bg-blue-700';
    return 'bg-blue-600 dark:bg-blue-500';
  };

  return (
    <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Faollik xaritasi va Streak' : 'Activity Heatmap & Streak'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'So\'nggi 20 hafta · Faqat real Firestore faolligi (Asia/Tashkent)'
              : 'Last 20 weeks · Recorded Firestore activity only (Asia/Tashkent)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? 'Joriy streak' : 'Current streak'}
            </span>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {currentStreak} {lang === 'uz' ? 'kun' : 'd'}
            </div>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? 'Eng uzun' : 'Longest'}
            </span>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {longestStreak} {lang === 'uz' ? 'kun' : 'd'}
            </div>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? 'Faol kunlar' : 'Active days'}
            </span>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {activeDaysCount}
            </div>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? 'Jami ball' : 'Total actions'}
            </span>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalScore}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid grid-flow-col grid-rows-7 gap-1.5 min-w-[540px]">
          {cells.map((c) => (
            <div
              key={c.dateKey}
              title={`${c.dateKey}: ${c.score}`}
              className={`w-3.5 h-3.5 rounded-[3px] transition-colors ${cellClass(c.score)}`}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{cells[0]?.dateKey}</span>
        <div className="flex items-center gap-1.5">
          <span>{lang === 'uz' ? 'Kam' : 'Less'}</span>
          <span className="w-3 h-3 rounded-[2px] bg-slate-100 dark:bg-slate-800/70" />
          <span className="w-3 h-3 rounded-[2px] bg-blue-200 dark:bg-blue-900/70" />
          <span className="w-3 h-3 rounded-[2px] bg-blue-400 dark:bg-blue-700" />
          <span className="w-3 h-3 rounded-[2px] bg-blue-600 dark:bg-blue-500" />
          <span>{lang === 'uz' ? 'Ko\'p' : 'More'}</span>
        </div>
        <span>{todayKey}</span>
      </div>
    </section>
  );
};

export const FlashcardsView: React.FC<PedagogyProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const todayKey = getTashkentDateKey();
  const [revealed, setRevealed] = useState(false);
  const [rating, setRating] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [topic, setTopic] = useState('CLR & Memory');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');

  const dueCards = useMemo(
    () =>
      snapshot.flashcards
        .filter((c) => !c.dueDate || String(c.dueDate) <= todayKey)
        .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || ''))),
    [snapshot.flashcards, todayKey],
  );

  const activeCard = dueCards[0] || null;

  const handleRate = async (q: number) => {
    if (!activeCard || rating) return;
    setRating(true);
    try {
      const next = computeSM2Client(
        {
          repetitions: Number(activeCard.repetitions) || 0,
          intervalDays: Number(activeCard.intervalDays) || 0,
          easeFactor: Number(activeCard.easeFactor) || 2.5,
          lapses: Number(activeCard.lapses) || 0,
        },
        q,
        todayKey,
      );
      await updateOwnerDoc('flashcards', activeCard.id, next);
      await recordDailyActivity(ownerId, { activeScore: 1, flashcardsReviewed: 1 });
      setRevealed(false);
      await onRefresh();
      onToast(
        lang === 'uz'
          ? `SM-2 yangilandi: keyingi takrorlash ${next.intervalDays} kundan keyin (${next.dueDate}).`
          : `SM-2 updated: next review in ${next.intervalDays}d (${next.dueDate}).`,
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRating(false);
    }
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    try {
      await createFlashcard(ownerId, {
        topic: topic.trim() || 'C#/.NET',
        front: front.trim(),
        back: back.trim(),
        sourceType: 'manual',
      });
      setFront('');
      setBack('');
      await onRefresh();
      onToast(lang === 'uz' ? 'Yangi karta qo\'shildi.' : 'Flashcard created.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleSeedFromCurriculum = async () => {
    setSeeding(true);
    try {
      const existingFronts = new Set(snapshot.flashcards.map((c) => String(c.front || '').trim()));
      const candidates = snapshot.lessons.slice(0, 7).filter((l) => l.quizQuestion && l.quizAnswerHint);
      let added = 0;
      for (const l of candidates) {
        const q = String(l.quizQuestion);
        if (existingFronts.has(q)) continue;
        await createFlashcard(ownerId, {
          topic: `Day ${l.day}: ${l.title}`.slice(0, 120),
          front: q,
          back: `${l.quizAnswerHint}\n\n${l.theory || ''}`.trim(),
          sourceType: 'lesson',
        });
        added += 1;
      }
      await onRefresh();
      onToast(
        lang === 'uz'
          ? `${added} ta dars kartasi SM-2 ro'yxatiga qo'shildi.`
          : `Added ${added} lesson cards to SM-2 deck.`,
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const ratings = [
    { q: 0, label: lang === 'uz' ? '0 · Unutdim' : '0 · Blackout' },
    { q: 2, label: lang === 'uz' ? '2 · Xato' : '2 · Wrong' },
    { q: 3, label: lang === 'uz' ? '3 · Qiyin' : '3 · Hard' },
    { q: 4, label: lang === 'uz' ? '4 · Yaxshi' : '4 · Good' },
    { q: 5, label: lang === 'uz' ? '5 · Oson' : '5 · Easy' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'SM-2 Flesh-kartalar (Aqlli takrorlash)' : 'SM-2 Spaced Repetition Flashcards'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? `Bugun takrorlanadigan: ${dueCards.length} · Jami: ${snapshot.flashcards.length} · Telegram’da ham /cards`
              : `Due today: ${dueCards.length} · Total: ${snapshot.flashcards.length} · Also available via Telegram /cards`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSeedFromCurriculum}
          disabled={seeding}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#172032] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
          {lang === 'uz' ? 'Darslardan karta yaratish' : 'Seed from Lessons'}
        </button>
      </div>

      {/* Active review card */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-6">
        {activeCard ? (
          <>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {activeCard.topic} · {activeCard.sourceType}
              </span>
              <span className="font-mono tabular-nums">
                EF {Number(activeCard.easeFactor || 2.5).toFixed(2)} · Rep {Number(activeCard.repetitions) || 0}
              </span>
            </div>

            <div className="space-y-4">
              <div className="text-lg font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                {activeCard.front}
              </div>

              {revealed ? (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  {activeCard.back}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  {lang === 'uz' ? 'Javobni ochish' : 'Reveal Answer'}
                </button>
              )}
            </div>

            {revealed && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'uz'
                    ? 'O‘zingizni halol baholang (SM-2 keyingi sanani avtomatik hisoblaydi):'
                    : 'Rate your recall honestly (SM-2 schedules the next review interval):'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {ratings.map((r) => (
                    <button
                      key={r.q}
                      type="button"
                      disabled={rating}
                      onClick={() => handleRate(r.q)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        r.q < 3
                          ? 'border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                          : r.q === 3
                            ? 'border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="py-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {lang === 'uz'
                ? 'Bugungi barcha SM-2 kartalar takrorlandi.'
                : 'All due SM-2 flashcards are complete for today.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'uz'
                ? 'Yangi kartalar darslardan, Code Review xatolaridan va Mock Interview’dan avtomatik qo‘shiladi.'
                : 'New cards are added automatically from lessons, code review errors, and mock interviews.'}
            </p>
          </div>
        )}
      </section>

      {/* Manual card form */}
      <form
        onSubmit={handleAddCard}
        className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4"
      >
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Yangi flesh-karta qo‘shish' : 'Add New Flashcard'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={lang === 'uz' ? 'Mavzu (masalan, CLR)' : 'Topic (e.g. CLR)'}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm"
          />
          <input
            value={front}
            onChange={(e) => setFront(e.target.value)}
            placeholder={lang === 'uz' ? 'Savol (bitta aniq fakt)' : 'Prompt (one atomic question)'}
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <textarea
          value={back}
          onChange={(e) => setBack(e.target.value)}
          rows={2}
          placeholder={lang === 'uz' ? 'Javob va qisqa izoh...' : 'Answer and concise explanation...'}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" />
          {lang === 'uz' ? 'Saqlash' : 'Add Card'}
        </button>
      </form>

      {/* Deck table */}
      {snapshot.flashcards.length > 0 && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{lang === 'uz' ? 'Savol' : 'Card'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'uz' ? 'Mavzu' : 'Topic'}</th>
                  <th className="py-3 px-4 font-medium text-right">{lang === 'uz' ? 'Muddat' : 'Due'}</th>
                  <th className="py-3 px-4 font-medium text-right">EF</th>
                  <th className="py-3 px-4 font-medium text-right">{lang === 'uz' ? 'Amal' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {snapshot.flashcards.slice(0, 40).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-[#172032]/50">
                    <td className="py-2.5 px-4 max-w-md truncate text-slate-900 dark:text-slate-100">
                      {c.front}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {c.topic}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {c.dueDate}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {Number(c.easeFactor || 2.5).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteOwnerDoc('flashcards', c.id);
                          await onRefresh();
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-500"
                        aria-label="Delete flashcard"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

const INTERVIEW_TRACKS = [
  { id: 'csharp_clr', en: 'C# & CLR Memory', uz: 'C# va CLR xotira' },
  { id: 'aspnet_ef', en: 'ASP.NET Core & EF Core', uz: 'ASP.NET Core va EF Core' },
  { id: 'sql_postgres', en: 'PostgreSQL & Indexes', uz: 'PostgreSQL va indekslar' },
  { id: 'solid_arch', en: 'SOLID & Clean Arch', uz: 'SOLID va Clean Arch' },
  { id: 'algorithms', en: 'Algorithms & Big O', uz: 'Algoritmlar va Big O' },
  { id: 'system_design', en: 'Backend System Design', uz: 'Backend System Design' },
] as const;

export const MockInterviewView: React.FC<PedagogyProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [track, setTrack] = useState<(typeof INTERVIEW_TRACKS)[number]['id']>('csharp_clr');
  const [difficulty, setDifficulty] = useState<'junior' | 'middle'>('junior');
  const [loading, setLoading] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState<string>('');
  const [answer, setAnswer] = useState('');
  const [history, setHistory] = useState<
    Array<{ question: string; answer: string; score?: number; feedback?: any }>
  >([]);
  const [finalReport, setFinalReport] = useState<any>(null);

  const startInterview = async () => {
    setLoading(true);
    setFinalReport(null);
    setHistory([]);
    try {
      const res = await apiFetch<any>('/api/pedagogy/interview/step', {
        method: 'POST',
        body: JSON.stringify({
          action: 'start',
          track,
          difficulty,
          language: lang,
          history: [],
        }),
      });
      setCurrentQuestion(res.nextQuestion || '');
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'career_coach',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (!currentQuestion || !answer.trim() || loading) return;
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/pedagogy/interview/step', {
        method: 'POST',
        body: JSON.stringify({
          action: 'answer',
          track,
          difficulty,
          language: lang,
          history: history.map((h) => ({ question: h.question, answer: h.answer, score: h.score })),
          currentQuestion,
          studentAnswer: answer.trim(),
        }),
      });

      const nextHistory = [
        ...history,
        {
          question: currentQuestion,
          answer: answer.trim(),
          score: res.questionFeedback?.score,
          feedback: res.questionFeedback,
        },
      ];
      setHistory(nextHistory);
      setAnswer('');
      setDifficulty(res.nextDifficulty || difficulty);

      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'career_coach',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
      });

      if (res.completed && res.finalReport) {
        setCurrentQuestion('');
        setFinalReport(res.finalReport);
        await createOwnerDoc('mockInterviews', ownerId, `${ownerId}_int_${Date.now()}`, {
          track,
          difficulty: res.nextDifficulty || difficulty,
          status: 'COMPLETED',
          overallScore: res.finalReport.overallScore,
          verdict: res.finalReport.verdict,
          summary: res.finalReport.summary.slice(0, 2000),
          weakAreas: res.finalReport.weakAreas || [],
        });
        await applyAutoMemoryUpdates(
          ownerId,
          {
            mistakes: (res.finalReport.weakAreas || []).slice(0, 3).map((w: string) => ({
              topic: track,
              summary: w,
              severity: res.finalReport.overallScore < 65 ? 'high' : 'medium',
            })),
            achievements:
              res.finalReport.overallScore >= MASTERY_THRESHOLD
                ? [`Mock Interview (${track}) passed with ${res.finalReport.overallScore}%`]
                : [],
            flashcards: res.finalReport.flashcards || [],
          },
          'web',
          'interview',
        );
        await recordDailyActivity(ownerId, { activeScore: 3, interviewsCompleted: 1 });
        await writeAuditLog(ownerId, 'MOCK_INTERVIEW_DONE', `${track}: ${res.finalReport.overallScore}%`);
        await onRefresh();
        onToast(
          lang === 'uz'
            ? 'Mock Interview yakunlandi va zaif mavzular AI xotiraga/kartalarga qo\'shildi.'
            : 'Mock interview completed — weak areas saved to AI memory & flashcards.',
          'success',
        );
      } else {
        setCurrentQuestion(res.nextQuestion || '');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Mock Interview Simulyatori (.NET Backend)' : 'Mock Interview Simulator (.NET Backend)'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {lang === 'uz'
            ? `5 ta adaptiv savol · Rubrika bilan baholash (o'tish: ${MASTERY_THRESHOLD}%) · Kuchsiz joylar avtomatik SM-2 kartaga tushadi`
            : `5 adaptive questions · Rubric grading (ready: ${MASTERY_THRESHOLD}%) · Weak areas auto-saved as SM-2 flashcards`}
        </p>
      </div>

      {/* Setup bar */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap gap-2">
          {INTERVIEW_TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTrack(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                track === t.id
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172032]'
              }`}
            >
              {lang === 'uz' ? t.uz : t.en}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5">
            {(['junior', 'middle'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDifficulty(d)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  difficulty === d ? 'bg-blue-600 text-white' : 'text-slate-500'
                }`}
              >
                {d === 'junior' ? 'Junior' : 'Middle'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={startInterview}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {loading && !currentQuestion
              ? lang === 'uz'
                ? 'Tayyorlanmoqda...'
                : 'Starting...'
              : lang === 'uz'
                ? 'Intervyuni boshlash'
                : 'Start 5-Question Interview'}
          </button>
        </div>
      </section>

      {/* Active question */}
      {currentQuestion && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {lang === 'uz' ? 'Savol' : 'Question'} {history.length + 1} / 5 · {difficulty}
          </div>
          <p className="text-base leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
            {currentQuestion}
          </p>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={5}
            placeholder={
              lang === 'uz'
                ? 'Javobingizni amaliy misol va trade-off bilan yozing...'
                : 'Write your answer with reasoning, trade-offs, and practical examples...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm"
          />
          <button
            type="button"
            onClick={submitAnswer}
            disabled={loading || answer.trim().length < 5}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading
              ? lang === 'uz'
                ? 'Baholanmoqda...'
                : 'Grading...'
              : lang === 'uz'
                ? 'Javobni topshirish'
                : 'Submit Answer'}
          </button>
        </section>
      )}

      {/* Final report */}
      {finalReport && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Yakuniy intervyu hisoboti' : 'Final Interview Report'}
            </h3>
            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
              {finalReport.overallScore}% · {finalReport.verdict}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {[
              { l: lang === 'uz' ? 'Aniqlik' : 'Accuracy', v: finalReport.accuracy },
              { l: lang === 'uz' ? 'Chuqurlik' : 'Depth', v: finalReport.depth },
              { l: lang === 'uz' ? 'Trade-off' : 'Trade-offs', v: finalReport.tradeoffs },
              { l: lang === 'uz' ? 'Muloqot' : 'Communication', v: finalReport.communication },
            ].map((m) => (
              <div key={m.l} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <div className="text-slate-500 dark:text-slate-400">{m.l}</div>
                <div className="text-lg font-semibold font-mono tabular-nums mt-1">{m.v}%</div>
              </div>
            ))}
          </div>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{finalReport.summary}</p>
          {finalReport.weakAreas?.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Mustahkamlash kerak bo‘lgan mavzular:' : 'Weak areas saved to memory:'}
              </div>
              <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400">
                {finalReport.weakAreas.map((w: string, i: number) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Prior turn feedback */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Javoblar tahlili' : 'Turn-by-Turn Feedback'}
          </h3>
          {history.map((h, i) => (
            <div
              key={i}
              className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-4 space-y-2 text-xs"
            >
              <div className="flex justify-between gap-4 font-medium text-slate-900 dark:text-slate-100">
                <span>Q{i + 1}: {h.question.slice(0, 120)}</span>
                <span className="font-mono tabular-nums shrink-0">{h.score ?? 0}%</span>
              </div>
              {h.feedback?.idealAngle && (
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {h.feedback.idealAngle}
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Saved interview history */}
      {snapshot.mockInterviews.length > 0 && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Oldingi sessiyalar' : 'Past Sessions'}
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {snapshot.mockInterviews.slice(0, 8).map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">
                  {s.track} · {s.difficulty}
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {s.overallScore}% · {s.verdict}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export const CareerAuditorPanel: React.FC<PedagogyProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [auditType, setAuditType] = useState<'cv_match' | 'github_readme'>('cv_match');
  const [targetTitle, setTargetTitle] = useState('Junior .NET Backend Developer');
  const [inputText, setInputText] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  const runAudit = async () => {
    if (inputText.trim().length < 20) {
      onToast(
        lang === 'uz' ? 'Kamida 20 ta belgidan iborat matn kiriting.' : 'Enter at least 20 characters.',
        'error',
      );
      return;
    }
    setRunning(true);
    try {
      const masteredDays = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;
      const knownSkills = [
        'PHP',
        'Laravel',
        'PostgreSQL',
        'Linux',
        'Cisco Networking',
        ...snapshot.skillMastery.map((s) => `${s.skill} (${s.score}%)`),
      ];
      const res = await apiFetch<any>('/api/career/audit', {
        method: 'POST',
        body: JSON.stringify({
          auditType,
          targetTitle: targetTitle.trim() || 'Backend Engineer',
          inputText: inputText.trim(),
          knownSkills,
          completedDays: masteredDays,
          language: lang,
        }),
      });
      setResult(res);
      await createOwnerDoc('careerAudits', ownerId, `${ownerId}_aud_${Date.now()}`, {
        auditType,
        targetTitle: targetTitle.trim().slice(0, 200),
        matchPercent: res.matchPercent,
        generatedMarkdown: String(res.generatedMarkdown || '').slice(0, 12000),
      });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: auditType === 'github_readme' ? 'github_manager' : 'career_coach',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
      });
      await onRefresh();
      onToast(lang === 'uz' ? 'Audit tayyor!' : 'Audit complete!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleCopyMd = async () => {
    if (!result?.generatedMarkdown) return;
    await navigator.clipboard.writeText(result.generatedMarkdown).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz'
              ? 'ATS Rezyume, Vakansiya mosligi va GitHub README auditori'
              : 'ATS Resume Match & GitHub README Auditor'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'Real vakansiya yoki repo README matnini solishtirib, dars kunlariga bog‘laydi.'
              : 'Audits real job postings or repo READMEs and maps missing skills to curriculum days.'}
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 shrink-0">
          {([
            { id: 'cv_match', label: lang === 'uz' ? 'ATS / Vakansiya' : 'ATS / Job Match' },
            { id: 'github_readme', label: 'README Audit' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setAuditType(t.id);
                setTargetTitle(t.id === 'github_readme' ? 'NetCalc.NET' : 'Junior .NET Backend Developer');
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                auditType === t.id ? 'bg-blue-600 text-white' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <input
          value={targetTitle}
          onChange={(e) => setTargetTitle(e.target.value)}
          placeholder={auditType === 'github_readme' ? 'Repository name' : 'Target job title'}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm"
        />
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          rows={5}
          placeholder={
            auditType === 'github_readme'
              ? lang === 'uz'
                ? 'Hozirgi README.md yoki loyiha tavsifini joylashtiring...'
                : 'Paste your current README.md or project overview...'
              : lang === 'uz'
                ? 'Vakansiya talablari yoki CV matnini joylashtiring...'
                : 'Paste a real job description or your current CV text...'
          }
          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm"
        />
        <button
          type="button"
          onClick={runAudit}
          disabled={running}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {running
            ? lang === 'uz'
              ? 'Tahlil qilinmoqda...'
              : 'Auditing...'
            : lang === 'uz'
              ? 'Auditni boshlash'
              : 'Run Audit'}
        </button>
      </div>

      {result && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {auditType === 'github_readme'
                ? lang === 'uz'
                  ? 'README tayyorlik darajasi'
                  : 'README Readiness'
                : lang === 'uz'
                  ? 'Vakansiya bilan moslik'
                  : 'Skill Match'}
            </span>
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {result.matchPercent}%
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Kuchli tomonlar' : 'Strengths'}
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                {(result.strengths || []).map((s: string, i: number) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Yetishmayotgan ko‘nikmalar' : 'Missing Skills / Sections'}
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                {(result.missingSkills || []).map((s: string, i: number) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {result.mappedDays?.length > 0 && (
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'O‘quv dasturi bo‘yicha yopish rejasi:' : 'Curriculum Mapping:'}
              </div>
              <ul className="list-disc pl-4 space-y-1">
                {result.mappedDays.map((m: string, i: number) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {result.generatedMarkdown && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {auditType === 'github_readme' ? 'README.md (English)' : 'ATS CV Summary (English)'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyMd}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? (lang === 'uz' ? 'Nusxalandi' : 'Copied') : lang === 'uz' ? 'Nusxalash' : 'Copy'}
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-xs font-mono overflow-x-auto whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                {result.generatedMarkdown}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
