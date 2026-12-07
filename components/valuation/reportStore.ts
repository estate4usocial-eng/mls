import type { ValuationResult, ValuationSubject } from "@/lib/api/valuation";

/**
 * Keeps the last home-evaluation report for this browser tab, so leaving the page
 * (opening a comparable, refreshing) and coming back shows the report again.
 */
const KEY = "valuation-report:v1";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type StoredReport = {
  subject: ValuationSubject | null;
  result: ValuationResult;
  savedAt: number;
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeReport(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readRaw(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// useSyncExternalStore needs the same object back while the stored string is unchanged.
let cachedRaw: string | null = null;
let cachedReport: StoredReport | null = null;

export function readReport(): StoredReport | null {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedReport;
  cachedRaw = raw;
  cachedReport = null;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredReport;
    if (parsed?.result && Date.now() - parsed.savedAt < MAX_AGE_MS) cachedReport = parsed;
  } catch {
    // Corrupt entry: treat as empty.
  }
  return cachedReport;
}

export function saveReport(subject: ValuationSubject | null, result: ValuationResult) {
  try {
    const entry: StoredReport = { subject, result, savedAt: Date.now() };
    window.sessionStorage.setItem(KEY, JSON.stringify(entry));
  } catch {
    // Private mode or quota: the report still shows, it just won't survive navigation.
  }
  notify();
}

export function clearReport() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Ignore.
  }
  notify();
}
