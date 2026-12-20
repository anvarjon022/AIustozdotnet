import React, { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { BackgroundBeams } from './ui/background-beams';
import { PixelGoogleButton } from './ui/pixel-google-button';
import { COPY, type UILanguage } from '../lib/i18n';

interface AuthErrorInfo {
  code: string;
  message: string;
  hint: string;
  showHostname?: boolean;
  suggestNewTab?: boolean;
}

interface NeuralLoginScreenProps {
  lang?: UILanguage;
  theme?: 'dark' | 'light';
  signingIn: boolean;
  signInSuccess?: boolean;
  authError: AuthErrorInfo | null;
  currentHost: string;
  currentUrl: string;
  isInIframe?: boolean;
  onToggleLang?: () => void;
  onToggleTheme?: () => void;
  onSignIn: () => void;
  onCopyHostname: () => void;
  onDismissError?: () => void;
}

const ALERT_GLYPHS = '01#@$%&*+=/<>[]_X';
const DENIED_TITLE = 'ACCESS DENIED';

export const NeuralLoginScreen: React.FC<NeuralLoginScreenProps> = ({
  signingIn,
  signInSuccess = false,
  authError,
  onSignIn,
  onDismissError,
}) => {
  const loginLang: UILanguage = 'uz';
  const loginTheme = 'dark' as const;
  const [titleText, setTitleText] = useState(DENIED_TITLE);
  const dismissRef = useRef(onDismissError);
  dismissRef.current = onDismissError;

  // Hacker glyph-scramble decode when ACCESS DENIED appears
  useEffect(() => {
    if (!authError) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTitleText(DENIED_TITLE);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 480;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const locked = Math.floor(progress * DENIED_TITLE.length);
      let next = '';
      for (let i = 0; i < DENIED_TITLE.length; i++) {
        const ch = DENIED_TITLE[i];
        if (ch === ' ' || i < locked) {
          next += ch;
        } else {
          next += ALERT_GLYPHS[Math.floor(Math.random() * ALERT_GLYPHS.length)];
        }
      }
      setTitleText(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setTitleText(DENIED_TITLE);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [authError]);

  // Automatically dismiss the ACCESS DENIED overlay after 10 seconds
  useEffect(() => {
    if (!authError) return;
    const timer = window.setTimeout(() => {
      dismissRef.current?.();
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [authError]);

  return (
    <div className="dark relative min-h-screen w-full overflow-hidden bg-neutral-950 text-neutral-100 flex flex-col antialiased">
      {/* Background blurs and dims when ACCESS DENIED overlay is active */}
      <div
        className={`relative flex-1 flex flex-col min-h-screen transition-all duration-300 ${
          authError ? 'blur-[8px] scale-[0.985] opacity-40 pointer-events-none select-none' : ''
        }`}
      >
        {/* Official @aceternity/background-beams component */}
        <BackgroundBeams className="opacity-100" />

        {/* Minimal top bar */}
        <header className="relative z-10 flex items-center justify-between px-6 py-5">
          <span className="text-sm font-semibold tracking-[0.14em] uppercase font-[var(--font-display)] text-neutral-200 whitespace-nowrap shrink-0">
            AXON Mentor AI
          </span>
        </header>

        {/* Centered glass login panel */}
        <main className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-[410px] axon-card-enter rounded-2xl border border-neutral-800/90 bg-neutral-950/72 backdrop-blur-xl p-8 sm:p-9 space-y-6 shadow-[0_28px_90px_-18px_rgba(0,0,0,0.85)]">
            <div className="text-center space-y-2.5">
              <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-b from-neutral-100 to-neutral-500 bg-clip-text text-transparent">
                {COPY[loginLang].signInTitle}
              </h1>
              <p className="text-sm leading-relaxed text-balance text-neutral-400">
                {COPY[loginLang].signInSubtitle}
              </p>
            </div>

            {/* Hacker Pixel Matrix Google Sign-In Button matching BackgroundBeams palette */}
            <PixelGoogleButton
              label={COPY[loginLang].signInButton}
              loadingLabel="Tasdiqlanmoqda..."
              successLabel="Ruxsat berildi [OK]"
              loading={signingIn}
              success={signInSuccess}
              theme={loginTheme}
              onClick={onSignIn}
            />

            <p className="inline-flex w-full items-center justify-center gap-1.5 text-[11px] font-mono text-center text-neutral-400">
              <Lock className="w-3 h-3 shrink-0 opacity-80" />
              <span>Author Olimjonov Anvarjon</span>
            </p>
          </div>
        </main>
      </div>

      {/* Minimal full-screen ACCESS DENIED overlay — auto-clears after 10 seconds */}
      {authError && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center bg-[#070204]/78 backdrop-blur-md animate-[axon-card-enter_0.25s_ease-out_both]"
        >
          <h2 className="font-mono text-4xl sm:text-6xl font-extrabold tracking-[0.14em] text-red-500 drop-shadow-[0_0_28px_rgba(239,68,68,0.85)] select-none">
            {titleText}
          </h2>
          <p className="mt-3 font-mono text-sm sm:text-base tracking-[0.06em] text-red-200/85">
            Vakolatingiz yo‘q
          </p>
        </div>
      )}
    </div>
  );
};
