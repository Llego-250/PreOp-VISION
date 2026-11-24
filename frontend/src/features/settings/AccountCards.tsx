import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight, Download, Globe, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/api/endpoints';
import { ErrorCode, isApiError } from '@/api/errors';
import { useNotes, useStudyProfiles, useStudyProgress } from '@/api/queries';
import { paths } from '@/app/paths';
import { Button, Card, ProgressBar, Skeleton, TextField, Tooltip } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { coveragePercent } from '@/lib/coverage';
import { formatDate } from '@/lib/format';
import { useFocusOnMount } from '@/features/bookmarks/useFocusOnMount';
import styles from './Settings.module.css';

/** Share of published organ profiles the user has started reviewing. */
export function CoverageCard() {
  const { t } = useTranslation('settings');
  const profiles = useStudyProfiles();
  const progress = useStudyProgress();

  if (profiles.isPending || progress.isPending) {
    return (
      <Card variant="dark" aria-hidden="true">
        <Skeleton width="50%" />
        <Skeleton width="40%" height={40} className={styles.coverageValue} />
        <Skeleton height={6} />
      </Card>
    );
  }

  const published = new Set((profiles.data?.results ?? []).map((p) => p.id));
  const studied = (progress.data?.results ?? []).filter(
    (p) => published.has(p.profileId) && p.reviewed > 0,
  ).length;
  const percent = coveragePercent(studied, published.size);

  return (
    <Card as="section" variant="dark" aria-labelledby="settings-coverage-heading">
      <h2 id="settings-coverage-heading" className={styles.coverageLabel}>
        {t('coverage.heading')}
      </h2>
      <p className={styles.coverageValue}>{percent}%</p>
      <p className={styles.coverageSummary}>
        {t('coverage.summary', { studied, total: published.size })}
      </p>
      <ProgressBar
        value={percent}
        label={t('coverage.bar')}
        onDark
        className={styles.coverageBar}
      />
    </Card>
  );
}

function ChangePasswordForm({
  onDone,
  onStatus,
}: {
  onDone: () => void;
  onStatus: (message: string) => void;
}) {
  const { t } = useTranslation('settings');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
    form?: string;
  }>({});

  const mutation = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword: current, newPassword: next }),
    onSuccess: () => {
      onStatus(t('security.updated'));
      onDone();
    },
    onError: (error) => {
      if (isApiError(error) && error.code === ErrorCode.INVALID_PASSWORD)
        setErrors({ current: t('security.invalidCurrent') });
      else if (isApiError(error) && error.code === ErrorCode.VALIDATION_ERROR) {
        const fields = error.fieldErrors();
        setErrors({ current: fields.currentPassword, next: fields.newPassword ?? error.message });
      } else setErrors({ form: t('errors.generic') });
    },
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (!current) found.current = t('security.invalidCurrent');
    if (next.length < 12) found.next = t('security.tooShort');
    if (next !== confirm) found.confirm = t('security.mismatch');
    setErrors(found);
    if (Object.keys(found).length === 0) mutation.mutate();
  };

  return (
    <form id="settings-password-form" className={styles.inlineForm} onSubmit={onSubmit} noValidate>
      <TextField
        label={t('security.currentPassword')}
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.current}
      />
      <TextField
        label={t('security.newPassword')}
        type="password"
        autoComplete="new-password"
        hint={t('security.newPasswordHint')}
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.next}
      />
      <TextField
        label={t('security.confirmPassword')}
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      {errors.form && (
        <p role="alert" className={styles.confirmText}>
          {errors.form}
        </p>
      )}
      <div className={styles.inlineActions}>
        <Button size="sm" onClick={onDone}>
          {t('security.cancel')}
        </Button>
        <Button size="sm" variant="primary" type="submit" disabled={mutation.isPending}>
          {t('security.submit')}
        </Button>
      </div>
    </form>
  );
}

