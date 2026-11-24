import { useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, ShieldAlert, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToggleSectionReviewed } from '@/api/queries';
import type { StudyProfile, StudySection } from '@/api/schemas';
import { Button, Card, Checkbox, Notice, Tooltip } from '@/components/ui';
import { References, SectionBlocks } from '@/features/study/SectionBlocks';
import { formatDate } from '@/lib/format';
import { useStudyStore } from '@/stores/studyStore';
import styles from '../Explorer.module.css';

/** One study section (SRS §6.2): text with linked chips, optional view preset, reviewed toggle. */
export function SectionView({
  profile,
  section,
  reviewedIds,
  compatible,
  incompatibleReason,
  onNavigate,
}: {
  profile: StudyProfile;
  section: StudySection;
  reviewedIds: string[];
  compatible: boolean;
  incompatibleReason: string;
  onNavigate: (id: string) => void;
}) {
  const { t } = useTranslation('study');
  const { t: tc } = useTranslation();
  const appliedPresetId = useStudyStore((s) => s.appliedPresetId);
  const tourRunning = useStudyStore((s) => Boolean(s.tour));
  const toggle = useToggleSectionReviewed();
  const preset = profile.presets.find((p) => p.id === section.viewPresetId) ?? null;
  const presetApplied = preset !== null && appliedPresetId === preset.id;
  const index = profile.sections.findIndex((s) => s.id === section.id);
  const prev = profile.sections[index - 1];
  const next = profile.sections[index + 1];
  // Local optimistic value so the checkbox flips instantly; the server cache reconciles after save.
  const [pendingReviewed, setPendingReviewed] = useState<{
    sectionId: string;
    value: boolean;
  } | null>(null);
  const reviewed =
    pendingReviewed?.sectionId === section.id
      ? pendingReviewed.value
      : reviewedIds.includes(section.id);
  const words = section.title.split(' ');
  const lastWord = words.pop();

  const setReviewed = (checked: boolean) => {
    const ids = checked
      ? [...new Set([...reviewedIds, section.id])]
      : reviewedIds.filter((id) => id !== section.id);
    setPendingReviewed({ sectionId: section.id, value: checked });
    toggle.mutate(
      { profileId: profile.id, profileVersion: profile.version, reviewedSectionIds: ids },
      { onSettled: () => setPendingReviewed(null) },
    );
  };

  const presetReason = !compatible
    ? incompatibleReason
    : tourRunning
      ? t('guide.tourRunning')
      : null;

  return (
    <Card as="article" padding="lg" className={styles.sectionCard} aria-labelledby="section-title">
      <header className={styles.sectionHead}>
        <div>
          <p className={styles.kicker}>
            {t('guide.section', { number: String(section.order).padStart(2, '0') })}
          </p>
          <h2 id="section-title" className={styles.sectionTitle}>
            <span className="pv-light">{words.join(' ')}</span> <strong>{lastWord}</strong>
          </h2>
        </div>
        {preset && (
          <Tooltip content={presetReason}>
            {(describedBy) => (
              <Button
                size="sm"
                iconLeft={presetApplied ? <Undo2 size={15} /> : <Layers size={15} />}
                aria-pressed={presetApplied}
                aria-describedby={describedBy}
                disabled={Boolean(presetReason)}
                onClick={() =>
                  presetApplied
                    ? useStudyStore.getState().revertPreset()
                    : useStudyStore.getState().applyPreset(preset)
                }
              >
                {presetApplied ? t('guide.revertPreset') : t('guide.applyPreset')}
              </Button>
            )}
          </Tooltip>
        )}
      </header>

      {section.sectionType === 'surgical_anatomy' && (
        // FR-046 / AC-13: reviewer, date, version and the educational-use notice on surgical anatomy.
        <Notice tone="shield" inset>
          <strong>{profile.educationalUseNotice}</strong>
          <br />
          {t('guide.surgicalNotice')}
        </Notice>
      )}

      {section.status === 'approved' ? (
        <SectionBlocks
          blocks={section.blocks}
          compatible={compatible}
          incompatibleReason={incompatibleReason}
        />
      ) : (
        // FR-012 / TC-07: never infer missing content.
        <p className={styles.notProvided}>
          <ShieldAlert size={16} aria-hidden="true" /> {tc('content.notProvided')}
        </p>
      )}
      <References references={section.references} />

      <footer className={styles.sectionFoot}>
        <Checkbox
          label={t('guide.markReviewed')}
          checked={reviewed}
          onChange={(e) => setReviewed(e.target.checked)}
          disabled={toggle.isPending}
        />
        <div className={styles.sectionPager}>
          {prev && (
            <Button
              size="sm"
              iconLeft={<ChevronLeft size={15} />}
              aria-label={t('guide.previous', { title: prev.title })}
              onClick={() => onNavigate(prev.id)}
            >
              {prev.title}
            </Button>
          )}
          {next && (
            <Button
              size="sm"
              variant="primary"
              iconRight={<ChevronRight size={15} />}
              aria-label={t('guide.next', { title: next.title })}
              onClick={() => onNavigate(next.id)}
            >
              {next.title}
            </Button>
          )}
        </div>
      </footer>
      {toggle.isError && (
        <p role="alert" className={styles.inlineError}>
          {t('guide.saveError')}
        </p>
      )}
      <p className={styles.reviewMeta}>
        {tc('content.reviewedBy', {
          version: profile.contentVersion,
          reviewer: profile.clinicalReviewer,
          date: formatDate(profile.reviewDate),
        })}
      </p>
    </Card>
  );
}
