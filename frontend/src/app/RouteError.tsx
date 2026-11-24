import { isRouteErrorResponse, useRouteError } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/ui';
import { NotFoundPage } from './NotFoundPage';

/** Route-level error boundary: never a blank screen. Error details are not logged with user content. */
export function RouteError() {
  const error = useRouteError();
  const { t } = useTranslation();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <div className="pv-container" style={{ paddingBlock: 64 }}>
      <ErrorState title={t('errors.generic')} onRetry={() => window.location.reload()} />
    </div>
  );
}
