import { useEffect, type ReactNode } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CircleCheck,
  Focus,
  Layers,
  Map as MapIcon,
  ScanSearch,
  ShieldAlert,
} from 'lucide-react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useWorkspaceMeta } from '@/api/queries';
import { paths } from '@/app/paths';
import { OrganIcon } from '@/components/icons/OrganIcon';
import { Brand } from '@/components/layout/AppShell';
import { useSession } from '@/features/auth/session';
import { ButtonLink, Eyebrow, ProgressBar } from '@/components/ui';
import { ReferenceBodyFigure } from './ReferenceBodyFigure';
import styles from './LandingPage.module.css';

const FEATURES = [
  { key: 'profiles', icon: <BookOpen size={17} /> },
  { key: 'tours', icon: <OrganIcon name="tour" size={17} /> },
  { key: 'presets', icon: <Focus size={17} /> },
  { key: 'isolate', icon: <Layers size={17} /> },
  { key: 'coverage', icon: <CircleCheck size={17} /> },
  { key: 'bookmarks', icon: <Bookmark size={17} /> },
] as const;

const STEPS = ['step1', 'step2', 'step3', 'step4'] as const;
const SECTIONS = [
  's01',
  's02',
  's03',
  's04',
  's05',
  's06',
  's07',
  's08',
  's09',
  's10',
  's11',
  's12',
  's13',
] as const;

function FeatureCard({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <li className={styles.featureCard}>
      <span className={styles.iconTile} aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
    </li>
  );
}

