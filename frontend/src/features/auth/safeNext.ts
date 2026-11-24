import { paths } from '@/app/paths';

/** Only allow same-origin relative redirects after sign-in (prevents open redirects). */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : paths.dashboard;
}
