import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  ExternalLink,
  Lock,
  Play,
  RefreshCw,
} from 'lucide-react';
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
import { safeExternalUrl } from '../../lib/crypto';
import {
  applyAutoMemoryUpdates,
  createOwnerDoc,
  getTashkentDateKey,
  recordApiUsageAndExecution,
  recordDailyActivity,
  saveCodeReviewResult,
  transitionAssignmentTransactional,
  unlockNextLessonWhenMastered,
  updateOwnerDoc,
  writeAuditLog,
  type WorkspaceSnapshot,
} from '../../lib/firestoreStore';
import { ActivityHeatmapPanel } from './PedagogyViews';
import { MASTERY_THRESHOLD } from '../../lib/pedagogyClient';
import { LONG_TERM_MODULES } from '../../data/curriculum';
import { COPY, type PageId, type UILanguage } from '../../lib/i18n';

interface LearningProps {
  ownerId: string;
  lang: UILanguage;
  snapshot: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: PageId) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const OverviewView: React.FC<LearningProps> = ({
  lang,
  snapshot,
  onNavigate,
  onToast,
  ownerId,
}) => {
  const [motivationText, setMotivationText] = useState<string>('');
  const [motivating, setMotivating] = useState(false);

  const masteredCount = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;
  const passedAssignments = snapshot.assignments.filter((a) => a.status === 'PASSED').length;
  const totalTokens = snapshot.apiUsage.reduce((acc, u) => acc + (Number(u.estimatedTokens) || 0), 0);
  const completedMilestones = snapshot.projectMilestones.filter((m) => m.completed).length;

  const nextLessonProg =
    snapshot.lessonProgress.find((p) => p.status === 'AVAILABLE' || p.status === 'IN_PROGRESS') ||
    snapshot.lessonProgress[0];
  const nextLesson = nextLessonProg
    ? snapshot.lessons.find((l) => l.day === nextLessonProg.day)
    : null;

  const handleMotivation = async () => {
    setMotivating(true);
    try {
      const context = `Completed lessons: ${masteredCount}/21. Passed assignments: ${passedAssignments}. Completed project milestones: ${completedMilestones}/${snapshot.projectMilestones.length}. Current day: ${nextLesson?.day || 1}.`;
      const res = await apiFetch<{
        reply: string;
        estimatedTokens: number;
        model: string;
        latencyMs: number;
      }>('/api/ai/orchestrate', {
        method: 'POST',
        body: JSON.stringify({
          message: `Generate grounded, brief contextual motivation based strictly on this real progress: ${context}`,
          preferredAgent: 'motivation_agent',
          language: lang,
        }),
      });
      setMotivationText(res.reply);
      await createOwnerDoc('motivationHistory', ownerId, `${ownerId}_mot_${Date.now()}`, {
        message: res.reply.slice(0, 2000),
        contextBasis: context.slice(0, 500),
      });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'motivation_agent',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
      onToast(lang === 'uz' ? 'Motivatsiya yangilandi.' : 'Contextual motivation updated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setMotivating(false);
    }
  };

  const kpis = [
    {
      label: lang === 'uz' ? 'O\'zlashtirilgan darslar' : 'Mastered Lessons',
      value: `${masteredCount} / 21`,
      sub: lang === 'uz' ? '21 kunlik intensiv dastur' : '21-day intensive track',
    },
    {
      label: lang === 'uz' ? 'Bajarilgan topshiriqlar' : 'Passed Assignments',
      value: `${passedAssignments}`,
      sub: `${snapshot.assignments.length} ${lang === 'uz' ? 'jami ochilgan' : 'total unlocked'}`,
    },
    {
      label: lang === 'uz' ? 'Portfolio bosqichlari' : 'Project Milestones',
      value: `${completedMilestones} / ${snapshot.projectMilestones.length}`,
      sub: lang === 'uz' ? '5 ta asosiy .NET loyiha' : '5 core .NET projects',
    },
    {
      label: lang === 'uz' ? 'Sarflangan tokenlar' : 'Recorded Token Usage',
      value: totalTokens.toLocaleString(),
      sub: `${lang === 'uz' ? 'Budjet' : 'Budget'}: ${snapshot.preferences.dailyTokenBudget.toLocaleString()}`,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Salom, Anvarjon' : 'Welcome back, Anvarjon'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Asia/Tashkent · {snapshot.preferences.strictMode ? (lang === 'uz' ? 'Qat\'iy rejim faol' : 'Strict accountability active') : (lang === 'uz' ? 'Moslashuvchan rejim' : 'Flexible mode')} · {snapshot.preferences.paused ? (lang === 'uz' ? 'To\'xtatilgan' : 'Paused') : (lang === 'uz' ? 'Jarayonda' : 'Active')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleMotivation}
            disabled={motivating}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {motivating ? (lang === 'uz' ? 'Yaratilmoqda...' : 'Generating...') : (lang === 'uz' ? 'Kontekstual motivatsiya' : 'Daily Motivation')}
          </button>
          <button
            onClick={() => onNavigate('lessons')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            {lang === 'uz' ? 'Darsni ochish' : 'Continue Lesson'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-1.5"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="text-2xl font-semibold tabular-nums font-mono text-slate-900 dark:text-slate-100">
              {k.value}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{k.sub}</div>
          </div>
        ))}
      </div>

      {motivationText && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'uz' ? 'Haqiqiy natijalarga asoslangan motivatsiya' : 'Evidence-Based Motivation'}
          </div>
          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
            {motivationText}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {lang === 'uz' ? 'Keyingi dars' : 'Next Available Lesson'}
            </div>
            {nextLesson ? (
              <>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Day {nextLesson.day}: {lang === 'uz' ? nextLesson.titleUz : nextLesson.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {nextLesson.theory}
                </p>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {nextLesson.difficulty} · {nextLesson.estimatedMinutes} min
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">{COPY[lang].noData}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <button
              onClick={() => onNavigate('flashcards')}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              {lang === 'uz'
                ? `SM-2 Kartalar (${snapshot.flashcards.filter((c) => !c.dueDate || String(c.dueDate) <= getTashkentDateKey()).length})`
                : `SM-2 Cards (${snapshot.flashcards.filter((c) => !c.dueDate || String(c.dueDate) <= getTashkentDateKey()).length} due)`}
            </button>
            <button
              onClick={() => onNavigate('mock-interview')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {lang === 'uz' ? 'Mock Intervyu' : 'Mock Interview'}
            </button>
            <button
              onClick={() => onNavigate('code-review')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {lang === 'uz' ? 'Kod tekshiruvi' : 'Open Code Review'}
            </button>
            <button
              onClick={() => onNavigate('agents')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {lang === 'uz' ? 'AI Mentor' : 'Ask AI Mentor'}
            </button>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Bugungi jadval' : 'Today\'s Schedule'}
            </h3>
            <button
              onClick={() => onNavigate('today')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {lang === 'uz' ? 'Barchasi' : 'View all'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {snapshot.dailyPlans.slice(0, 6).map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {b.time}
                </span>
                <span className="text-slate-800 dark:text-slate-200 truncate flex-1">
                  {lang === 'uz' ? b.titleUz : b.title}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ActivityHeatmapPanel lang={lang} activityDays={snapshot.activityDays} />
    </div>
  );
};

export const TodayPlanView: React.FC<LearningProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryPlan, setRecoveryPlan] = useState('');
  const [loadingRecovery, setLoadingRecovery] = useState(false);

  const toggleBlock = async (block: any) => {
    try {
      await updateOwnerDoc('dailyPlans', block.id, { enabled: !block.enabled });
      await onRefresh();
      onToast(lang === 'uz' ? 'Jadval yangilandi.' : 'Schedule block updated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const generateRecovery = async () => {
    if (!recoveryInput.trim()) return;
    setLoadingRecovery(true);
    try {
      const res = await apiFetch<{ reply: string; model: string; estimatedTokens: number; latencyMs: number }>(
        '/api/ai/orchestrate',
        {
          method: 'POST',
          body: JSON.stringify({
            message: `I missed or fell behind on today's task because: ${recoveryInput}. Please diagnose the obstacle respectfully and give me a small 25-minute recovery task plus one hint.`,
            preferredAgent: 'discipline_coach',
            language: lang,
          }),
        },
      );
      setRecoveryPlan(res.reply);
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'discipline_coach',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setLoadingRecovery(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Kunlik reja (Asia/Tashkent)' : 'Daily Schedule (Asia/Tashkent)'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'uz' ? 'Har bir blokni yoqish yoki o\'chirish mumkin.' : 'Toggle any daily block on or off. Changes persist to Cloud Firestore.'}
          </p>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Time</th>
                <th className="py-3 px-4 font-medium">{lang === 'uz' ? 'Mashg\'ulot' : 'Block'}</th>
                <th className="py-3 px-4 font-medium">{lang === 'uz' ? 'Turkum' : 'Category'}</th>
                <th className="py-3 px-4 font-medium text-right">{lang === 'uz' ? 'Holat' : 'Enabled'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {snapshot.dailyPlans.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-[#172032]/60 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">{b.time}</td>
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{lang === 'uz' ? b.titleUz : b.title}</td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{b.category}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => toggleBlock(b)}
                      className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                        b.enabled
                          ? 'border-emerald-600/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {b.enabled ? (lang === 'uz' ? 'Faol' : 'On') : (lang === 'uz' ? 'O\'chiq' : 'Off')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Kechikishni tiklash rejasi' : 'Overdue Obstacle Recovery'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'uz'
              ? 'Topshiriq kechikkan sababini yozing — Discipline Coach kichik tiklash vazifasini tuzadi.'
              : 'Share what blocked your task and the Discipline Coach will build a realistic 25-minute recovery step.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={recoveryInput}
            onChange={(e) => setRecoveryInput(e.target.value)}
            placeholder={lang === 'uz' ? 'Masalan: CLR mavzusida charchadim yoki ish ko\'p edi...' : 'e.g., Confused by reference vs value types, or busy shift at work...'}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            onClick={generateRecovery}
            disabled={loadingRecovery || !recoveryInput.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {loadingRecovery ? '...' : (lang === 'uz' ? 'Tiklash rejasi' : 'Build Recovery Plan')}
          </button>
        </div>
        {recoveryPlan && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">
            {recoveryPlan}
          </div>
        )}
      </div>
    </div>
  );
};

export const RoadmapView: React.FC<LearningProps> = ({ lang, snapshot, onNavigate }) => {
  const mastered = snapshot.lessonProgress.filter((p) => p.status === 'MASTERED').length;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'O\'quv yo\'l xaritasi' : 'Learning Roadmap'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'uz'
            ? `21 kunlik intensiv bosqich (${mastered}/21 o'zlashtirilgan) · 120–150 kunlik .NET Backend dasturi`
            : `Phase 1: 21-Day Intensive (${mastered}/21 mastered) · Phase 2: 120–150 Day Backend Track`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {snapshot.lessons.map((lesson) => {
          const prog = snapshot.lessonProgress.find((p) => p.day === lesson.day);
          const status = prog?.status || 'LOCKED';
          return (
            <button
              key={lesson.id}
              onClick={() => onNavigate('lessons')}
              className="text-left border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-[#172032] rounded-xl p-4 space-y-2 transition-colors"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">Day {lesson.day}</span>
                <span
                  className={
                    status === 'MASTERED'
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : status === 'LOCKED'
                        ? 'text-slate-400 inline-flex items-center gap-1'
                        : 'text-blue-600 dark:text-blue-400 font-medium'
                  }
                >
                  {status === 'LOCKED' && <Lock className="w-3 h-3" />}
                  {status}
                </span>
              </div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                {lang === 'uz' ? lesson.titleUz : lesson.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lesson.difficulty} · {lesson.estimatedMinutes} min
              </div>
            </button>
          );
        })}
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Uzoq muddatli .NET Backend moduli (22–150 kunlar)' : 'Long-Term .NET Backend Track (Days 22–150)'}
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl">
          {LONG_TERM_MODULES.map((m) => (
            <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{m.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{m.summary}</div>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                {m.daysRange}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const LessonsView: React.FC<LearningProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [answer, setAnswer] = useState('');
  const [grading, setGrading] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<{ score: number; feedback: string } | null>(null);
  const [feynmanText, setFeynmanText] = useState('');
  const [feynmanBusy, setFeynmanBusy] = useState(false);
  const [feynmanResult, setFeynmanResult] = useState<any>(null);

  const lesson = snapshot.lessons.find((l) => l.day === selectedDay) || snapshot.lessons[0];
  const progress = snapshot.lessonProgress.find((p) => p.day === lesson?.day);
  const isLocked = progress?.status === 'LOCKED';

  const submitMasteryCheck = async () => {
    if (!lesson || !answer.trim()) return;
    setGrading(true);
    try {
      const res = await apiFetch<{ reply: string; model: string; estimatedTokens: number; latencyMs: number }>(
        '/api/ai/orchestrate',
        {
          method: 'POST',
          body: JSON.stringify({
            message: `Lesson: Day ${lesson.day} - ${lesson.title}.\nQuiz question: ${lesson.quizQuestion}\nStudent answer: ${answer}\nGrade honestly from 0 to 100. Start your response with "SCORE: <number>". Explain why right or wrong briefly.`,
            preferredAgent: 'examination_agent',
            language: lang,
            masteryPercent: Number(progress?.quizScore) || 0,
            strictMode: snapshot.preferences.strictMode,
          }),
        },
      );
      const match = res.reply.match(/SCORE:\s*(\d{1,3})/i);
      const score = match ? Math.min(100, Math.max(0, Number(match[1]))) : 70;
      setQuizFeedback({ score, feedback: res.reply });
      await unlockNextLessonWhenMastered(ownerId, lesson.day, score);
      await recordDailyActivity(ownerId, {
        activeScore: score >= MASTERY_THRESHOLD ? 3 : 1,
        lessonsCompleted: score >= MASTERY_THRESHOLD ? 1 : 0,
      });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'examination_agent',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
      await onRefresh();
      onToast(
        score >= MASTERY_THRESHOLD
          ? lang === 'uz'
            ? `Ajoyib (${score}/100)! 85%+ bajarildi — keyingi dars ochildi.`
            : `Passed (${score}/100)! 85%+ mastery reached — next lesson unlocked.`
          : lang === 'uz'
            ? `Ball: ${score}/100. Keyingi darsni ochish uchun ${MASTERY_THRESHOLD}+ kerak (yana +${MASTERY_THRESHOLD - score}%).`
            : `Score: ${score}/100. Need ${MASTERY_THRESHOLD}+ to unlock the next lesson (+${MASTERY_THRESHOLD - score}% more).`,
        score >= MASTERY_THRESHOLD ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setGrading(false);
    }
  };

  const submitFeynmanCheck = async () => {
    if (!lesson || feynmanText.trim().length < 10) return;
    setFeynmanBusy(true);
    try {
      const res = await apiFetch<any>('/api/pedagogy/feynman', {
        method: 'POST',
        body: JSON.stringify({
          day: lesson.day,
          concept: lesson.title,
          referenceTheory: lesson.theory,
          studentExplanation: feynmanText.trim(),
          language: lang,
        }),
      });
      setFeynmanResult(res);
      await createOwnerDoc('feynmanChecks', ownerId, `${ownerId}_fey_${Date.now()}`, {
        day: lesson.day,
        concept: lesson.title,
        studentExplanation: feynmanText.trim().slice(0, 5000),
        score: res.score,
        passed: res.passed,
        socraticFollowUp: String(res.socraticFollowUp || '').slice(0, 1500),
      });
      await recordDailyActivity(ownerId, { activeScore: 2, feynmanAttempts: 1 });
      if (res.flashcardSuggestion) {
        await applyAutoMemoryUpdates(
          ownerId,
          {
            mistakes: res.missingLinks?.length
              ? [{ topic: lesson.title, summary: res.missingLinks[0], severity: res.passed ? 'low' : 'medium' }]
              : [],
            flashcards: [res.flashcardSuggestion],
          },
          'web',
          'lesson',
        );
      }
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'examination_agent',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
      });
      await onRefresh();
      onToast(
        res.passed
          ? lang === 'uz'
            ? `Feynman o'tdi (${res.score}%)!`
            : `Feynman passed (${res.score}%)!`
          : lang === 'uz'
            ? `Feynman: ${res.score}% — Sokratik savolga e'tibor bering.`
            : `Feynman: ${res.score}% — review the missing links below.`,
        res.passed ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setFeynmanBusy(false);
    }
  };

  if (!lesson) return <div className="text-sm text-slate-500">{COPY[lang].noData}</div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[72vh] overflow-y-auto">
        {snapshot.lessons.map((l) => {
          const p = snapshot.lessonProgress.find((x) => x.day === l.day);
          const status = p?.status || 'LOCKED';
          const active = l.day === selectedDay;
          return (
            <button
              key={l.id}
              onClick={() => {
                setSelectedDay(l.day);
                setQuizFeedback(null);
                setAnswer('');
              }}
              className={`w-full text-left px-4 py-3 text-sm transition-colors flex items-center justify-between gap-2 ${
                active
                  ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172032]'
              }`}
            >
              <span className="truncate">
                <span className="font-mono text-xs tabular-nums mr-2">{String(l.day).padStart(2, '0')}</span>
                {lang === 'uz' ? l.titleUz : l.title}
              </span>
              {status === 'MASTERED' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : status === 'LOCKED' ? (
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <BookOpen className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Day {lesson.day} · {lesson.difficulty} · {lesson.estimatedMinutes} min · {progress?.status || 'LOCKED'}
            </div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? lesson.titleUz : lesson.title}
            </h2>
          </div>
          {safeExternalUrl(lesson.docsUrl) && (
            <a
              href={safeExternalUrl(lesson.docsUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              Microsoft Learn
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {isLocked ? (
          <div className="py-10 text-center space-y-2">
            <Lock className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'uz'
                ? `Avval ${lesson.day - 1}-kun darsini ${MASTERY_THRESHOLD}+ ball bilan topshiring.`
                : `Master Day ${lesson.day - 1} (score ${MASTERY_THRESHOLD}+) before unlocking this lesson.`}
            </p>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Nazariya' : 'Core Concept'}
              </h3>
              <p>{lesson.theory}</p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Hayotiy va tarmoq analogiyasi' : 'Real-World & Networking Analogy'}
              </h3>
              <p>{lesson.analogy}</p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">C# Example</h3>
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs overflow-x-auto font-mono">
                <code>{lesson.csharpExample}</code>
              </pre>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'PHP / Laravel bilan solishtirma' : 'PHP & Laravel Comparison'}
              </h3>
              <p>{lesson.laravelComparison}</p>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'uz' ? 'Amaliy mashq' : 'Practical Exercise'}
                </h3>
                <p>{lesson.exercise}</p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'uz' ? 'Keng tarqalgan xatolar' : 'Common Mistakes'}
                </h3>
                <ul className="list-disc pl-4 space-y-1">
                  {(lesson.commonMistakes || []).map((m: string, idx: number) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz'
                  ? `Bilim tekshiruvi (keyingi darsni ochish uchun ${MASTERY_THRESHOLD}+)`
                  : `Prerequisite Mastery Check (${MASTERY_THRESHOLD}+ unlocks next lesson)`}
              </h3>
              <p className="font-medium text-slate-800 dark:text-slate-200">{lesson.quizQuestion}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'uz' ? 'Maslahat' : 'Hint'}: {lesson.quizAnswerHint}
              </p>
              <textarea
                rows={3}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={lang === 'uz' ? 'Javobingizni yozing...' : 'Write your explanation or predicted output...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                onClick={submitMasteryCheck}
                disabled={grading || !answer.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {grading ? (lang === 'uz' ? 'Tekshirilmoqda...' : 'Grading...') : (lang === 'uz' ? 'Javobni baholash' : 'Check Mastery')}
              </button>
              {quizFeedback && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] space-y-1">
                  <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    Score: {quizFeedback.score}/100 (Gate: {MASTERY_THRESHOLD}%)
                  </div>
                  <p className="text-xs whitespace-pre-wrap">{quizFeedback.feedback}</p>
                </div>
              )}
            </section>

            <section className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz'
                  ? 'Feynman texnikasi: o‘z so‘zingiz bilan tushuntiring'
                  : 'Feynman Technique: Explain It Back'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'uz'
                  ? 'Bu mavzuni jargonsiz, oddiy amaliy misol bilan tushuntiring — AI mantiqiy bo‘shliqlarni topadi va kerak bo‘lsa SM-2 karta yaratadi.'
                  : 'Explain this topic in plain language with a practical example. AI checks for missing causal links and saves flashcards automatically.'}
              </p>
              <textarea
                rows={3}
                value={feynmanText}
                onChange={(e) => setFeynmanText(e.target.value)}
                placeholder={lang === 'uz' ? 'Oddiy tilda tushuntirish yozing...' : 'Explain the concept as if teaching a junior colleague...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={submitFeynmanCheck}
                disabled={feynmanBusy || feynmanText.trim().length < 10}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#172032] disabled:opacity-50"
              >
                {feynmanBusy
                  ? lang === 'uz'
                    ? 'Baholanmoqda...'
                    : 'Evaluating...'
                  : lang === 'uz'
                    ? 'Feynman tekshiruvi'
                    : 'Evaluate Explain-Back'}
              </button>
              {feynmanResult && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] space-y-2 text-xs">
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    Feynman: {feynmanResult.score}/100 · {feynmanResult.passed ? 'PASSED' : 'NEEDS REVISION'}
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{feynmanResult.clarityFeedback}</p>
                  {feynmanResult.missingLinks?.length > 0 && (
                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                      {feynmanResult.missingLinks.map((m: string, idx: number) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  )}
                  {feynmanResult.socraticFollowUp && (
                    <p className="font-medium text-blue-700 dark:text-blue-400">
                      {feynmanResult.socraticFollowUp}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export const AssignmentsView: React.FC<LearningProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onNavigate,
  onToast,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const startWork = async (id: string) => {
    setBusyId(id);
    try {
      await transitionAssignmentTransactional(ownerId, id, 'IN_PROGRESS');
      await onRefresh();
      onToast(lang === 'uz' ? 'Topshiriq boshlandi.' : 'Assignment moved to IN_PROGRESS.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Topshiriqlar' : 'Assignments'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          PENDING → IN_PROGRESS → SUBMITTED → REVIEWING → PASSED / NEEDS_REVISION
        </p>
      </div>

      {snapshot.assignments.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
          {COPY[lang].noData}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl">
          {snapshot.assignments.map((a) => (
            <div key={a.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {a.status} · Due {a.dueDate || '—'} · Attempts: {a.attempts || 0} {a.score ? `· Score: ${a.score}/100` : ''}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{a.title}</div>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">{a.prompt}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {a.status === 'PENDING' && (
                  <button
                    disabled={busyId === a.id}
                    onClick={() => startWork(a.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {lang === 'uz' ? 'Boshlash' : 'Start'}
                  </button>
                )}
                {a.status !== 'PASSED' && (
                  <button
                    onClick={() => onNavigate('code-review')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {lang === 'uz' ? 'Kod yuborish' : 'Submit for Review'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CodeReviewView: React.FC<LearningProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [code, setCode] = useState(`using System;\n\nclass Program\n{\n    static void Main()\n    {\n        Console.WriteLine($"NET: {Environment.Version}");\n    }\n}`);
  const [selectedAssignId, setSelectedAssignId] = useState<string>('');
  const [reviewMode, setReviewMode] = useState<'hint' | 'final'>('hint');
  const [attempts, setAttempts] = useState(0);
  const [running, setRunning] = useState(false);
  const [latestReview, setLatestReview] = useState<any>(null);

  const handleReview = async () => {
    if (!code.trim()) return;
    setRunning(true);
    try {
      const nextAttempt = attempts + 1;
      setAttempts(nextAttempt);
      const assign = snapshot.assignments.find((a) => a.id === selectedAssignId);
      const review = await apiFetch<any>('/api/ai/review', {
        method: 'POST',
        body: JSON.stringify({
          code,
          language: lang,
          assignmentTitle: assign?.title,
          assignmentPrompt: assign?.prompt,
          source: 'web',
          reviewMode,
          attemptNumber: nextAttempt,
        }),
      });
      setLatestReview(review);
      await saveCodeReviewResult(ownerId, code, review, assign?.id);
      if (assign && assign.status !== 'PASSED') {
        await transitionAssignmentTransactional(ownerId, assign.id, 'SUBMITTED');
        await transitionAssignmentTransactional(ownerId, assign.id, 'REVIEWING');
        await transitionAssignmentTransactional(ownerId, assign.id, review.verdict, review.score);
      }
      await recordDailyActivity(ownerId, {
        activeScore: review.verdict === 'PASSED' ? 3 : 1,
        codeReviews: 1,
        assignmentsPassed: assign && review.verdict === 'PASSED' ? 1 : 0,
      });
      if (review.criticalErrors?.length > 0) {
        await applyAutoMemoryUpdates(
          ownerId,
          {
            mistakes: review.criticalErrors.slice(0, 2).map((e: string) => ({
              topic: assign?.title || 'C# Code Review',
              summary: e,
              severity: 'high',
            })),
            flashcards: review.hints?.[0]
              ? [{ topic: 'Code Review Pitfall', front: `Fix: ${review.criticalErrors[0]}`, back: review.hints[0] }]
              : [],
          },
          'web',
          'code_review',
        );
      }
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'code_reviewer',
        model: review.model,
        estimatedTokens: review.estimatedTokens,
      });
      await writeAuditLog(ownerId, 'CODE_REVIEW_COMPLETED', `Score ${review.score}/100 (${reviewMode}, ${review.analysisMode})`);
      await onRefresh();
      onToast(
        lang === 'uz'
          ? `Tekshiruv yakunlandi: ${review.score}/100 (o'tish: ${MASTERY_THRESHOLD}%)`
          : `Review complete: ${review.score}/100 (${review.verdict}, gate: ${MASTERY_THRESHOLD}%)`,
        review.verdict === 'PASSED' ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'AI Kod Tekshiruvi (Hint-First + Diff)' : 'AI Code Review (Hint-First + Diff)'}
          </h2>
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {COPY[lang].staticAnalysisBanner}
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setReviewMode('hint')}
            className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              reviewMode === 'hint' ? 'bg-blue-600 text-white' : 'text-slate-500'
            }`}
          >
            {lang === 'uz' ? 'Hint-first' : 'Hint-First'}
          </button>
          <button
            type="button"
            onClick={() => setReviewMode('final')}
            className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              reviewMode === 'final' ? 'bg-blue-600 text-white' : 'text-slate-500'
            }`}
          >
            {lang === 'uz' ? 'Yakuniy Diff' : 'Final Diff'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? 'Bog\'liq topshiriq (ixtiyoriy)' : 'Link Assignment (optional)'}
            </label>
            <select
              value={selectedAssignId}
              onChange={(e) => setSelectedAssignId(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Standalone snippet</option>
              {snapshot.assignments.filter((a) => a.status !== 'PASSED').map((a) => (
                <option key={a.id} value={a.id}>{a.title}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={14}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 font-mono text-xs p-4 leading-relaxed"
          />
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={handleReview}
              disabled={running || !code.trim()}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {running ? (lang === 'uz' ? 'Tahlil qilinmoqda...' : 'Analyzing...') : COPY[lang].runReview}
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Gate: {MASTERY_THRESHOLD}% · Attempt #{attempts + 1}
            </span>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'uz' ? 'Natija' : 'Review Report'}
          </h3>
          {latestReview ? (
            <div className="space-y-4 text-sm">
              <div className="flex items-baseline justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {latestReview.score}/100
                </span>
                <span className={latestReview.verdict === 'PASSED' ? 'text-emerald-600 dark:text-emerald-400 font-medium text-xs' : 'text-amber-600 dark:text-amber-400 font-medium text-xs'}>
                  {latestReview.verdict} · {latestReview.reviewMode} · {latestReview.analysisMode}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{latestReview.sandboxNote}</p>
              {['strengths', 'criticalErrors', 'improvements', 'hints', 'requiredCorrections'].map((key) =>
                latestReview[key]?.length > 0 ? (
                  <div key={key} className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 capitalize">
                      {key.replace(/([A-Z])/g, ' $1')}
                    </div>
                    <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      {latestReview[key].map((item: string, idx: number) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
              {latestReview.laravelComparison && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'uz' ? 'Laravel → .NET taqqoslash: ' : 'Laravel → .NET Parallel: '}
                  </span>
                  {latestReview.laravelComparison}
                </div>
              )}
              {latestReview.complexityAnalysis && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Complexity: </span>
                  {latestReview.complexityAnalysis}
                </div>
              )}
              {latestReview.securityNotes && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Security: </span>
                  {latestReview.securityNotes}
                </div>
              )}
            </div>
          ) : snapshot.codeReviews.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {snapshot.codeReviews.slice(0, 5).map((r) => (
                <div key={r.id} className="py-3 space-y-1">
                  <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {r.score}/100 · {r.verdict || r.analysisMode}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">{r.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">{COPY[lang].noData}</p>
          )}
        </div>
      </div>

      {/* Before / After Diff Viewer (only rendered in Final Diff mode) */}
      {latestReview?.diff?.length > 0 && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'uz' ? 'Oldingi va yaxshilangan kod (Diff)' : 'Before / After Code Diff'}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'uz' ? '− Eski · + Tavsiya' : '− Removed · + Suggested'}
            </span>
          </div>
          <div className="overflow-x-auto bg-slate-950 text-xs font-mono leading-relaxed p-3">
            {latestReview.diff.map((line: any, idx: number) => (
              <div
                key={idx}
                className={`px-2 whitespace-pre ${
                  line.type === 'removed'
                    ? 'bg-red-950/60 text-red-200'
                    : line.type === 'added'
                      ? 'bg-emerald-950/60 text-emerald-200'
                      : 'text-slate-300'
                }`}
              >
                <span className="inline-block w-5 select-none opacity-60">
                  {line.type === 'removed' ? '-' : line.type === 'added' ? '+' : ' '}
                </span>
                {line.text}
              </div>
            ))}
          </div>
          {latestReview.changeExplanations?.length > 0 && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'uz' ? 'Nega o‘zgartirildi:' : 'Why these changes matter:'}
              </div>
              <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                {latestReview.changeExplanations.map((c: string, i: number) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export const ExaminationsView: React.FC<LearningProps> = ({
  ownerId,
  lang,
  snapshot,
  onRefresh,
  onToast,
}) => {
  const [topic, setTopic] = useState('Days 1–7: CLR, Types, Operators, Control Flow, Strings & Methods');
  const [questions, setQuestions] = useState('');
  const [answers, setAnswers] = useState('');
  const [busy, setBusy] = useState(false);

  const generateExam = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ reply: string; model: string; estimatedTokens: number; latencyMs: number }>(
        '/api/ai/orchestrate',
        {
          method: 'POST',
          body: JSON.stringify({
            message: `Generate a rigorous 4-question examination (including 1 code output prediction and 1 debugging task) covering: ${topic}. Do not include answers yet.`,
            preferredAgent: 'examination_agent',
            language: lang,
          }),
        },
      );
      setQuestions(res.reply);
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'examination_agent',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const gradeExam = async () => {
    if (!answers.trim() || !questions.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ reply: string; model: string; estimatedTokens: number; latencyMs: number }>(
        '/api/ai/orchestrate',
        {
          method: 'POST',
          body: JSON.stringify({
            message: `Grade this exam fairly. Start with "SCORE: <0-100>".\n\nExam:\n${questions}\n\nStudent Answers:\n${answers}`,
            preferredAgent: 'examination_agent',
            language: lang,
          }),
        },
      );
      const m = res.reply.match(/SCORE:\s*(\d{1,3})/i);
      const score = m ? Math.min(100, Math.max(0, Number(m[1]))) : 70;
      await createOwnerDoc('examResults', ownerId, `${ownerId}_exam_${Date.now()}`, {
        examId: topic.slice(0, 64),
        score,
        passed: score >= 85,
        feedback: res.reply.slice(0, 4000),
      });
      await recordApiUsageAndExecution({
        ownerId,
        service: 'gemini',
        agentKey: 'examination_agent',
        model: res.model,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
      });
      await onRefresh();
      onToast(
        lang === 'uz'
          ? `Imtihon baholandi: ${score}/100 (o'tish: 85%)`
          : `Exam graded: ${score}/100 (pass: 85%)`,
        score >= 85 ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Imtihonlar' : 'Examinations'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'uz' ? 'AI tomonidan tayyorlangan va baholangan real imtihonlar.' : 'Generate diagnostic examinations and save graded outcomes to Firestore.'}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            onClick={generateExam}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            {lang === 'uz' ? 'Imtihon tuzish' : 'Generate Exam'}
          </button>
        </div>

        {questions && (
          <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="text-sm whitespace-pre-wrap text-slate-800 dark:text-slate-200">{questions}</div>
            <textarea
              rows={6}
              value={answers}
              onChange={(e) => setAnswers(e.target.value)}
              placeholder={lang === 'uz' ? 'Javoblaringizni raqamlab yozing...' : 'Type your numbered answers here...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3.5 py-2.5 text-sm"
            />
            <button
              onClick={gradeExam}
              disabled={busy || !answers.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {lang === 'uz' ? 'Baholash' : 'Submit & Grade'}
            </button>
          </div>
        )}
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Imtihon tarixi' : 'Recorded Results'}
        </h3>
        {snapshot.examResults.length === 0 ? (
          <p className="text-sm text-slate-500">{COPY[lang].noData}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {snapshot.examResults.map((er) => (
              <div key={er.id} className="py-3 space-y-1">
                <div className="flex justify-between font-mono text-xs tabular-nums">
                  <span className="text-slate-900 dark:text-slate-100">{er.examId}</span>
                  <span className={er.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                    {er.score}/100 · {er.passed ? 'PASSED' : 'RETRY'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap">{er.feedback}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const SkillAnalyticsView: React.FC<LearningProps> = ({ lang, snapshot }) => {
  const data = snapshot.skillMastery.map((s) => ({
    name: s.skill,
    score: Number(s.score) || 0,
    evidence: Number(s.evidenceCount) || 0,
  }));

  const hasEvidence = data.some((d) => d.score > 0 || d.evidence > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'uz' ? 'Ko\'nikma tahlili' : 'Skill Analytics'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'uz'
            ? 'Faqat real Firestore natijalaridan hisoblangan ko\'rsatkichlar.'
            : 'Computed strictly from recorded Firestore lesson, review, and examination evidence.'}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-6">
        {!hasEvidence ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'uz'
                ? 'Hali baholangan natijalar yo\'q. Birinchi dars va kod tekshiruvini yakunlang.'
                : 'No mastery evidence recorded yet. Complete Day 1 and submit a code review to populate live skill bars.'}
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1E293B',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="score" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.map((d) => (
          <div key={d.name} className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{d.name}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Evidence: {d.evidence}</div>
            </div>
            <span className="font-mono text-lg tabular-nums text-slate-900 dark:text-slate-100">{d.score}%</span>
          </div>
        ))}
      </div>
    </div>
  );
};
