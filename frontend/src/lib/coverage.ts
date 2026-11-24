/** Study coverage maths (FR-043): reviewed / total sections, rounded to a whole percent. */
export function coveragePercent(reviewed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((Math.min(reviewed, total) / total) * 100);
}

export interface SystemCoverage {
  systemId: string;
  systemName: string;
  reviewed: number;
  total: number;
  percent: number;
}

/**
 * Coverage per body system across every published profile.
 * Profiles never opened count with 0 reviewed, so the denominator is the full content set.
 */
export function coverageBySystem(
  profiles: { id: string; systemId: string; systemName: string; sectionCount: number }[],
  progress: { profileId: string; reviewed: number }[],
): SystemCoverage[] {
  const reviewedByProfile = new Map(progress.map((p) => [p.profileId, p.reviewed]));
  const bySystem = new Map<string, SystemCoverage>();
  for (const profile of profiles) {
    const entry = bySystem.get(profile.systemId) ?? {
      systemId: profile.systemId,
      systemName: profile.systemName,
      reviewed: 0,
      total: 0,
      percent: 0,
    };
    entry.reviewed += Math.min(reviewedByProfile.get(profile.id) ?? 0, profile.sectionCount);
    entry.total += profile.sectionCount;
    bySystem.set(profile.systemId, entry);
  }
  return [...bySystem.values()]
    .map((e) => ({ ...e, percent: coveragePercent(e.reviewed, e.total) }))
    .sort((a, b) => b.percent - a.percent);
}
