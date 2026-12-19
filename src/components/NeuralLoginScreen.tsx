import React from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Copy,
  ExternalLink,
  Moon,
  Sun,
} from 'lucide-react';
import { BackgroundBeams } from './ui/background-beams';
import { COPY, type UILanguage } from '../lib/i18n';

interface AuthErrorInfo {
  code: string;
  message: string;
  hint: string;
  showHostname?: boolean;
  suggestNewTab?: boolean;
}

interface NeuralLoginScreenProps {
  lang: UILanguage;
  theme: 'dark' | 'light';
  signingIn: boolean;
  authError: AuthErrorInfo | null;
  currentHost: string;
  currentUrl: string;
  isInIframe: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onCopyHostname: () => void;
}

export const NeuralLoginScreen: React.FC<NeuralLoginScreenProps> = ({
  lang,
  theme,
  signingIn,
  authError,
  currentHost,
  currentUrl,
  isInIframe,
  onToggleLang,
  onToggleTheme,
  onSignIn,
  onCopyHostname,
}) => {
  const isDark = theme === 'dark';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col antialiased">
      {/* Official @aceternity/background-beams component */}
      <BackgroundBeams className={isDark ? 'opacity-100' : 'opacity-65 invert'} />

      {/* Minimal top bar */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <span className="text-sm font-semibold tracking-[0.14em] uppercase font-[var(--font-display)] text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0">
          AXON Mentor AI
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300/80 dark:border-neutral-800 bg-white/75 dark:bg-neutral-900/75 backdrop-blur-md hover:border-cyan-500/60 transition-colors whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'UZ' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-neutral-300/80 dark:border-neutral-800 bg-white/75 dark:bg-neutral-900/75 backdrop-blur-md hover:border-cyan-500/60 transition-colors"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Centered glass login panel */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-[410px] axon-card-enter rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white/80 dark:bg-neutral-950/72 backdrop-blur-xl p-8 sm:p-9 space-y-6 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.2)] dark:shadow-[0_28px_90px_-18px_rgba(0,0,0,0.85)]">
          <div className="text-center space-y-2.5">
            <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-b from-neutral-900 to-neutral-600 dark:from-neutral-100 dark:to-neutral-500 bg-clip-text text-transparent">
              {COPY[lang].signInTitle}
            </h1>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              {COPY[lang].signInSubtitle}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/95 dark:bg-red-950/60 p-3.5 space-y-2 text-xs text-red-800 dark:text-red-200"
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
                  onClick={onCopyHostname}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 font-mono text-[11px]"
                >
                  <Copy className="w-3 h-3" />
                  {currentHost}
                </button>
              )}
            </div>
          )}

          {/* Animated Liquid Curtain + Twin Laser Rails Google Sign-In Button */}
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="axon-cyber-btn group relative w-full h-13 rounded-xl border border-neutral-300/80 dark:border-neutral-700/80 bg-neutral-950 dark:bg-neutral-900 text-white font-semibold text-sm overflow-hidden transition-all duration-300 hover:border-cyan-400/80 hover:shadow-[0_14px_40px_-10px_rgba(99,68,245,0.55)] active:scale-[0.985] disabled:opacity-65 disabled:cursor-not-allowed flex items-center justify-between px-4"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#18CCFC] via-[#6344F5] to-[#AE48FF] -translate-x-[101%] group-hover:translate-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            <span
              aria-hidden="true"
              className="axon-laser-top pointer-events-none absolute top-0 left-0 h-[2px] w-24 bg-gradient-to-r from-transparent via-[#18CCFC] to-transparent"
            />
            <span
              aria-hidden="true"
              className="axon-laser-bottom pointer-events-none absolute bottom-0 right-0 h-[2px] w-24 bg-gradient-to-r from-transparent via-[#AE48FF] to-transparent"
            />

            <span className="relative z-10 flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3">
                {signingIn ? (
                  <span className="w-4 h-4 rounded-full border-2 border-neutral-300 border-t-indigo-600 animate-spin" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                    />
                    <path
                      fill="#34A853"
                      d="M3.6 7.3l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 4.8z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M12 21.5c2.5 0 4.7-.8 6.2-2.3l-3-2.5c-.8.6-1.9 1.1-3.2 1.1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.5 3 4.8 5.3 8.8 5.3z"
                    />
                    <path
                      fill="#4285F4"
                      d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.4-2.3 3.1l3 2.5c1.8-1.6 2.9-4.1 2.9-7.9z"
                    />
                  </svg>
                )}
              </span>
              <span className="truncate">
                {signingIn
                  ? lang === 'uz'
                    ? 'Google oynasi ochilmoqda...'
                    : 'Opening Google Sign-In...'
                  : COPY[lang].signInButton}
              </span>
            </span>

            {!signingIn && (
              <span className="relative z-10 w-8 h-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-white/20">
                <ArrowUpRight className="w-4 h-4 text-cyan-200 group-hover:text-white transition-colors" />
              </span>
            )}
          </button>

          {(isInIframe || authError?.suggestNewTab) && currentUrl && (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-neutral-900/80 p-3 text-xs text-neutral-600 dark:text-neutral-400 space-y-2">
              <p className="leading-relaxed">
                {lang === 'uz'
                  ? 'Agar ichki ko\'rish oynasida (iframe) Google popup bloklansa, ilovani yangi tabda ochib kiring.'
                  : 'If the preview iframe blocks the Google popup, open this app in a standalone browser tab to sign in.'}
              </p>
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {lang === 'uz' ? 'Yangi tabda ochish' : 'Open in new tab'}
              </a>
            </div>
          )}

          <p className="text-[11px] font-mono text-center text-neutral-500 dark:text-neutral-400">
            {lang === 'uz'
              ? 'Faqat dasturchi.info@gmail.com uchun'
              : 'Restricted to dasturchi.info@gmail.com'}
          </p>
        </div>
      </main>
    </div>
  );
};
