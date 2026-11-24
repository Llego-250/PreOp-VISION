/** Per-device recent searches (convenience only; storage may be unavailable). Never sent anywhere. */
const KEY = 'pv.recentSearches';
const MAX = 5;

export function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string').slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function pushRecentSearch(query: string): string[] {
  const q = query.trim();
  if (q.length < 2) return readRecentSearches();
  const next = [
    q,
    ...readRecentSearches().filter((v) => v.toLowerCase() !== q.toLowerCase()),
  ].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked — keep in-memory list for this render */
  }
  return next;
}
