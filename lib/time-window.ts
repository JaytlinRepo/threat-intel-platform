/**
 * Natural-language time-window parsing. Turns "last 24 hours", "past 3 days",
 * "this week", "last month" into a normalized `{ sinceHours, label }` so any
 * surface — the agent, the malware dossier, tenant disposition search — can
 * filter timestamped data the same way and describe the window consistently.
 *
 * Absolute anchor is the caller's `now` (defaults to Date.now()), so the same
 * text is reproducible in tests.
 */

export interface TimeWindow {
  /** Lookback length in hours. */
  sinceHours: number;
  /** Human label, e.g. "last 24 hours", "last 3 days". */
  label: string;
}

const HOURS_PER_DAY = 24;
const HOURS_PER_WEEK = 24 * 7;
const HOURS_PER_MONTH = 24 * 30; // calendar-agnostic month ≈ 30d, matches feed recency norms
const HOURS_PER_YEAR = 24 * 365;

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  ten: 10,
  fourteen: 14,
  thirty: 30,
};

function toCount(raw: string): number | null {
  const digit = Number(raw);
  if (Number.isFinite(digit) && digit > 0) return digit;
  const word = NUMBER_WORDS[raw.toLowerCase()];
  return word ?? null;
}

const UNIT_HOURS: Record<string, number> = {
  hour: 1,
  hr: 1,
  h: 1,
  day: HOURS_PER_DAY,
  week: HOURS_PER_WEEK,
  wk: HOURS_PER_WEEK,
  month: HOURS_PER_MONTH,
  mo: HOURS_PER_MONTH,
  year: HOURS_PER_YEAR,
  yr: HOURS_PER_YEAR,
};

function pluralUnit(unit: string, count: number): string {
  return count === 1 ? unit : `${unit}s`;
}

/**
 * Parse a relative time window from free text. Returns null when no window is
 * expressed. Recognizes:
 *   - "last/past/previous N hours|days|weeks|months|years" (N digit or word)
 *   - "last/past/previous hour|day|week|month|year" (implicit 1)
 *   - "today" / "last day" → 24h · "yesterday" → 48h
 *   - "this week" → 7d · "this month" → 30d
 *   - "24h", "72 hrs", "30d", "2w" shorthand
 */
export function parseTimeWindow(text: string, now: number = Date.now()): TimeWindow | null {
  void now; // reserved for future absolute-date parsing; window is relative for now
  const t = text.toLowerCase();

  // Shorthand: "24h", "72 hrs", "30d", "2w", "6mo"
  const shorthand = t.match(/\b(\d+)\s*(h|hr|hrs|hours?|d|days?|w|wk|wks|weeks?|mo|months?|y|yr|yrs|years?)\b/);
  if (shorthand) {
    const count = Number(shorthand[1]);
    const unitKey = normalizeUnit(shorthand[2]);
    if (count > 0 && unitKey) {
      return makeWindow(count, unitKey);
    }
  }

  // "last/past/previous [N] <unit>"
  const phrase = t.match(
    /\b(?:last|past|previous|within(?:\s+the)?(?:\s+last)?)\s+(\d+|a|an|one|two|three|four|five|six|seven|ten|fourteen|thirty)?\s*(hour|hr|day|week|wk|month|mo|year|yr)s?\b/
  );
  if (phrase) {
    const count = phrase[1] ? toCount(phrase[1]) : 1;
    const unitKey = normalizeUnit(phrase[2]);
    if (count && unitKey) return makeWindow(count, unitKey);
  }

  // Bare-unit idioms
  if (/\b(today|last day)\b/.test(t)) return { sinceHours: HOURS_PER_DAY, label: "last 24 hours" };
  if (/\byesterday\b/.test(t)) return { sinceHours: HOURS_PER_DAY * 2, label: "last 48 hours" };
  if (/\bthis week\b/.test(t)) return { sinceHours: HOURS_PER_WEEK, label: "last 7 days" };
  if (/\bthis month\b/.test(t)) return { sinceHours: HOURS_PER_MONTH, label: "last 30 days" };
  if (/\brecent(ly)?\b/.test(t)) return { sinceHours: HOURS_PER_WEEK, label: "last 7 days" };

  return null;
}

function normalizeUnit(raw: string): keyof typeof UNIT_HOURS | null {
  const key = raw.replace(/s$/, "");
  const map: Record<string, keyof typeof UNIT_HOURS> = {
    h: "hour",
    hr: "hour",
    hour: "hour",
    d: "day",
    day: "day",
    w: "week",
    wk: "week",
    week: "week",
    mo: "month",
    month: "month",
    y: "year",
    yr: "year",
    year: "year",
  };
  return map[key] ?? null;
}

function makeWindow(count: number, unit: keyof typeof UNIT_HOURS): TimeWindow {
  const sinceHours = count * UNIT_HOURS[unit];
  // Prefer the "24 hours" phrasing analysts expect for a single day.
  if (unit === "day" && count === 1) return { sinceHours, label: "last 24 hours" };
  return { sinceHours, label: `last ${count} ${pluralUnit(unit, count)}` };
}

/** Describe a window in words from an hour count (inverse of the label logic). */
export function describeTimeWindow(sinceHours: number): string {
  if (sinceHours <= 0) return "all time";
  if (sinceHours < HOURS_PER_DAY) {
    const h = Math.round(sinceHours);
    return `last ${h} ${pluralUnit("hour", h)}`;
  }
  if (sinceHours === HOURS_PER_DAY) return "last 24 hours";
  if (sinceHours < HOURS_PER_WEEK) {
    const d = Math.round(sinceHours / HOURS_PER_DAY);
    return `last ${d} ${pluralUnit("day", d)}`;
  }
  if (sinceHours < HOURS_PER_MONTH) {
    const w = Math.round(sinceHours / HOURS_PER_WEEK);
    return `last ${w} ${pluralUnit("week", w)}`;
  }
  if (sinceHours < HOURS_PER_YEAR) {
    const m = Math.round(sinceHours / HOURS_PER_MONTH);
    return `last ${m} ${pluralUnit("month", m)}`;
  }
  const y = Math.round(sinceHours / HOURS_PER_YEAR);
  return `last ${y} ${pluralUnit("year", y)}`;
}

/**
 * True when `timestamp` (ISO or parseable date string) falls within `sinceHours`
 * of `now`. Undefined/unparseable timestamps are treated as NOT in-window — a
 * missing time can't be claimed as recent.
 */
export function isWithinWindow(
  timestamp: string | undefined | null,
  sinceHours: number,
  now: number = Date.now()
): boolean {
  if (!timestamp) return false;
  const ms = Date.parse(timestamp);
  if (Number.isNaN(ms)) return false;
  return ms >= now - sinceHours * 3_600_000;
}
