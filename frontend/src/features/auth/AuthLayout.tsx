import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Brand } from '@/components/layout/AppShell';
import { Notice } from '@/components/ui';
import { ReferenceBodyFigure } from '@/features/landing/ReferenceBodyFigure';
import styles from './AuthLayout.module.css';

/** Shared two-column frame for sign-in and sign-up: reference-body card left, form right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation('auth');
  return (
    <main id="main" className={styles.page}>
      <section className={styles.visual} aria-label={t('layout.bodyAlt')}>
        <Brand to="/" />
        <div className={styles.figure}>
          <ReferenceBodyFigure alt={t('layout.bodyAlt')} />
        </div>
        {/* R-05: persistent reference-anatomy notice */}
        <Notice className={styles.notice}>{t('layout.notice')}</Notice>
      </section>
      <div className={styles.panel}>
        <div className={styles.mobileBrand}>
          <Brand to="/" />
        </div>
        {children}
      </div>
    </main>
  );
}
