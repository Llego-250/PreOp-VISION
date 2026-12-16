import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  Box,
  Focus,
  Layers as LayersIcon,
  ListOrdered,
  PanelLeft,
  PanelRight,
  Route,
  Undo2,
} from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useStructure, useStudyProfile, useProfileProgress, useTour } from '@/api/queries';
import { paths, type ExplorerView } from '@/app/paths';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  IconButton,
  Skeleton,
  segmentedClasses,
  Tooltip,
} from '@/components/ui';
import { HumanBodyViewer } from '@/features/viewer/HumanBodyViewer';
import { useModel, type ModelRef } from '@/features/viewer/useModel';
import type { HotspotLabel } from '@/features/viewer/Hotspots';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useStudyStore } from '@/stores/studyStore';
import { AnatomyInformationPanel } from './body/AnatomyInformationPanel';
import { AnatomyModulePanel } from './body/AnatomyModulePanel';
import { SystemModules } from './body/SystemModules';
import { ViewerControlBar } from './body/ViewerControlBar';
import { PanelOrDrawer } from './Drawer';
import { useExplorerUi } from './explorerUi';
import { FACETS, FACET_SECTIONS, facetOf } from './guide/facets';
import { SectionNav } from './guide/SectionNav';
import { SectionView } from './guide/SectionView';
import { StudyNotesPanel } from './guide/StudyNotesPanel';
import { LayersPanel } from './organ/LayersPanel';
import { organGroupFor } from './organ/organGroup';
import { TourBar } from './organ/TourBar';
import { useTourRunner } from './organ/useTourRunner';
import { StatusNotch } from './StatusNotch';
import { useModelCompatibility, useProfileFor } from './useStudyContext';
import styles from './Explorer.module.css';

const VIEWS: ExplorerView[] = ['body', 'organ', 'guide'];
const parseView = (v: string | null): ExplorerView =>
  VIEWS.includes(v as ExplorerView) ? (v as ExplorerView) : 'body';

/**
 * AnatomyExplorerPage (SRS §9.2): ONE workspace route whose body / organ / guide
 * views share a single mounted viewer, selection and camera (FR-001, FR-005, FR-026).
 */
