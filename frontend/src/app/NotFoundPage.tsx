import { useTranslation } from 'react-i18next';
import { paths } from './paths';
import { ButtonLink, EmptyState } from '@/components/ui';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="pv-container" style={{ paddingBlock: 64 }}>
      <EmptyState
        title={t('notFound.title')}
        action={
          <ButtonLink to={paths.dashboard} variant="primary">
            {t('notFound.home')}
          </ButtonLink>
        }
      >
        {t('notFound.body')}
      </EmptyState>
    </div>
  );
}
