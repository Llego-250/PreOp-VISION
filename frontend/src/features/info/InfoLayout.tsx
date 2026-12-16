import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/app/paths';
import { Brand, Footer } from '@/components/layout/AppShell';
import { Button, ButtonLink, PageTitle } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import styles from './Info.module.css';

/** Public information pages (help, terms): readable signed in or out, always with a way back. */
export function InfoLayout({
  title,
  lead,
  children,
}: {
  title: [string, string];
  lead: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('info');
  const { t: tc } = useTranslation();
  const navigate = useNavigate();
  const status = useSession((s) => s.status);
  const bootstrap = useSession((s) => s.bootstrap);
  useEffect(() => {
    if (status === 'unknown') void bootstrap();
  }, [status, bootstrap]);
  const signedIn = status === 'authenticated';

  return (
    <div className={styles.shell}>
      <a href="#main" className="pv-skip-link">
        {tc('skipToContent')}
      </a>
      <header className="pv-container">
        <div className={styles.topbar}>
          <Brand to={signedIn ? paths.dashboard : paths.home} />
          <div className={styles.actions}>
            <Button size="sm" iconLeft={<ArrowLeft size={15} />} onClick={() => navigate(-1)}>
              {t('back')}
            </Button>
            <ButtonLink size="sm" variant="primary" to={signedIn ? paths.dashboard : paths.home}>
              {signedIn ? t('toDashboard') : t('toHome')}
            </ButtonLink>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={`pv-container ${styles.main}`}>
        <div className={styles.content}>
          <PageTitle light={title[0]} strong={title[1]} lead={lead} />
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}
