export const MASTERY_THRESHOLD = 85;

export function addDaysToKey(dateKey: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  const base = m
    ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : Date.now();
  const next = new Date(base + days * 86_400_000);
  const y = next.getUTCFullYear();
  const mo = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function computeSM2Client(
  state: { repetitions: number; intervalDays: number; easeFactor: number; lapses: number },
  quality: number,
  todayKey: string,
) {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let ef = Number.isFinite(state.easeFactor) ? Math.max(1.3, state.easeFactor) : 2.5;
  ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ef < 1.3) ef = 1.3;
  ef = Math.round(ef * 100) / 100;

  let repetitions = Math.max(0, Math.floor(state.repetitions || 0));
  let intervalDays = Math.max(0, Math.floor(state.intervalDays || 0));
  let lapses = Math.max(0, Math.floor(state.lapses || 0));

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses += 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 6;
    else intervalDays = Math.max(1, Math.round((intervalDays || 6) * ef));
  }

  return {
    repetitions,
    intervalDays,
    easeFactor: ef,
    lapses,
    dueDate: addDaysToKey(todayKey, intervalDays),
    lastQuality: q,
  };
}

export function computeStreakStats(
  entries: Array<{ dateKey?: string; activeScore?: number }>,
  todayKey: string,
) {
  const map = new Map<string, number>();
  for (const e of entries) {
    const score = Number(e.activeScore) || 0;
    if (e.dateKey && score > 0) {
      map.set(e.dateKey, (map.get(e.dateKey) || 0) + score);
    }
  }
  const sorted = Array.from(map.keys()).sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const dk of sorted) {
    if (prev && addDaysToKey(prev, 1) === dk) run += 1;
    else run = 1;
    if (run > longest) longest = run;
    prev = dk;
  }
  let current = 0;
  let cursor = map.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
  while (map.has(cursor)) {
    current += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  const totalScore = Array.from(map.values()).reduce((a, b) => a + b, 0);
  return { currentStreak: current, longestStreak: longest, activeDaysCount: sorted.length, totalScore, map };
}
