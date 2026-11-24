import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStudyTime } from '@/api/queries';
import type { StudyTime } from '@/api/schemas';
import { Card, ErrorState, Skeleton } from '@/components/ui';
import { formatDuration } from '@/lib/format';
import styles from './Dashboard.module.css';

const localIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};

/**
 * Single-series column chart (study minutes per day, last 7 days).
 * One series → no legend; the card title names it. Emphasis: today in coral,
 * other days recessive (≥3:1 against the card). Values via hover tooltip and
 * an equivalent visually hidden table for assistive technology.
 */
export function WeeklyChart({ days, locale }: { days: StudyTime['days']; locale: string }) {
  const { t } = useTranslation('dashboard');
  const today = localIso(new Date());
  const todayUtc = new Date().toISOString().slice(0, 10);
  const todayIndex =
    days.findIndex((d) => d.date === today) >= 0
      ? days.findIndex((d) => d.date === today)
      : days.findIndex((d) => d.date === todayUtc);
  const max = Math.max(...days.map((d) => d.minutes), 1);
  const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  const long = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' });

  return (
    <figure className={styles.chart} aria-label={t('week.chartLabel')}>
      <div className={styles.bars} aria-hidden="true">
        {days.map((d, i) => (
          <div key={d.date} className={styles.barCol}>
            <span
              className={`${styles.bar} ${i === todayIndex ? styles.barToday : ''}`}
              style={{ height: `${Math.max((d.minutes / max) * 100, 2)}%` }}
            />
            <span className={styles.barTip}>
              {long.format(parseDay(d.date))} · {formatDuration(d.minutes)}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.date} className={i === todayIndex ? styles.axisToday : undefined}>
            {narrow.format(parseDay(d.date))}
          </span>
        ))}
      </div>
      <table className="visually-hidden">
        <caption>{t('week.tableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('week.day')}</th>
            <th scope="col">{t('week.minutes')}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d.date}>
              <th scope="row">
                {long.format(parseDay(d.date))}
                {i === todayIndex ? ` (${t('week.today')})` : ''}
              </th>
              <td>{t('week.minutesValue', { count: d.minutes })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function WeeklyStudyCard() {
  const { t, i18n } = useTranslation('dashboard');
  const time = useStudyTime();
  return (
    <Card as="section" variant="dark" aria-labelledby="week-title" className={styles.week}>
      <div className={styles.weekHead}>
        <h2 id="week-title" style={{ fontSize: 'inherit', fontWeight: 500 }}>
          {t('week.title')}
        </h2>
        <Clock size={16} aria-hidden="true" />
      </div>
      {time.isPending && (
        <div style={{ marginTop: 16, display: 'grid', gap: 12 }}>
          <Skeleton width="50%" height={40} />
          <Skeleton width="70%" />
          <Skeleton height={96} />
        </div>
      )}
      {time.isError && <ErrorState onRetry={() => void time.refetch()} />}
      {time.data && (
        <>
          <p className={styles.weekTotal}>{formatDuration(time.data.totalMinutes)}</p>
          <p className={styles.weekSub}>{t('week.across', { count: time.data.organCount })}</p>
          {time.data.totalMinutes > 0 ? (
            <WeeklyChart days={time.data.days} locale={i18n.language} />
          ) : (
            <p className={styles.weekEmpty}>{t('week.empty')}</p>
          )}
        </>
      )}
    </Card>
  );
}
