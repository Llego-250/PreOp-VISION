/** Single source for in-app URLs so screens link consistently. */
export type ExplorerView = 'body' | 'organ' | 'guide';

export interface ExplorerLink {
  /** Anatomy ID to select on entry (deep link). Later selections never change the route (FR-014). */
  structure?: string;
  view?: ExplorerView;
  /** Study profile for organ/guide views. */
  profile?: string;
  section?: string;
  preset?: string;
  tour?: string;
}

function withQuery(path: string, query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export const paths = {
  home: '/',
  signIn: '/signin',
  signUp: '/signup',
  dashboard: '/dashboard',
  simulator: '/simulator',
  library: (query?: string, filters: { system?: string } = {}) =>
    withQuery('/library', { q: query, system: filters.system }),
  learn: '/learn',
  bookmarks: '/bookmarks',
  settings: '/settings',
  help: '/help',
  terms: '/terms',
  studyOverview: (profileId: string) => `/study/${encodeURIComponent(profileId)}`,
  explorer: (link: ExplorerLink = {}) => withQuery('/explorer', { ...link }),
};
