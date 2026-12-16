import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui';
import { InfoLayout } from './InfoLayout';
import styles from './Info.module.css';

const SECTIONS = ['find', 'study', 'viewer', 'keyboard', 'data'] as const;

/** Task-oriented help (Nielsen H10): how to find, study and view an organ. */
export function HelpPage() {
  const { t } = useTranslation('info');
  return (
    <InfoLayout title={[t('help.titleLight'), t('help.titleStrong')]} lead={t('help.lead')}>
      {SECTIONS.map((key) => (
        <Card
          key={key}
          as="section"
          padding="md"
          className={styles.section}
          aria-labelledby={`help-${key}`}
        >
          <h2 id={`help-${key}`}>{t(`help.${key}.title`)}</h2>
          <ul>
            {(t(`help.${key}.items`, { returnObjects: true }) as string[]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      ))}
      <Card as="section" padding="md" className={styles.section} aria-labelledby="help-contact">
        <h2 id="help-contact">{t('help.contact.title')}</h2>
        <p>{t('help.contact.body')}</p>
      </Card>
    </InfoLayout>
  );
}
