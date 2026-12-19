export const MASTERY_THRESHOLD_PERCENT = 85;

export type BloomLevel =
  | 'remember'
  | 'understand'
  | 'apply'
  | 'analyze'
  | 'evaluate'
  | 'create';

export interface SM2State {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
}

export interface SM2ReviewResult extends SM2State {
  dueDate: string; // YYYY-MM-DD in Asia/Tashkent
  lastQuality: number;
}

/**
 * Pure SuperMemo SM-2 algorithm with Ease Factor floor at 1.3.
 * Quality q: 0 (blackout) .. 5 (perfect recall).
 */
export function calculateSM2Next(
  state: SM2State,
  quality: number,
  todayKeyYYYYMMDD: string,
): SM2ReviewResult {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  const prevEF = Number.isFinite(state.easeFactor) ? Math.max(1.3, state.easeFactor) : 2.5;
  const prevReps = Math.max(0, Math.floor(state.repetitions || 0));
  const prevInterval = Math.max(0, Math.floor(state.intervalDays || 0));
  const prevLapses = Math.max(0, Math.floor(state.lapses || 0));

  let nextEF = prevEF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (nextEF < 1.3) nextEF = 1.3;
  nextEF = Math.round(nextEF * 100) / 100;

  let repetitions: number;
  let intervalDays: number;
  let lapses = prevLapses;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses = prevLapses + 1;
  } else {
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round((prevInterval || 6) * nextEF));
    }
  }

  return {
    repetitions,
    intervalDays,
    easeFactor: nextEF,
    lapses,
    dueDate: addDaysToDateKey(todayKeyYYYYMMDD, intervalDays),
    lastQuality: q,
  };
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  const base = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : Date.now();
  const next = new Date(base + days * 86_400_000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface MasteryGateResult {
  passed: boolean;
  score: number;
  threshold: number;
  gap: number;
  reason: string;
}

/**
 * Enforces the strict 85% mastery threshold + zero critical errors before advancing.
 */
export function evaluateMasteryGate(params: {
  score: number;
  criticalErrorsCount?: number;
  threshold?: number;
  feynmanPassed?: boolean;
  requireFeynman?: boolean;
}): MasteryGateResult {
  const threshold = params.threshold ?? MASTERY_THRESHOLD_PERCENT;
  const score = Math.max(0, Math.min(100, Math.round(params.score)));
  const criticalErrors = Math.max(0, params.criticalErrorsCount ?? 0);
  const gap = Math.max(0, threshold - score);

  if (criticalErrors > 0) {
    return {
      passed: false,
      score,
      threshold,
      gap,
      reason: `${criticalErrors} critical error(s) must be corrected before advancing.`,
    };
  }
  if (score < threshold) {
    return {
      passed: false,
      score,
      threshold,
      gap,
      reason: `Score ${score}% is below the required ${threshold}% mastery gate (+${gap}% needed).`,
    };
  }
  if (params.requireFeynman && params.feynmanPassed === false) {
    return {
      passed: false,
      score,
      threshold,
      gap: 0,
      reason: 'Feynman explain-back check must pass before advancing.',
    };
  }
  return {
    passed: true,
    score,
    threshold,
    gap: 0,
    reason: `Mastery confirmed (${score}% >= ${threshold}%).`,
  };
}

export interface DiffLine {
  type: 'equal' | 'removed' | 'added';
  text: string;
  oldLineNo?: number;
  newLineNo?: number;
}

/**
 * Deterministic line-by-line diff (LCS) for Before / After C# code comparison.
 */
export function computeLineDiff(beforeCode: string, afterCode: string): DiffLine[] {
  const a = beforeCode.replace(/\r\n/g, '\n').split('\n');
  const b = afterCode.replace(/\r\n/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  // Guard huge inputs to keep diff strictly bounded O(mn)
  if (m * n > 90_000) {
    const out: DiffLine[] = [];
    a.forEach((line, idx) => out.push({ type: 'removed', text: line, oldLineNo: idx + 1 }));
    b.forEach((line, idx) => out.push({ type: 'added', text: line, newLineNo: idx + 1 }));
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'equal', text: a[i], oldLineNo: i + 1, newLineNo: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i], oldLineNo: i + 1 });
      i++;
    } else {
      result.push({ type: 'added', text: b[j], newLineNo: j + 1 });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i], oldLineNo: i + 1 });
    i++;
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j], newLineNo: j + 1 });
    j++;
  }
  return result;
}

export interface ActivityEntry {
  dateKey: string;
  activeScore: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  activeDaysCount: number;
  totalScore: number;
}

/**
 * Calculates honest current streak, longest streak, and total active days from real activity entries.
 */
export function calculateStreaks(
  entries: ActivityEntry[],
  todayKeyYYYYMMDD: string,
): StreakStats {
  const activeMap = new Map<string, number>();
  for (const e of entries) {
    const score = Number(e.activeScore) || 0;
    if (e.dateKey && score > 0) {
      activeMap.set(e.dateKey, (activeMap.get(e.dateKey) || 0) + score);
    }
  }

  const sortedDates = Array.from(activeMap.keys()).sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const dk of sortedDates) {
    if (prev && addDaysToDateKey(prev, 1) === dk) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = dk;
  }

  let current = 0;
  let cursor = activeMap.has(todayKeyYYYYMMDD)
    ? todayKeyYYYYMMDD
    : addDaysToDateKey(todayKeyYYYYMMDD, -1);
  while (activeMap.has(cursor)) {
    current += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  const totalScore = Array.from(activeMap.values()).reduce((sum, v) => sum + v, 0);
  return {
    currentStreak: current,
    longestStreak: longest,
    activeDaysCount: sortedDates.length,
    totalScore,
  };
}
