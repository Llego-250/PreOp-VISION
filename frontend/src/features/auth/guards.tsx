import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { paths } from '@/app/paths';
import { Spinner } from '@/components/ui';
import { useTranslation } from 'react-i18next';
import { useSession } from './session';

function useBootstrapped() {
  const status = useSession((s) => s.status);
  const bootstrap = useSession((s) => s.bootstrap);
  useEffect(() => {
    if (status === 'unknown') void bootstrap();
  }, [status, bootstrap]);
  return status;
}

function FullPageSpinner() {
  const { t } = useTranslation();
  return (
    <div style={{ flex: 1, display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
      <Spinner label={t('search.loading')} />
    </div>
  );
}

/** FR-001 / TC-03: the workspace requires an account (D-01: guest access disabled unless enabled server-side). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const status = useBootstrapped();
  const location = useLocation();
  if (status === 'unknown') return <FullPageSpinner />;
  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`${paths.signIn}?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}

/** Sign-in / sign-up: send authenticated users to the dashboard. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const status = useBootstrapped();
  if (status === 'unknown') return <FullPageSpinner />;
  if (status === 'authenticated') return <Navigate to={paths.dashboard} replace />;
  return <>{children}</>;
}

/** Only allow same-origin relative redirects after sign-in (prevents open redirects). */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : paths.dashboard;
}