export function SecurityCard({ onStatus }: { onStatus: (message: string) => void }) {
  const { t } = useTranslation('settings');
  const [changing, setChanging] = useState(false);

  return (
    <Card
      as="section"
      id="security"
      padding="md"
      className={styles.anchorTarget}
      aria-labelledby="settings-security-heading"
    >
      <h2 id="settings-security-heading" className={styles.cardTitle}>
        {t('security.heading')}
      </h2>
      <div className={styles.rows}>
        <button
          type="button"
          className={styles.rowButton}
          aria-expanded={changing}
          aria-controls="settings-password-form"
          onClick={() => setChanging((c) => !c)}
        >
          <Lock size={15} aria-hidden="true" /> {t('security.changePassword')}
          <ChevronRight size={15} className={styles.chevron} aria-hidden="true" />
        </button>
        {changing && <ChangePasswordForm onDone={() => setChanging(false)} onStatus={onStatus} />}
        {/* No session-listing endpoint exists yet: disabled with a visible reason instead of a decorative control. */}
        <Tooltip content={t('security.sessionsUnavailable')} className={styles.rowTooltip}>
          {(describedBy) => (
            <button
              type="button"
              className={styles.rowButton}
              aria-disabled="true"
              aria-describedby={describedBy}
              onClick={(e) => e.preventDefault()}
            >
              <Globe size={15} aria-hidden="true" /> {t('security.activeSessions')}
              <ChevronRight size={15} className={styles.chevron} aria-hidden="true" />
            </button>
          )}
        </Tooltip>
      </div>
    </Card>
  );
}

export function DataCard({ onStatus }: { onStatus: (message: string) => void }) {
  const { t } = useTranslation('settings');
  const navigate = useNavigate();
  const notes = useNotes();
  const [confirming, setConfirming] = useState(false);

  const remove = useMutation({
    mutationFn: authApi.deleteMe,
    onSuccess: () => {
      useSession.getState().clear();
      navigate(paths.home);
    },
    onError: () => onStatus(t('data.deleteFailed')),
  });

  const exportNotes = () => {
    const list = notes.data?.results ?? [];
    if (list.length === 0) {
      onStatus(t('data.exportEmpty'));
      return;
    }
    const body = [
      t('data.exportFileHeader'),
      '',
      ...list.flatMap((n) => [
        n.structureName,
        `${t('data.exportUpdated')}: ${formatDate(n.updatedAt)}`,
        '',
        n.text,
        '',
        '---',
        '',
      ]),
    ].join('\n');
    // Plain text only (FR-045): the export never contains markup.
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `preop-vision-notes-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    onStatus(t('data.exported'));
  };

  return (
    <Card
      as="section"
      id="your-data"
      padding="md"
      className={styles.anchorTarget}
      aria-labelledby="settings-data-heading"
    >
      <h2 id="settings-data-heading" className={styles.cardTitle}>
        {t('data.heading')}
      </h2>
      <p className={styles.cardText}>{t('data.privacy')}</p>
      <div className={styles.rows}>
        <button
          type="button"
          className={`${styles.rowButton} ${styles.rowCentered}`}
          onClick={exportNotes}
          aria-disabled={notes.isPending || undefined}
        >
          <Download size={15} aria-hidden="true" /> {t('data.export')}
        </button>
        {!confirming ? (
          <button
            type="button"
            className={`${styles.rowButton} ${styles.rowCentered} ${styles.rowDanger}`}
            onClick={() => setConfirming(true)}
          >
            {t('data.delete')}
          </button>
        ) : (
          <DeleteAccountConfirm
            pending={remove.isPending}
            onCancel={() => setConfirming(false)}
            onConfirm={() => remove.mutate()}
          />
        )}
      </div>
    </Card>
  );
}

function DeleteAccountConfirm({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation('settings');
  const cancelRef = useFocusOnMount<HTMLButtonElement>();
  return (
    <div className={styles.inlineForm} role="alertdialog" aria-labelledby="settings-delete-prompt">
      <p id="settings-delete-prompt" className={styles.confirmText}>
        {t('data.deletePrompt')}
      </p>
      <div className={styles.inlineActions}>
        <Button ref={cancelRef} size="sm" onClick={onCancel}>
          {t('data.deleteCancel')}
        </Button>
        <Button size="sm" variant="primary" disabled={pending} onClick={onConfirm}>
          {t('data.deleteConfirm')}
        </Button>
      </div>
    </div>
  );
}
