import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

interface PixelGoogleButtonProps {
  label: string;
  loadingLabel: string;
  successLabel?: string;
  loading?: boolean;
  success?: boolean;
  disabled?: boolean;
  theme?: 'dark' | 'light';
  onClick: () => void;
  className?: string;
}

interface PixelCell {
  x: number;
  y: number;
  col: number;
  row: number;
  heat: number;
  phase: number;
  speed: number;
  jitter: number;
  colorIdx: number;
}

interface RainDrop {
  col: number;
  y: number;
  speed: number;
  length: number;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

// Hacker matrix palette matched exactly to @aceternity/background-beams
const HACKER_COLORS: Array<[number, number, number]> = [
  [24, 204, 252], // #18CCFC cyan
  [99, 68, 245],  // #6344F5 indigo
  [174, 72, 255], // #AE48FF violet
  [56, 189, 248], // #38BDF8 sky sparkle
];

const GLYPHS = '01#@$%&*+=/<>[]_';

/**
 * Hacker-style Pixel Matrix Google Sign-In button.
 * Combines a crisp LED pixel matrix with falling matrix rain drips, pointer-tracking
 * emerald/cyan ignition, dual click shockwave ripples, a monospace glyph-scramble
 * decode effect on hover, high-speed scanning while loading, and an emerald check swap.
 */
export const PixelGoogleButton: React.FC<PixelGoogleButtonProps> = ({
  label,
  loadingLabel,
  successLabel,
  loading = false,
  success = false,
  disabled = false,
  onClick,
  className,
}) => {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -999, y: -999, active: false });
  const ripplesRef = useRef<RippleWave[]>([]);
  const loadingRef = useRef(loading);
  const successRef = useRef(success);
  const scrambleRafRef = useRef<number | null>(null);

  loadingRef.current = loading;
  successRef.current = success;

  const baseText = (
    success ? successLabel || label : loading ? loadingLabel : label
  ).toUpperCase();

  const [displayText, setDisplayText] = useState(baseText);

  useEffect(() => {
    setDisplayText(baseText);
  }, [baseText]);

  useEffect(() => {
    return () => {
      if (scrambleRafRef.current) window.cancelAnimationFrame(scrambleRafRef.current);
    };
  }, []);

  const triggerScramble = () => {
    if (loading || success) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    if (scrambleRafRef.current) window.cancelAnimationFrame(scrambleRafRef.current);

    const target = label.toUpperCase();
    const start = performance.now();
    const duration = 340;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const locked = Math.floor(progress * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        const ch = target[i];
        if (ch === ' ' || i < locked) {
          out += ch;
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }
      setDisplayText(out);
      if (progress < 1) {
        scrambleRafRef.current = window.requestAnimationFrame(step);
      } else {
        setDisplayText(target);
        scrambleRafRef.current = null;
      }
    };

    scrambleRafRef.current = window.requestAnimationFrame(step);
  };

  useEffect(() => {
    const button = buttonRef.current;
    const canvas = canvasRef.current;
    if (!button || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let pixels: PixelCell[] = [];
    let drops: RainDrop[] = [];

    const CELL_STEP = 6;
    const PIXEL_SIZE = 4;

    const buildGrid = () => {
      const rect = button.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(160, Math.round(rect.width));
      height = Math.max(48, Math.round(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.floor(width / CELL_STEP) + 1;
      rows = Math.floor(height / CELL_STEP) + 1;
      const offsetX = Math.floor((width - (cols * CELL_STEP - 2)) * 0.5);
      const offsetY = Math.floor((height - (rows * CELL_STEP - 2)) * 0.5);

      const nextPixels: PixelCell[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          nextPixels.push({
            x: offsetX + c * CELL_STEP,
            y: offsetY + r * CELL_STEP,
            col: c,
            row: r,
            heat: 0,
            phase: Math.random() * Math.PI * 2,
            speed: 2.2 + Math.random() * 4.8,
            jitter: 0.72 + Math.random() * 0.58,
            colorIdx: (c * 3 + r) % 4,
          });
        }
      }
      pixels = nextPixels;

      // Subtle vertical matrix rain streams across the button
      const dropCount = Math.max(8, Math.floor(cols * 0.28));
      const nextDrops: RainDrop[] = [];
      for (let i = 0; i < dropCount; i++) {
        nextDrops.push({
          col: Math.floor(Math.random() * cols),
          y: Math.random() * rows,
          speed: 0.08 + Math.random() * 0.16,
          length: 2.5 + Math.random() * 3.5,
        });
      }
      drops = nextDrops;
    };

    const renderFrame = (timeMs: number) => {
      const t = timeMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      const ptr = pointerRef.current;
      const ripples = ripplesRef.current;
      const isLoading = loadingRef.current;
      const isSuccess = successRef.current;

      // Advance matrix rain drops
      if (!prefersReduced) {
        const mult = isLoading ? 2.4 : 1;
        for (const d of drops) {
          d.y += d.speed * mult;
          if (d.y - d.length > rows + 1) {
            d.col = Math.floor(Math.random() * cols);
            d.y = -Math.random() * 3;
            d.speed = 0.08 + Math.random() * 0.18;
          }
        }
      }

      // Advance click shockwave ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].radius += prefersReduced ? 18 : 11;
        ripples[i].alpha *= prefersReduced ? 0.85 : 0.945;
        if (ripples[i].radius > ripples[i].maxRadius + 24 || ripples[i].alpha < 0.03) {
          ripples.splice(i, 1);
        }
      }

      const hoverRadius = 74;

      for (const px of pixels) {
        let targetHeat = 0.06;
        let isHotCore = false;

        // Ambient low-glow terminal grid flicker
        if (!prefersReduced) {
          const spark = Math.pow(
            0.5 + 0.5 * Math.sin(t * px.speed * 0.9 + px.phase * 2.4),
            10,
          );
          targetHeat = 0.06 + spark * 0.32;

          // Matrix rain intensity contribution
          for (const d of drops) {
            if (d.col === px.col) {
              const dist = d.y - px.row;
              if (dist >= 0 && dist < d.length) {
                const rainHeat = (1 - dist / d.length) * 0.78;
                if (rainHeat > targetHeat) targetHeat = rainHeat;
                if (dist < 0.9) isHotCore = true;
              }
            }
          }
        } else {
          targetHeat = 0.1;
        }

        // Pointer proximity ignition (emerald + cyan + bright core)
        if (ptr.active) {
          const d = Math.hypot(px.x + 2 - ptr.x, px.y + 2 - ptr.y);
          if (d < hoverRadius) {
            const norm = 1 - d / hoverRadius;
            const boost = Math.pow(norm, 1.15) * px.jitter;
            if (boost > targetHeat) targetHeat = Math.min(1, boost);
            if (d < 18) isHotCore = true;
          }
        }

        // Dual expanding shockwave rings on click
        for (const rp of ripples) {
          const d = Math.hypot(px.x + 2 - rp.x, px.y + 2 - rp.y);
          const primaryEdge = Math.abs(d - rp.radius);
          if (primaryEdge < 20) {
            const wave = (1 - primaryEdge / 20) * rp.alpha * 1.4;
            if (wave > targetHeat) targetHeat = Math.min(1, wave);
            if (primaryEdge < 7 && rp.alpha > 0.3) isHotCore = true;
          }
          const echoEdge = Math.abs(d - (rp.radius - 26));
          if (rp.radius > 28 && echoEdge < 12) {
            const echo = (1 - echoEdge / 12) * rp.alpha * 0.65;
            if (echo > targetHeat) targetHeat = Math.min(1, echo);
          }
        }

        // Fast cyber scanner sweep + heavy pixel twinkle while loading
        if (isLoading && !prefersReduced) {
          const twinkle = Math.pow(
            0.5 + 0.5 * Math.sin(t * px.speed * 3.1 + px.phase),
            2.4,
          );
          const sweepX = ((t * 240) % (width + 120)) - 60;
          const sweepDist = Math.abs(px.x - sweepX);
          const sweepBoost = Math.max(0, 1 - sweepDist / 52) * 0.9;
          const loadHeat = Math.min(1, 0.16 + twinkle * 0.68 + sweepBoost);
          if (loadHeat > targetHeat) targetHeat = loadHeat;
          if (sweepDist < 12 && twinkle > 0.4) isHotCore = true;
        }

        // Lock-in emerald pulse on success
        if (isSuccess) {
          const pulse = prefersReduced
            ? 0.85
            : 0.62 + 0.38 * Math.sin(t * 8 + px.col * 0.3);
          if (pulse > targetHeat) targetHeat = pulse;
        }

        if (prefersReduced) {
          px.heat = targetHeat;
        } else if (targetHeat > px.heat) {
          px.heat += (targetHeat - px.heat) * 0.46;
        } else {
          px.heat += (targetHeat - px.heat) * 0.09;
        }

        const intensity = Math.min(1, px.heat);
        let fill: string;

        if (isSuccess) {
          const alpha = 0.28 + intensity * 0.72;
          fill = isHotCore
            ? `rgba(224, 242, 254, ${alpha.toFixed(3)})`
            : `rgba(24, 204, 252, ${alpha.toFixed(3)})`;
        } else if (intensity < 0.16) {
          fill = `rgba(99, 68, 245, ${(0.14 + intensity * 0.5).toFixed(3)})`;
        } else if (isHotCore && intensity > 0.62) {
          fill = `rgba(224, 242, 254, ${(0.78 + intensity * 0.22).toFixed(3)})`;
        } else {
          const [r, g, b] = HACKER_COLORS[px.colorIdx];
          fill = `rgba(${r}, ${g}, ${b}, ${(0.26 + intensity * 0.74).toFixed(3)})`;
        }

        ctx.fillStyle = fill;
        const size = intensity > 0.72 ? PIXEL_SIZE + 0.5 : PIXEL_SIZE;
        const off = (PIXEL_SIZE - size) * 0.5;
        ctx.fillRect(px.x + off, px.y + off, size, size);
      }

      if (!prefersReduced) {
        // Ultra-subtle CRT horizontal scanline shimmer across the matrix
        const scanY = (t * 28) % height;
        ctx.fillStyle = 'rgba(24, 204, 252, 0.12)';
        ctx.fillRect(0, scanY, width, 1.5);
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    buildGrid();
    renderFrame(0);

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(buildGrid) : null;
    ro?.observe(button);

    const redrawIfReduced = () => {
      if (prefersReduced) renderFrame(0);
    };
    button.addEventListener('pointermove', redrawIfReduced);
    button.addEventListener('pointerleave', redrawIfReduced);
    button.addEventListener('pointerdown', redrawIfReduced);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      button.removeEventListener('pointermove', redrawIfReduced);
      button.removeEventListener('pointerleave', redrawIfReduced);
      button.removeEventListener('pointerdown', redrawIfReduced);
    };
  }, []);

  const handlePointerEnter = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
    triggerScramble();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerRef.current = { x, y, active: true };
    ripplesRef.current.push({
      x,
      y,
      radius: 4,
      maxRadius: Math.hypot(rect.width, rect.height),
      alpha: 1,
    });
  };

  const handleClick = () => {
    if (disabled || loading || success) return;
    onClick();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      aria-busy={loading}
      aria-disabled={disabled || loading || success}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      className={cn(
        'group relative w-full h-14 rounded-xl overflow-hidden select-none cursor-pointer',
        'bg-[#060912] border border-indigo-500/45 text-cyan-100',
        'shadow-[0_0_0_1px_rgba(24,204,252,0.08),0_12px_36px_-14px_rgba(0,0,0,0.9)]',
        'transition-all duration-300',
        'hover:border-cyan-400/80 hover:shadow-[0_0_26px_-4px_rgba(24,204,252,0.34),0_0_52px_-16px_rgba(174,72,255,0.42)]',
        success &&
          'border-cyan-300 shadow-[0_0_32px_-4px_rgba(24,204,252,0.55)]',
        (disabled || loading) && 'cursor-wait',
        'active:scale-[0.985]',
        'flex items-center justify-between px-2.5',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400',
        className,
      )}
    >
      {/* Matrix Pixel Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Tactical corner brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-cyan-400/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t border-r border-cyan-400/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 border-b border-l border-violet-400/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b border-r border-violet-400/80"
      />

      {/* Left Google badge */}
      <span
        className={cn(
          'relative z-10 w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
          'bg-[#080C18]/90 border border-cyan-400/35',
          'shadow-[0_0_12px_rgba(99,68,245,0.28)]',
          'transition-transform duration-300 group-hover:scale-105 group-hover:border-cyan-300/80',
        )}
      >
        {success ? (
          <Check className="w-4 h-4 text-cyan-300" strokeWidth={2.75} />
        ) : loading ? (
          <span className="w-4 h-4 rounded-full border-2 border-indigo-900 border-t-cyan-300 animate-spin" />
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

      {/* Compact monospace terminal label chip */}
      <span
        className={cn(
          'relative z-10 px-3 py-1 rounded-md font-mono text-[12.5px] font-semibold tracking-[0.09em] truncate max-w-[70%]',
          'bg-[#060912]/84 text-cyan-100 backdrop-blur-[2px]',
          'border border-indigo-400/25',
          'drop-shadow-[0_0_10px_rgba(24,204,252,0.42)]',
          'group-hover:text-white',
        )}
      >
        <span className="text-cyan-400 mr-1.5" aria-hidden="true">
          &gt;_
        </span>
        {displayText}
      </span>

      {/* Right tactical status badge swapping to Check on success */}
      <span
        className={cn(
          'relative z-10 w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-all duration-300',
          success
            ? 'border-cyan-300/80 bg-cyan-400/20 text-cyan-100 shadow-[0_0_14px_rgba(24,204,252,0.45)]'
            : 'border-indigo-400/40 bg-[#080C18]/88 text-cyan-300 group-hover:translate-x-0.5 group-hover:border-cyan-300/80 group-hover:text-white',
        )}
      >
        {success ? (
          <Check className="w-4 h-4" strokeWidth={2.75} />
        ) : (
          <ChevronRight className="w-4 h-4" />
        )}
      </span>
    </button>
  );
};