export function ExplorerPage() {
  const { t } = useTranslation('explorer');
  const { t: ts } = useTranslation('study');
  const { t: tc } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const view = parseView(params.get('view'));
  const structureParam = params.get('structure');
  const profileParam = params.get('profile');
  const sectionParam = params.get('section');
  const presetParam = params.get('preset');
  const tourParam = params.get('tour');

  const selectedId = useAnatomyStore((s) => s.selectedId);
  const loadState = useAnatomyStore((s) => s.loadState);
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const isolatedGroup = useAnatomyStore((s) => s.isolatedGroup);
  const appliedPresetId = useStudyStore((s) => s.appliedPresetId);
  const tourRun = useStudyStore((s) => s.tour);
  const drawer = useExplorerUi((s) => s.drawer);
  const openDrawer = useExplorerUi((s) => s.openDrawer);
  const closeDrawer = useCallback(() => openDrawer(null), [openDrawer]);

  // Deep link: select the structure named in the URL. Later selections never change the route (FR-014).
  useEffect(() => {
    if (structureParam) useAnatomyStore.getState().setSelected(structureParam, 'url');
  }, [structureParam]);

  const selected = useStructure(selectedId);
  useEffect(() => {
    if (selected.data) useExplorerUi.getState().setActiveSystem(selected.data.systemId);
  }, [selected.data]);

  // Organ / guide views are about one study profile.
  const { profile: derived } = useProfileFor(selectedId);
  const profileId = profileParam ?? derived?.id ?? null;
  const profileQuery = useStudyProfile(view === 'body' ? null : profileId);
  const profile = profileQuery.data;
  // Study views load the profile's exact pinned model (ASSET-010). If that version is not
  // published, fall back to the latest version of the same model: the text stays readable and
  // 3D actions are disabled with a version-mismatch reason (FR-047).
  const pinnedRef: ModelRef | null = profile
    ? { modelId: profile.modelId, modelVersion: profile.modelVersion }
    : null;
  const pinned = useModel(view === 'body' ? null : pinnedRef);
  const studyModel: ModelRef | null = !profile
    ? null
    : pinned.isError
      ? { modelId: profile.modelId }
      : pinned.data
        ? pinnedRef
        : null;
  const compat = useModelCompatibility(profile);
  const incompatibleReason = tc('capability.version-mismatch', {
    expected: compat.expected,
    loaded: compat.loaded,
  });
  const organ = useStructure(profile?.structureId ?? null);
  const progress = useProfileProgress(profile?.id);
  const reviewedIds = useMemo(() => progress?.reviewedSectionIds ?? [], [progress]);
  const organGroup = profile
    ? organGroupFor(capabilities, profile.structureId, organ.data?.children.map((c) => c.id) ?? [])
    : null;

  useEffect(() => {
    if (profile) useStudyStore.getState().openProfile(profile.id, profile.version);
  }, [profile]);

  // Tours (organ view).
  const tourId = tourRun?.tourId ?? tourParam ?? profile?.tourIds[0] ?? null;
  const tour = useTour(view === 'organ' ? tourId : null).data;
  const runner = useTourRunner(tour, profile?.presets ?? [], compat.compatible);

  // One-shot deep-link actions once the model and content are ready.
  const consumed = useRef<string | null>(null);
  useEffect(() => {
    if (view !== 'organ' || loadState !== 'ready' || !profile || !compat.compatible) return;
    const key = `${profile.id}|${presetParam}|${tourParam}`;
    if (consumed.current === key) return;
    if (tourParam && !tour) return; // wait for the tour payload
    consumed.current = key;
    const study = useStudyStore.getState();
    if (tourParam && tour && !study.tour) {
      study.startTour(tour.id, tour.steps.length);
    } else if (presetParam) {
      const preset = [...profile.presets, ...(tour?.presets ?? [])].find(
        (p) => p.id === presetParam,
      );
      if (preset) study.applyPreset(preset);
    } else if (!study.tour && !study.appliedPresetId) {
      const ids = organGroup ? (capabilities?.groups[organGroup] ?? []) : [];
      if (!useAnatomyStore.getState().selectedId)
        useAnatomyStore.getState().setSelected(profile.structureId, 'system');
      if (ids.length)
        useAnatomyStore.getState().sendCamera({
          kind: 'frame',
          ids: [profile.structureId, ...(organ.data?.children.map((c) => c.id) ?? [])],
        });
    }
  }, [
    view,
    loadState,
    profile,
    presetParam,
    tourParam,
    tour,
    compat.compatible,
    organGroup,
    capabilities,
    organ.data,
  ]);

  // Leaving the organ view (or the page) ends a running tour and restores the pre-tour state (FR-042).
  useEffect(() => {
    if (view !== 'organ' && useStudyStore.getState().tour) useStudyStore.getState().exitTour();
  }, [view]);
  useEffect(
    () => () => {
      if (useStudyStore.getState().tour) useStudyStore.getState().exitTour();
      useExplorerUi.getState().openDrawer(null);
    },
    [],
  );

  const goView = (next: ExplorerView, extra: Record<string, string | null> = {}) => {
    const p = new URLSearchParams(params);
    p.set('view', next);
    p.delete('preset');
    p.delete('tour');
    for (const [k, v] of Object.entries(extra)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (next === 'body') p.delete('view');
    setParams(p);
    closeDrawer();
  };

  // One Back rule for the organ viewer and the guide (H3/H4): return to the previous in-app page;
  // after a deep link (no in-app history) go to the organ's overview instead of leaving the app.
  const goBack = () => {
    if (location.key !== 'default') navigate(-1);
    else if (profile) navigate(paths.studyOverview(profile.id));
    else goView('body');
  };

  // Guide: active section (URL → store → first unreviewed → first).
  const sections = profile?.sections ?? [];
  const activeSection =
    sections.find((s) => s.id === sectionParam) ??
    sections.find((s) => !reviewedIds.includes(s.id)) ??
    sections[0];
  useEffect(() => {
    if (activeSection) useStudyStore.getState().setActiveSection(activeSection.id);
  }, [activeSection]);
  const goSection = (id: string) => {
    const p = new URLSearchParams(params);
    p.set('section', id);
    setParams(p, { replace: true });
    closeDrawer();
    document.getElementById('main')?.scrollTo?.({ top: 0 });
  };
  const activeFacet = facetOf(activeSection?.sectionType);

  // Hotspot labels.
  const nameOf = (id: string) => capabilities?.components[id]?.displayName ?? id;
  const selectedLabel: HotspotLabel | null =
    selectedId && selected.data && capabilities?.components[selectedId]
      ? {
          id: selectedId,
          name: selected.data.name,
          detail: view === 'body' ? `${selected.data.systemName}` : undefined,
        }
      : null;
  const hotspots: HotspotLabel[] =
    view === 'organ' && profile
      ? profile.hotspotIds
          .filter((id) => capabilities?.components[id])
          .map((id) => ({ id, name: nameOf(id) }))
      : [];

  const activePresetName = profile?.presets.find((p) => p.id === appliedPresetId)?.name;
  const modelName = useAnatomyStore((s) => s.model?.displayName ?? '');
  const needsProfile = view !== 'body';

  if (needsProfile && !profileId) {
    return (
      <div className="pv-container">
        <ErrorState title={t('organ.noProfile')} />
        <div style={{ textAlign: 'center' }}>
          <Button onClick={() => goView('body')}>{t('organ.back')}</Button>
        </div>
      </div>
    );
  }
  if (needsProfile && profileQuery.isError) {
    return (
      <div className="pv-container">
        <ErrorState title={ts('notFound')} onRetry={() => void profileQuery.refetch()} />
      </div>
    );
  }

  const isolateLabel = organ.data
    ? t('organ.isolate', { name: organ.data.name.toLowerCase() })
    : t('controls.isolate');

  return (
    <div className={clsx('pv-container', styles.workspace, styles[`view-${view}`])}>
      <h1 className="visually-hidden">
        {view === 'guide' && profile
          ? ts('guide.title', { name: profile.structureName })
          : t('pageTitle')}
      </h1>

      {/* 1 — status notch (body) */}
      {view === 'body' ? (
        <div className={styles.notchArea}>
          <StatusNotch
            actions={
              <>
                <IconButton
                  className={styles.drawerToggle}
                  size="sm"
                  label={t('panels.info')}
                  icon={<PanelLeft size={16} />}
                  aria-controls="pv-info"
                  aria-expanded={drawer === 'info'}
                  onClick={() => openDrawer('info')}
                />
                <IconButton
                  className={styles.drawerToggle}
                  size="sm"
                  label={t('panels.tree')}
                  icon={<PanelRight size={16} />}
                  aria-controls="pv-tree"
                  aria-expanded={drawer === 'tree'}
                  onClick={() => openDrawer('tree')}
                />
              </>
            }
          />
        </div>
      ) : null}

      {/* 2 — header (organ / guide) */}
      {view === 'organ' ? (
        <header className={styles.viewHeader}>
          <IconButton label={tc('actions.back')} icon={<ArrowLeft size={18} />} onClick={goBack} />
          <div className={styles.viewHeading}>
            <h2 className={styles.viewTitle}>
              {profile ? (
                t('organ.title', { name: profile.structureName })
              ) : (
                <Skeleton width={180} height={26} />
              )}
            </h2>
            <p className={styles.viewSub}>
              {activePresetName
                ? t('organ.subtitlePreset', { model: modelName, preset: activePresetName })
                : t('organ.subtitle', { model: modelName })}
            </p>
          </div>
          <div className={styles.viewActions}>
            <Tooltip
              content={
                !compat.compatible
                  ? incompatibleReason
                  : !organGroup
                    ? tc('capability.no-isolation-group')
                    : null
              }
            >
              {(describedBy) => (
                <Button
                  size="sm"
                  iconLeft={<Focus size={15} />}
                  aria-pressed={Boolean(isolatedGroup)}
                  aria-describedby={describedBy}
                  disabled={!compat.compatible || !organGroup || loadState !== 'ready'}
                  onClick={() => {
                    const store = useAnatomyStore.getState();
                    if (store.isolatedGroup) store.exitIsolation();
                    else if (organGroup && store.isolate(organGroup))
                      store.sendCamera({ kind: 'frame', ids: store.visibleSet ?? [] });
                  }}
                >
                  {isolatedGroup ? t('organ.exitIsolate') : isolateLabel}
                </Button>
              )}
            </Tooltip>
            <Button
              size="sm"
              iconLeft={<Undo2 size={15} />}
              disabled={!appliedPresetId || Boolean(tourRun)}
              onClick={() => useStudyStore.getState().revertPreset()}
            >
              {t('organ.revertPreset')}
            </Button>
            <IconButton
              className={styles.drawerToggle}
              size="sm"
              label={t('organ.layers')}
              icon={<LayersIcon size={16} />}
              aria-controls="pv-layers"
              aria-expanded={drawer === 'layers'}
              onClick={() => openDrawer('layers')}
            />
          </div>
        </header>
      ) : view === 'guide' ? (
        <header className={styles.viewHeader}>
          <IconButton label={tc('actions.back')} icon={<ArrowLeft size={18} />} onClick={goBack} />
          <div className={styles.viewHeading}>
            <p className={styles.viewTitle}>
              {profile ? (
                ts('guide.title', { name: profile.structureName })
              ) : (
                <Skeleton width={220} height={26} />
              )}
            </p>
            <p className={styles.viewSub}>
              {profile
                ? ts('guide.subtitle', { reviewed: reviewedIds.length, total: sections.length })
                : null}
            </p>
          </div>
          <div className={styles.viewActions}>
            <IconButton
              className={styles.drawerToggle}
              size="sm"
              label={ts('guide.sections')}
              icon={<ListOrdered size={16} />}
              aria-controls="pv-sections"
              aria-expanded={drawer === 'sections'}
              onClick={() => openDrawer('sections')}
            />
            <div
              role="group"
              aria-label={ts('guide.facets')}
              className={clsx(segmentedClasses.group, styles.facets)}
            >
              {FACETS.map((facet) => {
                const target = sections.find((s) => FACET_SECTIONS[facet].includes(s.sectionType));
                return (
                  <button
                    key={facet}
                    type="button"
                    className={segmentedClasses.item}
                    aria-pressed={activeFacet === facet}
                    disabled={!target}
                    onClick={() => target && goSection(target.id)}
                  >
                    {ts(`guide.facet.${facet}`)}
                  </button>
                );
              })}
            </div>
          </div>
        </header>
      ) : null}

      {/* 3 — information panel (body) */}
      {view === 'body' ? (
        <PanelOrDrawer
          id="pv-info"
          open={drawer === 'info'}
          onClose={closeDrawer}
          side="left"
          label={t('info.label')}
          className={clsx(styles.panel, styles.infoArea)}
        >
          <AnatomyInformationPanel />
        </PanelOrDrawer>
      ) : null}

      {/* 4 — section navigation (guide) */}
      {view === 'guide' ? (
        <PanelOrDrawer
          id="pv-sections"
          open={drawer === 'sections'}
          onClose={closeDrawer}
          side="left"
          label={ts('guide.sections')}
          className={clsx(styles.panel, styles.navArea)}
        >
          {profile && activeSection ? (
            <SectionNav
              sections={sections}
              activeId={activeSection.id}
              reviewed={new Set(reviewedIds)}
              onSelect={goSection}
            />
          ) : (
            <Skeleton height={300} />
          )}
        </PanelOrDrawer>
      ) : null}

      {/* 5 — section content (guide) */}
      {view === 'guide' ? (
        <div className={styles.contentArea}>
          {profile && activeSection ? (
            <SectionView
              profile={profile}
              section={activeSection}
              reviewedIds={reviewedIds}
              compatible={compat.compatible}
              incompatibleReason={incompatibleReason}
              onNavigate={goSection}
            />
          ) : (
            <Card>
              <Skeleton height={320} />
            </Card>
          )}
        </div>
      ) : null}

      {/* 6 — THE viewer: same element in every view, so the model and camera persist */}
      <section
        key="viewer"
        className={clsx(styles.viewerArea, styles[`viewerArea-${view}`])}
        aria-label={t('viewer.label')}
      >
        <HumanBodyViewer
          // Body view: the default reference model. Study views: the profile's exact pinned version (ASSET-010).
          model={view === 'body' ? undefined : studyModel}
          className={styles.viewer}
          toolbar={view === 'body' ? 'top-right' : view === 'organ' ? 'left' : 'none'}
          showPanToggle={view === 'organ'}
          showHint={view === 'organ'}
          hotspots={hotspots}
          selectedLabel={view === 'guide' ? null : selectedLabel}
          label={selected.data ? `${t('viewer.label')}: ${selected.data.name}` : undefined}
        >
          {view === 'body' && <SystemModules />}
          {view === 'organ' && selected.data && (
            <div className={styles.selectedCard}>
              <p className={styles.kicker}>{t('viewer.selected')}</p>
              <p className={styles.selectedName}>{selected.data.name}</p>
              <p className={styles.selectedDesc}>{selected.data.description}</p>
            </div>
          )}
        </HumanBodyViewer>
        {view === 'body' && <ViewerControlBar />}
        {view === 'guide' && (
          <Button
            size="sm"
            className={styles.open3d}
            iconLeft={<Box size={15} />}
            onClick={() => goView('organ', { profile: profileId })}
          >
            {ts('guide.open3d')}
          </Button>
        )}
      </section>

      {/* 7 — anatomy tree (body) / layers (organ) */}
      {view === 'body' ? (
        <PanelOrDrawer
          id="pv-tree"
          open={drawer === 'tree'}
          onClose={closeDrawer}
          side="right"
          label={t('tree.label')}
          className={clsx(styles.panel, styles.sideArea)}
        >
          <AnatomyModulePanel />
        </PanelOrDrawer>
      ) : view === 'organ' ? (
        <PanelOrDrawer
          id="pv-layers"
          open={drawer === 'layers'}
          onClose={closeDrawer}
          side="right"
          label={t('organ.layers')}
          className={clsx(styles.panel, styles.sideArea)}
        >
          {profile ? (
            <LayersPanel
              layers={profile.layers}
              disabledReason={compat.compatible ? null : incompatibleReason}
              onOpenGuide={() => goView('guide', { profile: profile.id })}
            />
          ) : (
            <Skeleton height={300} />
          )}
        </PanelOrDrawer>
      ) : null}

      {/* 8 — presets (organ) */}
      {view === 'organ' ? (
        <Card padding="md" className={styles.presetsArea}>
          <div className={styles.presetsRow}>
            <div>
              <h2 className={styles.blockTitle}>{t('organ.presets')}</h2>
              <div className={styles.chipRow}>
                {(profile?.presets ?? []).map((preset) => (
                  <Chip
                    key={preset.id}
                    active={appliedPresetId === preset.id}
                    aria-pressed={appliedPresetId === preset.id}
                    disabled={!compat.compatible || Boolean(tourRun) || loadState !== 'ready'}
                    title={!compat.compatible ? incompatibleReason : undefined}
                    onClick={() =>
                      appliedPresetId === preset.id
                        ? useStudyStore.getState().revertPreset()
                        : useStudyStore.getState().applyPreset(preset)
                    }
                  >
                    {preset.name}
                  </Chip>
                ))}
              </div>
            </div>
            {tour && !runner.running && (
              <Button
                variant="primary"
                iconLeft={<Route size={16} />}
                disabled={loadState !== 'ready'}
                onClick={() => useStudyStore.getState().startTour(tour.id, tour.steps.length)}
              >
                {t('organ.startTour')}
              </Button>
            )}
          </div>
        </Card>
      ) : null}

      {/* 9 — guided tour bar (organ) */}
      {view === 'organ' && runner.running && runner.step && tour ? (
        <div className={styles.tourArea}>
          <TourBar
            step={runner.step}
            stepIndex={runner.stepIndex ?? 0}
            total={tour.steps.length}
            disabled3d={runner.disabled3d}
          />
        </div>
      ) : null}

      {/* 10 — surrounding anatomy (guide) */}
      {view === 'guide' ? (
        <Card padding="md" className={styles.surroundArea}>
          <h2 className={styles.panelTitle}>{ts('guide.surrounding')}</h2>
          {profile && profile.surroundings.length > 0 ? (
            <dl className={styles.surroundList}>
              {profile.surroundings.map((s) => (
                <div key={s.aspect}>
                  <dt>{s.aspect}</dt>
                  <dd>{s.text}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={styles.bodyText}>{tc('content.notProvided')}</p>
          )}
        </Card>
      ) : null}

      {/* 11 — private notes (guide) */}
      {view === 'guide' ? (
        <div className={styles.notesArea}>
          {profile && (
            <StudyNotesPanel
              structureId={profile.structureId}
              structureName={profile.structureName}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
