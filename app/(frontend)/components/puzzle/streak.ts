const STREAK_KEY = "auca-puzzle-streak";

type StreakRecord = {
  count: number;
  lastSolvedDay: number | null;
  lastRevealedDay: number | null;
};

const EMPTY: StreakRecord = {
  count: 0,
  lastSolvedDay: null,
  lastRevealedDay: null,
};

function read(): StreakRecord {
  try {
    const saved = localStorage.getItem(STREAK_KEY);
    return saved ? { ...EMPTY, ...JSON.parse(saved) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function write(record: StreakRecord) {
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(record));
  } catch {
    // Storage can be unavailable (private browsing); the streak just won't persist.
  }
}

/** Consecutive daily puzzles get consecutive numbers, whatever the visitor's timezone. */
export function puzzleDay(publishTime: number) {
  return Math.floor(publishTime / 86400);
}

/** The streak is still alive if the previous puzzle was solved, even if today's isn't yet. */
export function readStreak(day: number) {
  const { count, lastSolvedDay } = read();
  return lastSolvedDay !== null && lastSolvedDay >= day - 1 ? count : 0;
}

export function recordSolved(day: number) {
  const record = read();
  const alreadyCounted =
    record.lastSolvedDay !== null && record.lastSolvedDay >= day;
  // Replaying the moves after being shown the solution doesn't count.
  if (!alreadyCounted && record.lastRevealedDay !== day) {
    write({
      ...record,
      count: record.lastSolvedDay === day - 1 ? record.count + 1 : 1,
      lastSolvedDay: day,
    });
  }
  return readStreak(day);
}

export function recordRevealed(day: number) {
  write({ ...read(), lastRevealedDay: day });
}
