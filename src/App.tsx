/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertCircle, Copy, ExternalLink, LogOut, Menu, Moon, RefreshCw, Sun, X } from 'lucide-react';
import {
  auth,
  formatAuthError,
  googleProvider,
  testFirestoreConnection,
  type FormattedAuthError,
} from './lib/firebase';
import {
  ensureUserProfile,
  initializeOwnerWorkspace,
  loadWorkspaceSnapshot,
  savePreferences,
  type WorkspaceSnapshot,
} from './lib/firestoreStore';
import { COPY, getPageLabel, NAV_GROUPS, type PageId, type UILanguage } from './lib/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  AssignmentsView,
  CodeReviewView,
  ExaminationsView,
  LessonsView,
  OverviewView,
  RoadmapView,
  SkillAnalyticsView,
  TodayPlanView,
} from './components/views/LearningViews';
import {
  AgentsView,
  CalendarView,
  CareerCenterView,
  FocusSessionsView,
  GithubPortfolioView,
  MemoryView,
  ProjectIdeasView,
} from './components/views/EngineeringViews';
import {
  FlashcardsView,
  MockInterviewView,
} from './components/views/PedagogyViews';
import {
  ApiUsageView,
  AuditLogsView,
  IntegrationsView,
  NotificationsView,
  SettingsView,
  SystemHealthView,
} from './components/views/SystemViews';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<FormattedAuthError | null>(null);
  const [page, setPage] = useState<PageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState<UILanguage>(() =>
    localStorage.getItem('axon_lang') === 'uz' ? 'uz' : 'en',
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('axon_theme') === 'light' ? 'light' : 'dark',
  );
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const isInIframe = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const showToast = useCallback((msg: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 4000);
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('axon_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('axon_lang', lang);
  }, [lang]);

  // Startup Firestore connectivity probe
  useEffect(() => {
    testFirestoreConnection().catch(() => undefined);
  }, []);

  const refreshWorkspace = useCallback(async (uid?: string) => {
    const targetUid = uid || auth.currentUser?.uid;
    if (!targetUid) return;
    setLoadingData(true);
    setWorkspaceError(null);
    try {
      const snap = await loadWorkspaceSnapshot(targetUid);
      setSnapshot(snap);
      if (snap.initialized) {
        setTheme(snap.preferences.theme);
        setLang(snap.preferences.uiLanguage);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setWorkspaceError(msg);
      showToast(msg, 'error');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  const loadAuthenticatedUser = useCallback(
    async (u: User) => {
      setLoadingData(true);
      setWorkspaceError(null);
      try {
        await ensureUserProfile(u);
        await refreshWorkspace(u.uid);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setWorkspaceError(msg);
        setLoadingData(false);
        showToast(msg, 'error');
      }
    },
    [refreshWorkspace, showToast],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        setAuthError(null);
        await loadAuthenticatedUser(u);
      } else {
        setSnapshot(null);
        setWorkspaceError(null);
      }
    });
    return unsub;
  }, [loadAuthenticatedUser]);

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      const formatted = formatAuthError(err, lang);
      setAuthError(formatted);
      showToast(`${formatted.message} (${formatted.code})`, 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyHostname = async () => {
    try {
      await navigator.clipboard.writeText(currentHost);
      showToast(lang === 'uz' ? 'Domen nusxalandi!' : 'Domain copied!', 'success');
    } catch {
      showToast(currentHost, 'info');
    }
  };

  const toastBanner = toast ? (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-xs font-medium shadow-lg break-words ${
        toast.tone === 'error'
          ? 'bg-red-950 border-red-800 text-red-100'
          : toast.tone === 'success'
            ? 'bg-emerald-950 border-emerald-800 text-emerald-100'
            : 'bg-slate-900 border-slate-700 text-slate-100'
      }`}
    >
      {toast.msg}
    </div>
  ) : null;

  const handleInitialize = async () => {
    if (!user) return;
    setInitializing(true);
    try {
      await initializeOwnerWorkspace(user.uid);
      await refreshWorkspace(user.uid);
      showToast(lang === 'uz' ? 'Ish maydoni tayyor!' : 'Workspace initialized!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setInitializing(false);
    }
  };

  const handleThemeChange = async (next: 'dark' | 'light') => {
    setTheme(next);
    if (user && snapshot?.initialized) {
      await savePreferences(user.uid, { theme: next }).catch(() => undefined);
      setSnapshot((s) => (s ? { ...s, preferences: { ...s.preferences, theme: next } } : s));
    }
  };

  const handleLangChange = async (next: UILanguage) => {
    setLang(next);
    if (user && snapshot?.initialized) {
      await savePreferences(user.uid, { uiLanguage: next }).catch(() => undefined);
      setSnapshot((s) => (s ? { ...s, preferences: { ...s.preferences, uiLanguage: next } } : s));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F17] text-sm text-slate-500">
        Loading AXON Mentor AI...
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
          <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <span className="text-base font-semibold tracking-tight whitespace-nowrap shrink-0 font-[var(--font-display)]">
              AXON Mentor AI
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setLang(lang === 'en' ? 'uz' : 'en')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? 'UZ' : 'EN'}
              </button>
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 rounded-md border border-slate-200 dark:border-slate-800"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          <main className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-2xl p-8 space-y-5">
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight">{COPY[lang].signInTitle}</h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {COPY[lang].signInSubtitle}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 p-3.5 space-y-2 text-xs text-red-800 dark:text-red-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold">{authError.message}</p>
                      <p className="text-red-700/90 dark:text-red-200/80 leading-relaxed">
                        {authError.hint}
                      </p>
                      <p className="font-mono text-[11px] opacity-80 break-all">
                        {lang === 'uz' ? 'Xato kodi' : 'Error code'}: {authError.code}
                      </p>
                    </div>
                  </div>
                  {authError.showHostname && currentHost && (
                    <button
                      type="button"
                      onClick={handleCopyHostname}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 font-mono text-[11px]"
                    >
                      <Copy className="w-3 h-3" />
                      {currentHost}
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {signingIn
                  ? lang === 'uz'
                    ? 'Google oynasi ochilmoqda...'
                    : 'Opening Google Sign-In...'
                  : COPY[lang].signInButton}
              </button>

              {(isInIframe || authError?.suggestNewTab) && currentUrl && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] p-3 text-xs text-slate-600 dark:text-slate-400 space-y-2">
                  <p className="leading-relaxed">
                    {lang === 'uz'
                      ? 'Agar ichki ko\'rish oynasida (iframe) Google popup bloklansa, ilovani yangi tabda ochib kiring.'
                      : 'If the preview iframe blocks the Google popup, open this app in a standalone browser tab to sign in.'}
                  </p>
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {lang === 'uz' ? 'Yangi tabda ochish' : 'Open in new tab'}
                  </a>
                </div>
              )}

              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                {COPY[lang].ownerOnlyNotice}
              </p>
            </div>
          </main>
          {toastBanner}
        </div>
      </ErrorBoundary>
    );
  }

  if (workspaceError && !snapshot) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F17] p-6">
          <div className="max-w-lg w-full border border-red-200 dark:border-red-900/70 bg-white dark:bg-[#111827] rounded-2xl p-8 space-y-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'uz'
                    ? 'Akkauntga kirildi, lekin bazani yuklashda xatolik'
                    : 'Signed in, but failed to load workspace'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
                  {user.email}
                </p>
                <p className="text-xs font-mono text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg p-3 break-all">
                  {workspaceError}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => loadAuthenticatedUser(user)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <RefreshCw className="w-4 h-4" />
                {lang === 'uz' ? 'Qayta urinish' : 'Retry'}
              </button>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                {COPY[lang].signOut}
              </button>
            </div>
          </div>
          {toastBanner}
        </div>
      </ErrorBoundary>
    );
  }

  if (!snapshot || loadingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F17] text-sm text-slate-500">
        {lang === 'uz'
          ? 'Cloud Firestore ish maydoni yuklanmoqda...'
          : 'Loading workspace from Cloud Firestore...'}
        {toastBanner}
      </div>
    );
  }

  if (!snapshot.initialized) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F17] p-6">
          <div className="max-w-lg w-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-2xl p-8 space-y-6">
            <div className="space-y-2">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                {COPY[lang].initializeTitle}
              </h1>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {COPY[lang].initializeDesc}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleInitialize}
                disabled={initializing}
                className="flex-1 py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {initializing ? COPY[lang].initializing : COPY[lang].initializeButton}
              </button>
              <button
                onClick={() => signOut(auth)}
                className="py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                {COPY[lang].signOut}
              </button>
            </div>
          </div>
          {toastBanner}
        </div>
      </ErrorBoundary>
    );
  }

  const commonProps = {
    ownerId: user.uid,
    lang,
    snapshot,
    onRefresh: () => refreshWorkspace(user.uid),
    onNavigate: (p: PageId) => {
      setPage(p);
      setMobileMenuOpen(false);
    },
    onToast: showToast,
    onThemeChange: handleThemeChange,
    onLangChange: handleLangChange,
  };

  const renderPage = () => {
    switch (page) {
      case 'overview':
        return <OverviewView {...commonProps} />;
      case 'today':
        return <TodayPlanView {...commonProps} />;
      case 'roadmap':
        return <RoadmapView {...commonProps} />;
      case 'lessons':
        return <LessonsView {...commonProps} />;
      case 'assignments':
        return <AssignmentsView {...commonProps} />;
      case 'code-review':
        return <CodeReviewView {...commonProps} />;
      case 'examinations':
        return <ExaminationsView {...commonProps} />;
      case 'flashcards':
        return <FlashcardsView {...commonProps} />;
      case 'mock-interview':
        return <MockInterviewView {...commonProps} />;
      case 'analytics':
        return <SkillAnalyticsView {...commonProps} />;
      case 'github':
        return <GithubPortfolioView {...commonProps} />;
      case 'agents':
        return <AgentsView {...commonProps} />;
      case 'memory':
        return <MemoryView {...commonProps} />;
      case 'focus':
        return <FocusSessionsView {...commonProps} />;
      case 'calendar':
        return <CalendarView {...commonProps} />;
      case 'career':
        return <CareerCenterView {...commonProps} />;
      case 'ideas':
        return <ProjectIdeasView {...commonProps} />;
      case 'notifications':
        return <NotificationsView {...commonProps} />;
      case 'integrations':
        return <IntegrationsView {...commonProps} />;
      case 'usage':
        return <ApiUsageView {...commonProps} />;
      case 'health':
        return <SystemHealthView {...commonProps} />;
      case 'audit':
        return <AuditLogsView {...commonProps} />;
      case 'settings':
        return <SettingsView {...commonProps} />;
      default:
        return <OverviewView {...commonProps} />;
    }
  };

  const SidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          onClick={() => {
            setPage('overview');
            setMobileMenuOpen(false);
          }}
          className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          AXON Mentor AI
        </button>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelEn} className="space-y-1">
            <div className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-1.5">
              {lang === 'uz' ? group.labelUz : group.labelEn}
            </div>
            {group.items.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setPage(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-blue-600/10 text-blue-700 dark:text-blue-400 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#172032] hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {lang === 'uz' ? item.labelUz : item.labelEn}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <div className="px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
          {user.email}
        </div>
        <button
          onClick={() => signOut(auth)}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#172032] hover:text-slate-900 dark:hover:text-slate-100"
        >
          <LogOut className="w-3.5 h-3.5" />
          {COPY[lang].signOut}
        </button>
      </div>
    </div>
  );

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {SidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-64 max-w-[80vw] h-full z-10">{SidebarContent}</div>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="h-14 sticky top-0 z-30 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {getPageLabel(page, lang)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5">
                {(['en', 'uz'] as const).map((l) => (
                  <button
                    key={l}
                    onClick={() => handleLangChange(l)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      lang === l ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
              <button
                onClick={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172032]"
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-8 max-w-6xl w-full mx-auto">
            {renderPage()}
          </main>
        </div>

        {toastBanner}
      </div>
    </ErrorBoundary>
  );
}
