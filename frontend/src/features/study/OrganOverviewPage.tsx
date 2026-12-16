import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  Box,
  Check,
  ChevronRight,
  NotebookPen,
  Route,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  useBookmarks,
  useProfileProgress,
  useStudyProfile,
  useToggleBookmark,
} from '@/api/queries';
import { paths } from '@/app/paths';
import liverImage from '@/assets/anatomy/Liver anatomy.png';
import bodyImage from '@/assets/anatomy/Body anatomy.png';
import { OrganIcon, structureIcon, systemIcon } from '@/components/icons/OrganIcon';
import {
  ButtonLink,
  Card,
  ErrorState,
  IconButton,
  Notice,
  ProgressBar,
  Skeleton,
  StaticChip,
} from '@/components/ui';
import { useModel } from '@/features/viewer/useModel';
import { coveragePercent } from '@/lib/coverage';
import { formatDate } from '@/lib/format';
import styles from './OrganOverview.module.css';

/** Licensed organ renders available for profiles; others use the organ icon (D-02). */
const ORGAN_ART: Record<string, string> = { liver: liverImage };

/** Organ Overview (08-screen-flow: /study/:profileId). FR-036/037, FR-013, §6.3. */
export function OrganOverviewPage() {
  const { profileId = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation('study');
  const { t: tc } = useTranslation();
  const profileQuery = useStudyProfile(profileId);
  const progress = useProfileProgress(profileId);
  // The study views load the profile's exact pinned model version (ASSET-010); check that it is published.
  const pinned = profileQuery.data;
  const model = useModel(
    pinned ? { modelId: pinned.modelId, modelVersion: pinned.modelVersion } : null,
  );
  const bookmarks = useBookmarks();
  const toggleBookmark = useToggleBookmark();

  if (profileQuery.isError) {
    return (
      <div className="pv-container">
        <ErrorState title={t('notFound')} onRetry={() => void profileQuery.refetch()} />
      </div>
    );
  }
  const profile = profileQuery.data;
  if (!profile) {
    return (
      <div className={`pv-container ${styles.grid}`} aria-busy="true">
        <Card className={styles.hero}>
          <Skeleton height={380} />
        </Card>
        <Card className={styles.guide}>
          <Skeleton height={380} />
        </Card>
      </div>
    );
  }

  const reviewedIds = new Set(progress?.reviewedSectionIds ?? []);
  const percent = coveragePercent(reviewedIds.size, profile.sections.length);
  const nextSection = profile.sections.find((s) => !reviewedIds.has(s.id)) ?? profile.sections[0];
  const bookmark = bookmarks.data?.results.find((b) => b.structureId === profile.structureId);
  const loadedVersion = model.manifest?.modelVersion;
  const compatible = !model.isError;
  const newer = progress && progress.profileVersion < progress.latestProfileVersion;
  const art = ORGAN_ART[profile.structureId];
  const guideLink = (sectionId?: string) =>
    paths.explorer({
      view: 'guide',
      structure: profile.structureId,
      profile: profile.id,
      section: sectionId,
    });

  return (
    <div className="pv-container">
      <nav aria-label={t('breadcrumb')} className={styles.breadcrumb}>
        <ol>
          <li>
            <Link to={paths.explorer({ structure: profile.structureId })}>{t('explorer')}</Link>
          </li>
          <li>
            <Link to={paths.library(undefined, { system: profile.systemId })}>
              {profile.systemName} system
            </Link>
          </li>
          <li aria-current="page">{profile.structureName}</li>
        </ol>
      </nav>

      <div className={styles.grid}>
        <div className={styles.colMain}>
          <Card as="section" className={styles.hero} aria-labelledby="organ-title">
            <div className={styles.heroHead}>
              <div>
                <StaticChip
                  size="sm"
                  pill
                  icon={<OrganIcon name={systemIcon(profile.systemId)} size={13} />}
                  className={styles.systemChip}
                >
                  {profile.systemName} system
                </StaticChip>
                <h1 id="organ-title" className={styles.title}>
                  {profile.structureName}
                </h1>
                <p className={styles.subtitle}>{profile.subtitle}</p>
              </div>
              <div className={styles.heroIcons}>
                <IconButton
                  label={
                    bookmark
                      ? tc('actions.removeBookmark', { name: profile.structureName })
                      : tc('actions.bookmark', { name: profile.structureName })
                  }
                  icon={<Bookmark size={16} fill={bookmark ? 'currentColor' : 'none'} />}
                  pressed={Boolean(bookmark)}
                  onClick={() =>
                    toggleBookmark.mutate({ structureId: profile.structureId, bookmark })
                  }
                />
                <IconButton
                  label={t('openNotes')}
                  icon={<NotebookPen size={16} />}
                  onClick={() => navigate(`${paths.bookmarks}?tab=notes`)}
                />
              </div>
            </div>

            <div className={styles.art}>
              {art ? (
                <img src={art} alt="" width={579} height={431} />
              ) : (
                <OrganIcon
                  name={structureIcon(profile.structureId, undefined, profile.systemId)}
                  size={120}
                  strokeWidth={1.1}
                />
              )}
            </div>

            {newer && (
              <Notice tone="info">{t('newerVersion', { version: profile.contentVersion })}</Notice>
            )}

            <div className={styles.actions}>
              <ButtonLink
                to={guideLink(nextSection?.id)}
                variant="primary"
                iconLeft={<BookOpen size={16} />}
              >
                {reviewedIds.size > 0 ? t('continueGuide') : t('startGuide')}
              </ButtonLink>
              <ButtonLink
                to={paths.explorer({
                  view: 'organ',
                  structure: profile.structureId,
                  profile: profile.id,
                })}
                iconLeft={<Box size={16} />}
              >
                {t('open3d')}
              </ButtonLink>
              {profile.tourIds[0] && (
                <ButtonLink
                  to={paths.explorer({
                    view: 'organ',
                    structure: profile.structureId,
                    profile: profile.id,
                    tour: profile.tourIds[0],
                  })}
                  iconLeft={<Route size={16} />}
                >
                  {t('startTour')}
                </ButtonLink>
              )}
            </div>
          </Card>
        </div>

        <div className={styles.colSide}>
          <Card as="section" className={styles.guide} aria-labelledby="guide-title">
            <div className={styles.guideHead}>
              <h2 id="guide-title" className={styles.cardTitle}>
                {t('studyGuide')}
              </h2>
              <span className={styles.percent}>
                {percent}
                <small>%</small>
              </span>
            </div>
            <ProgressBar
              value={percent}
              label={t('sectionsReviewed', {
                reviewed: reviewedIds.size,
                total: profile.sections.length,
              })}
            />
            <p className={styles.muted}>
              {t('sectionsReviewed', {
                reviewed: reviewedIds.size,
                total: profile.sections.length,
              })}
            </p>
            {/* FR-037 / TC-14: the 13 standard sections in fixed order. */}
            <ol className={styles.sectionList}>
              {profile.sections.map((s) => {
                const done = reviewedIds.has(s.id);
                return (
                  <li key={s.id}>
                    <Link to={guideLink(s.id)} className={styles.sectionRow}>
                      <span className={done ? styles.badgeDone : styles.badge} aria-hidden="true">
                        {done ? <Check size={13} /> : String(s.order).padStart(2, '0')}
                      </span>
                      <span className={styles.sectionTitle}>{s.title}</span>
                      {done ? (
                        <span className={styles.reviewed}>{t('reviewedLabel')}</span>
                      ) : (
                        <ChevronRight size={16} aria-hidden="true" className={styles.chev} />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Card>

          <dl className={styles.meta}>
            <div>
              <dt>{t('learnerLevel')}</dt>
              <dd>{tc(`levels.${profile.learnerLevel}`)}</dd>
            </div>
            <div>
              <dt>{t('estTime')}</dt>
              <dd>{tc('units.minutesApprox', { count: profile.estimatedMinutes })}</dd>
            </div>
            <div>
              <dt>{t('model')}</dt>
              <dd
                title={
                  compatible
                    ? t('modelCompatible')
                    : t('modelIncompatible', {
                        expected: profile.modelVersion,
                        loaded: loadedVersion ?? '',
                      })
                }
              >
                {model.manifest?.displayName.replace('Full-body model', 'Model') ??
                  `v${profile.modelVersion}`}{' '}
                {compatible ? (
                  <Check size={14} aria-label={t('modelCompatible')} className={styles.ok} />
                ) : (
                  <>
                    <AlertTriangle size={14} aria-hidden="true" className={styles.warn} />
                    <span className={styles.warnText}>
                      {t('modelIncompatible', {
                        expected: profile.modelVersion,
                        loaded: loadedVersion ?? '',
                      })}
                    </span>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>{t('content')}</dt>
              <dd>v{profile.contentVersion}</dd>
            </div>
          </dl>

          <Notice className={styles.review}>
            {t('reviewNotice', {
              reviewer: profile.clinicalReviewer,
              date: formatDate(profile.reviewDate),
            })}
          </Notice>
        </div>

        <div className={styles.colMainLower}>
          <Card as="section" className={styles.functions} aria-labelledby="functions-title">
            <h2 id="functions-title" className={styles.cardTitle}>
              {t('functions')}
            </h2>
            <div className={styles.functionGrid}>
              {profile.overview.functions.map((f) => (
                <div key={f.title} className={styles.functionCard}>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className={styles.lowerRow}>
            <Card
              as="section"
              padding="md"
              className={styles.location}
              aria-labelledby="location-title"
            >
              <div className={styles.locationArt}>
                <img src={bodyImage} alt="" width={498} height={501} />
              </div>
              <div className={styles.locationText}>
                <h2 id="location-title" className={styles.cardTitle}>
                  {t('location')}
                </h2>
                <p>{profile.overview.location.text}</p>
                <StaticChip size="sm">{profile.overview.location.regionLabel}</StaticChip>
              </div>
            </Card>

            {profile.overview.highlight && (
              <Card
                as="section"
                variant="dark"
                className={styles.highlight}
                aria-labelledby="highlight-title"
              >
                <h2 id="highlight-title" className={styles.highlightTitle}>
                  {profile.overview.highlight.title}
                </h2>
                <div className={styles.highlightStats}>
                  {profile.overview.highlight.items.map((item) => (
                    <div key={item.label}>
                      <p className={item.tone === 'accent' ? styles.statAccent : styles.stat}>
                        {item.value}
                      </p>
                      <p className={styles.statLabel}>{item.label}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
