import { Check } from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import type { StudySection } from '@/api/schemas';
import styles from '../Explorer.module.css';

export function SectionNav({
  sections,
  activeId,
  reviewed,
  onSelect,
}: {
  sections: StudySection[];
  activeId: string;
  reviewed: Set<string>;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation('study');
  return (
    <nav aria-label={t('guide.sections')}>
      <ol className={styles.sectionNav}>
        {sections.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className={clsx(styles.sectionLink, s.id === activeId && styles.sectionLinkActive)}
              aria-current={s.id === activeId ? 'step' : undefined}
              onClick={() => onSelect(s.id)}
            >
              <span className={styles.sectionNum}>{String(s.order).padStart(2, '0')}</span>
              <span className={styles.sectionName}>{s.title}</span>
              {reviewed.has(s.id) && (
                <span className={styles.sectionCheck}>
                  <Check size={14} aria-hidden="true" />
                  <span className="visually-hidden">{t('reviewedLabel')}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