/** Public marketing page (route `/`) — mirrors the accepted "Landing Page" mockup. */
export function LandingPage() {
  const { t } = useTranslation('landing');
  const { t: tc } = useTranslation();
  const meta = useWorkspaceMeta();
  // Session-aware calls to action: signed-in users go straight back to their workspace.
  const status = useSession((st) => st.status);
  const bootstrap = useSession((st) => st.bootstrap);
  useEffect(() => {
    if (status === 'unknown') void bootstrap();
  }, [status, bootstrap]);
  const signedIn = status === 'authenticated';
  const startTo = signedIn ? paths.dashboard : paths.signUp;

  return (
    <div className={styles.page}>
      <a href="#main" className="pv-skip-link">
        {tc('skipToContent')}
      </a>

      <header className={styles.topbar}>
        <div className={`pv-container ${styles.topbarInner}`}>
          <Brand to={paths.home} />
          <nav className={styles.anchors} aria-label={t('nav.label')}>
            <a href="#features">{t('nav.features')}</a>
            <a href="#how-it-works">{t('nav.how')}</a>
            <a href="#study-guide">{t('nav.guide')}</a>
            <a href="#safety">{t('nav.safety')}</a>
          </nav>
          <div className={styles.topActions}>
            {signedIn ? (
              <ButtonLink to={paths.dashboard} size="sm" variant="primary">
                {t('nav.goToDashboard')}
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to={paths.signIn} size="sm" className={styles.signInLink}>
                  {t('nav.signIn')}
                </ButtonLink>
                <ButtonLink to={paths.signUp} size="sm" variant="primary">
                  {t('nav.createAccount')}
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" className={styles.main} tabIndex={-1}>
        {/* Hero ------------------------------------------------------------ */}
        <section className={`pv-container ${styles.hero}`} aria-labelledby="hero-title">
          <div>
            <span className={styles.badge}>
              <ScanSearch size={14} aria-hidden="true" />
              {t('hero.badge')}
            </span>
            <h1 id="hero-title" className={styles.heroTitle}>
              {t('hero.titleLine1')} <strong>{t('hero.titleLine2')}</strong>
            </h1>
            <p className={styles.heroLead}>{t('hero.lead')}</p>
            <div className={styles.heroActions}>
              <ButtonLink
                to={startTo}
                variant="primary"
                size="lg"
                iconRight={<ArrowRight size={16} />}
              >
                {t('hero.start')}
              </ButtonLink>
              <ButtonLink to={paths.explorer()} size="lg" iconLeft={<MapIcon size={16} />}>
                {t('hero.explore')}
              </ButtonLink>
            </div>
            <dl className={styles.stats} aria-label={t('stats.label')}>
              <div className={styles.stat}>
                <dt>{t('stats.sectionsLabel')}</dt>
                <dd>{t('stats.sectionsValue')}</dd>
              </div>
              <div className={styles.stat}>
                <dt>{t('stats.practiceLabel')}</dt>
                <dd>{t('stats.practiceValue')}</dd>
              </div>
              <div className={styles.stat}>
                <dt>{t('stats.webglLabel')}</dt>
                <dd>{t('stats.webglValue')}</dd>
              </div>
            </dl>
          </div>

          <div className={styles.heroVisual}>
            <div className={styles.heroCard}>
              <div className={styles.heroFrame}>
                <ReferenceBodyFigure alt={t('hero.imageAlt')} className={styles.heroFigure} />
              </div>
              {/* Illustrative overlays of the workspace UI (static marketing content). */}
              <div className={`${styles.float} ${styles.selection}`} aria-hidden="true">
                <span className={styles.floatLabel}>{t('hero.selectionLabel')}</span>
                <span className={styles.floatName}>{t('hero.selectionName')}</span>
                <span className={styles.floatMeta}>{t('hero.selectionMeta')}</span>
              </div>
              <div className={`${styles.float} ${styles.coverage}`}>
                <span className={styles.floatLabel}>{t('hero.coverageLabel')}</span>
                <span className={styles.coverageValue} aria-hidden="true">
                  {t('hero.coverageValue')} <span>{t('hero.coverageTotal')}</span>
                </span>
                <ProgressBar value={(8 / 13) * 100} label={t('hero.coverageBar')} thin />
              </div>
              <div className={`${styles.float} ${styles.isolated}`} aria-hidden="true">
                <span className={styles.isolatedIcon}>
                  <Layers size={15} />
                </span>
                <span>
                  <span className={styles.floatName}>{t('hero.isolatedTitle')}</span>
                  <span className={styles.floatMeta}>{t('hero.isolatedMeta')}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Features ------------------------------------------------------------ */}
        <section
          id="features"
          className={`pv-container ${styles.section}`}
          aria-labelledby="features-title"
        >
          <Eyebrow>{t('features.eyebrow')}</Eyebrow>
          <h2 id="features-title" className={styles.h2}>
            {t('features.titleLight')} <strong>{t('features.titleStrong')}</strong>
          </h2>
          <ul className={styles.featureGrid}>
            {FEATURES.map((f) => (
              <FeatureCard
                key={f.key}
                icon={f.icon}
                title={t(`features.${f.key}.title`)}
                body={t(`features.${f.key}.body`)}
              />
            ))}
          </ul>
        </section>

        {/* How it works ------------------------------------------------------------ */}
        <section
          id="how-it-works"
          className={`pv-container ${styles.section}`}
          aria-labelledby="how-title"
        >
          <div className={styles.howCard}>
            <div className={styles.howHeader}>
              <h2 id="how-title">
                {t('how.titleLight')} <strong>{t('how.titleStrong')}</strong>
              </h2>
              <ButtonLink to={paths.explorer()} size="sm" iconRight={<ArrowRight size={14} />}>
                {t('how.cta')}
              </ButtonLink>
            </div>
            <ol className={styles.steps}>
              {STEPS.map((step, i) => (
                <li key={step} className={styles.step}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3>{t(`how.${step}.title`)}</h3>
                  <p>{t(`how.${step}.body`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Study guide ------------------------------------------------------------ */}
        <section
          id="study-guide"
          className={`pv-container ${styles.section} ${styles.guide}`}
          aria-labelledby="guide-title"
        >
          <div>
            <Eyebrow>{t('guide.eyebrow')}</Eyebrow>
            <h2 id="guide-title" className={styles.h2}>
              {t('guide.titleLight')} <strong>{t('guide.titleStrong')}</strong>
            </h2>
            <p className={styles.guideBody}>{t('guide.body')}</p>
          </div>
          <div className={styles.chipCard}>
            <ol className={styles.chips} aria-label={t('guide.listLabel')}>
              {SECTIONS.map((s, i) => (
                <li key={s} className={styles.sectionChip}>
                  <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  {t(`guide.sections.${s}`)}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Safety (AC-13, R-05) ------------------------------------------------------------ */}
        <section
          id="safety"
          className={`pv-container ${styles.section}`}
          aria-labelledby="safety-title"
        >
          <div className={styles.banner}>
            <span className={styles.bannerIcon} aria-hidden="true">
              <ShieldAlert size={22} />
            </span>
            <div className={styles.bannerText}>
              <h2 id="safety-title">{t('safety.title')}</h2>
              <p>{t('safety.body')}</p>
            </div>
            <ButtonLink to={startTo} variant="primary">
              {t('safety.cta')}
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`pv-container ${styles.footerInner}`}>
          <span>{meta.data?.educationalUseNotice ?? tc('notice.footer')}</span>
          <nav aria-label={tc('footer.label')} className={styles.footerLinks}>
            <Link to={paths.help}>{tc('footer.help')}</Link>
            <Link to={paths.terms}>{tc('footer.terms')}</Link>
          </nav>
          <span>
            {tc('notice.contentVersion', { version: meta.data?.contentSetVersion ?? '2.1' })}
          </span>
        </div>
      </footer>
    </div>
  );
}
