import { useState } from 'react';
import { History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useActivity, useClearActivity } from '@/api/queries';
import type { Activity } from '@/api/schemas';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDayHeading, formatTime } from '@/lib/format';
import { useRevisit } from './navigation';
import { useFocusOnMount } from './useFocusOnMount';
import styles from './Bookmarks.module.css';

function groupByDay(items: Activity[]): { heading: string; items: Activity[] }[] {
  const groups: { heading: string; items: Activity[] }[] = [];
  for (const item of items) {
    const heading = formatDayHeading(item.occurredAt);
    const last = groups[groups.length - 1];
    if (last && last.heading === heading) last.items.push(item);
    else groups.push({ heading, items: [item] });
  }
  return groups;
}

interface ActivityPanelProps {
  /** Show at most this many entries (the full list lives on the History tab). */
  limit?: number;
  onViewAll?: () => void;
  onStatus: (message: string) => void;
  headingId: string;
}

/** Recent activity with Revisit links. Clear asks for confirmation inside the page. */
export function ActivityPanel({ limit, onViewAll, onStatus, headingId }: ActivityPanelProps) {
  const { t } = useTranslation('bookmarks');
  const { t: tc } = useTranslation();
  const activity = useActivity();
  const clear = useClearActivity();
  const revisit = useRevisit();
  const [confirming, setConfirming] = useState(false);

  const all = activity.data?.results ?? [];
  const items = limit ? all.slice(0, limit) : all;

  const confirmClear = () =>
    clear.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false);
        onStatus(t('activity.cleared'));
      },
      onError: () => onStatus(t('errors.action')),
    });

  return (
    <Card as="section" aria-labelledby={headingId}>
      <div className={styles.activityHeader}>
        <h2 id={headingId} className={styles.activityTitle}>
          <History size={18} aria-hidden="true" /> {t('activity.title')}
        </h2>
        {all.length > 0 && !confirming && (
          <Button size="sm" onClick={() => setConfirming(true)}>
            {t('activity.clear')}
          </Button>
        )}
      </div>

      {confirming && (
        <ClearConfirm
          prompt={t('activity.clearPrompt')}
          cancelLabel={tc('actions.cancel')}
          confirmLabel={t('activity.clearConfirm')}
          pending={clear.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={confirmClear}
        />
      )}

      {activity.isPending && (
        <div className={styles.activityList} aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={34} />
          ))}
        </div>
      )}
      {activity.isError && (
        <ErrorState title={t('errors.load')} onRetry={() => void activity.refetch()} />
      )}
      {activity.isSuccess && items.length === 0 && (
        <EmptyState title={t('empty.historyTitle')}>{t('empty.historyBody')}</EmptyState>
      )}

      {items.length > 0 &&
        groupByDay(items).map((group) => (
          <section key={group.heading} className={styles.dayGroup} aria-label={group.heading}>
            <h3 className={styles.dayHeading}>{group.heading}</h3>
            <ol className={styles.activityList}>
              {group.items.map((item) => (
                <li key={item.id} className={styles.activityItem}>
                  <time className={styles.activityTime} dateTime={item.occurredAt}>
                    {formatTime(item.occurredAt)}
                  </time>
                  <span className={styles.activityDot} aria-hidden="true" />
                  <span className={styles.activityText}>
                    <span className={styles.activityName} style={{ display: 'block' }}>
                      {item.title}
                    </span>
                    <span className={styles.activityDetail}>{item.detail}</span>
                  </span>
                  <Button
                    size="sm"
                    aria-label={t('activity.revisitLabel', { title: item.title })}
                    onClick={() => revisit(item)}
                  >
                    {t('activity.revisit')}
                  </Button>
                </li>
              ))}
            </ol>
          </section>
        ))}

      {onViewAll && limit !== undefined && all.length > limit && (
        <Button variant="link" className={styles.viewAll} onClick={onViewAll}>
          {t('activity.viewAll')}
        </Button>
      )}
    </Card>
  );
}

function ClearConfirm({
  prompt,
  cancelLabel,
  confirmLabel,
  pending,
  onCancel,
  onConfirm,
}: {
  prompt: string;
  cancelLabel: string;
  confirmLabel: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useFocusOnMount<HTMLButtonElement>();
  return (
    <div className={styles.confirm} role="alertdialog" aria-label={prompt}>
      <p>{prompt}</p>
      <div className={styles.confirmActions}>
        <Button ref={cancelRef} size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button size="sm" variant="primary" disabled={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
