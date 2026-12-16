import { Bookmark, BookOpen, Box, ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useBookmarks, useStructure, useToggleBookmark } from '@/api/queries';
import { paths } from '@/app/paths';
import { ButtonLink, Chip, IconButton, Notice, Skeleton } from '@/components/ui';
import { isMapped } from '@/features/viewer/capabilities';
import { formatDate } from '@/lib/format';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useProfileFor } from '../useStudyContext';
import styles from '../Explorer.module.css';

/** Left information panel (SRS §4.2): approved content for the selected structure only (FR-011–FR-014, FR-036). */
export function AnatomyInformationPanel() {
  const { t } = useTranslation('explorer');
  const { t: tc } = useTranslation();
  const selectedId = useAnatomyStore((s) => s.selectedId);
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const setSelected = useAnatomyStore((s) => s.setSelected);
  const structure = useStructure(selectedId);
  const { profile } = useProfileFor(selectedId);
  const bookmarks = useBookmarks();
  const toggleBookmark = useToggleBookmark();

  if (!selectedId) return <p className={styles.panelEmpty}>{t('info.empty')}</p>;
  if (structure.isLoading || !structure.data) {
    return (
      <div className={styles.panelStack} aria-busy="true">
        <Skeleton width="40%" />
        <Skeleton height={28} />
        <Skeleton height={90} />
        <Skeleton height={60} />
      </div>
    );
  }

  const s = structure.data;
  const bookmark = bookmarks.data?.results.find((b) => b.structureId === s.id);
  const related = [
    ...s.relatedStructures.map((r) => ({ id: r.targetId, name: r.targetName })),
    ...s.incomingRelations.map((r) => ({ id: r.sourceId, name: r.sourceName })),
  ].filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i);
  const textOnly = capabilities
    ? !isMapped(capabilities, s.id) && !s.children.some((c) => isMapped(capabilities, c.id))
    : false;

  return (
    <div className={styles.panelStack}>
      <div className={styles.infoHead}>
        <div>
          <p className={styles.kicker}>{t('info.selected')}</p>
          <h2 className={styles.infoTitle}>{s.name}</h2>
          <p className={styles.infoMeta}>
            {s.systemName} system{s.bodyRegion ? ` · ${s.bodyRegion}` : ''}
          </p>
        </div>
        <IconButton
          label={
            bookmark
              ? tc('actions.removeBookmark', { name: s.name })
              : tc('actions.bookmark', { name: s.name })
          }
          icon={<Bookmark size={16} fill={bookmark ? 'currentColor' : 'none'} />}
          pressed={Boolean(bookmark)}
          disabled={toggleBookmark.isPending}
          onClick={() => toggleBookmark.mutate({ structureId: s.id, bookmark })}
        />
      </div>

      {textOnly && (
        <Notice tone="info" inset>
          {t('info.textOnly')}
        </Notice>
      )}

      <section className={styles.insetBlock} aria-labelledby="info-overview">
        <h3 id="info-overview" className={styles.blockTitle}>
          {t('info.overview')}
        </h3>
        <p>{s.description}</p>
      </section>
      <section aria-labelledby="info-location">
        <h3 id="info-location" className={styles.blockTitle}>
          {t('info.location')}
        </h3>
        <p className={styles.bodyText}>{s.location}</p>
      </section>
      <section aria-labelledby="info-function">
        <h3 id="info-function" className={styles.blockTitle}>
          {t('info.function')}
        </h3>
        <p className={styles.bodyText}>{s.function}</p>
      </section>
      {related.length > 0 && (
        <section aria-labelledby="info-related">
          <h3 id="info-related" className={styles.blockTitle}>
            {t('info.related')}
          </h3>
          <div className={styles.chipRow}>
            {related.map((r) => (
              // FR-014: related selection updates the workspace without route navigation.
              <Chip key={r.id} onClick={() => setSelected(r.id, 'panel')}>
                {r.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      {/* Study actions stay visible at the bottom of the panel, however long the content above is. */}
      <div className={styles.panelActions}>
        {profile && (
          <ButtonLink
            to={paths.studyOverview(profile.id)}
            variant="primary"
            block
            iconLeft={<BookOpen size={16} />}
          >
            {profile.structureId === s.id
              ? tc('actions.studyThisOrgan')
              : `${tc('actions.studyThisOrgan')} · ${profile.structureName}`}
          </ButtonLink>
        )}
        {profile && (
          // Direct routes into the organ's 3D viewer and study guide (one click instead of three).
          <div className={styles.studyShortcuts}>
            <ButtonLink
              to={paths.explorer({
                view: 'organ',
                structure: profile.structureId,
                profile: profile.id,
              })}
              size="sm"
              iconLeft={<Box size={15} />}
              aria-label={t('info.open3d')}
            >
              {t('info.open3dShort')}
            </ButtonLink>
            <ButtonLink
              to={paths.explorer({
                view: 'guide',
                structure: profile.structureId,
                profile: profile.id,
              })}
              size="sm"
              iconLeft={<ListChecks size={15} />}
              aria-label={t('info.openGuide')}
            >
              {t('info.openGuideShort')}
            </ButtonLink>
          </div>
        )}
        <p className={styles.reviewMeta}>
          {tc('content.reviewed', { version: s.version, date: formatDate(s.reviewDate) })}
        </p>
      </div>
    </div>
  );
}
