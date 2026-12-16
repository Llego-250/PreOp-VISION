import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui';
import { InfoLayout } from './InfoLayout';
import styles from './Info.module.css';

/** Educational-use terms and privacy notice, reachable from every footer (not only during sign-up). */
export function TermsPage() {
  const { t } = useTranslation('info');
  const { t: ta } = useTranslation('auth');
  return (
    <InfoLayout title={[t('terms.titleLight'), t('terms.titleStrong')]} lead={t('terms.lead')}>
      <Card as="section" padding="md" className={styles.section} aria-labelledby="terms-use">
        <h2 id="terms-use">{t('terms.useTitle')}</h2>
        <p>{ta('signUp.termsBody')}</p>
      </Card>
      <Card as="section" padding="md" className={styles.section} aria-labelledby="terms-sim">
        <h2 id="terms-sim">{t('terms.simulationTitle')}</h2>
        <p>{t('terms.simulationBody')}</p>
      </Card>
      <Card as="section" padding="md" className={styles.section} aria-labelledby="terms-privacy">
        <h2 id="terms-privacy">{t('terms.privacyTitle')}</h2>
        <p>{ta('signUp.privacyBody')}</p>
      </Card>
      <Card as="section" padding="md" className={styles.section} aria-labelledby="terms-credits">
        <h2 id="terms-credits">{t('terms.creditsTitle')}</h2>
        <p>{t('terms.credits')}</p>
      </Card>
    </InfoLayout>
  );
}
