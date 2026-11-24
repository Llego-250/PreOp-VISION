import { useId } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/api/endpoints';
import type { User } from '@/api/schemas';
import { Card, SelectField, Switch } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import styles from './Settings.module.css';

type PreferenceKey =
  | 'learnerLevelPreference'
  | 'defaultViewPreference'
  | 'showCoverageInTree'
  | 'reduceMotion'
  | 'notifyContentUpdates';
type PreferencePatch = { key: PreferenceKey; value: string | boolean; label: string };

const VIEWS = ['anterior_full_body', 'posterior_full_body', 'last_studied_organ'] as const;
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

/**
 * Study preferences save immediately. The session user is updated optimistically
 * and rolled back if the API rejects the change.
 */
function usePreferenceMutation(onStatus: (message: string) => void) {
  const { t } = useTranslation('settings');
  return useMutation({
    mutationFn: ({ key, value }: PreferencePatch) => authApi.updateMe({ [key]: value }),
    onMutate: ({ key, value }) => {
      const previous = useSession.getState().user;
      if (previous) useSession.getState().setUser({ ...previous, [key]: value });
      return { previous };
    },
    onSuccess: (updated, { label }) => {
      useSession.getState().setUser(updated);
      onStatus(t('preferences.saved', { setting: label }));
    },
    onError: (_error, { label }, context) => {
      if (context?.previous) useSession.getState().setUser(context.previous);
      onStatus(t('preferences.failed', { setting: label }));
    },
  });
}

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id?: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  return (
    <div id={id} className={`${styles.toggleRow} ${id ? styles.anchorTarget : ''}`}>
      <div>
        <p id={labelId} className={styles.toggleLabel}>
          {label}
        </p>
        <p id={hintId} className={styles.toggleHint}>
          {hint}
        </p>
      </div>
      <Switch
        aria-labelledby={labelId}
        aria-describedby={hintId}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </div>
  );
}

export function PreferencesCard({
  user,
  onStatus,
}: {
  user: User;
  onStatus: (message: string) => void;
}) {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation();
  const mutation = usePreferenceMutation(onStatus);
  const change = (key: PreferenceKey, label: string) => (value: string | boolean) =>
    mutation.mutate({ key, value, label });

  const viewValue = (VIEWS as readonly string[]).includes(user.defaultViewPreference)
    ? user.defaultViewPreference
    : VIEWS[0];

  return (
    <Card
      as="section"
      id="study-preferences"
      className={styles.anchorTarget}
      aria-labelledby="settings-preferences-heading"
    >
      <h2
        id="settings-preferences-heading"
        className={styles.cardTitle}
        style={{ fontSize: 'var(--pv-text-lg)' }}
      >
        {t('preferences.heading')}
      </h2>
      <div className={styles.fieldGrid}>
        <SelectField
          label={t('preferences.learnerLevel')}
          value={user.learnerLevelPreference}
          onChange={(e) =>
            change('learnerLevelPreference', t('preferences.learnerLevel'))(e.target.value)
          }
          options={LEVELS.map((level) => ({ value: level, label: tc(`levels.${level}`) }))}
        />
        <div id="viewer" className={styles.anchorTarget}>
          <SelectField
            label={t('preferences.defaultView')}
            value={viewValue}
            onChange={(e) =>
              change('defaultViewPreference', t('preferences.defaultView'))(e.target.value)
            }
            options={VIEWS.map((view) => ({ value: view, label: t(`preferences.views.${view}`) }))}
          />
        </div>
      </div>
      <div className={styles.toggles}>
        <ToggleRow
          label={t('preferences.coverage')}
          hint={t('preferences.coverageHint')}
          checked={user.showCoverageInTree}
          onChange={(v) => change('showCoverageInTree', t('preferences.coverage'))(v)}
        />
        <ToggleRow
          label={t('preferences.reduceMotion')}
          hint={t('preferences.reduceMotionHint')}
          checked={user.reduceMotion}
          onChange={(v) => change('reduceMotion', t('preferences.reduceMotion'))(v)}
        />
        <ToggleRow
          id="notifications"
          label={t('preferences.notify')}
          hint={t('preferences.notifyHint')}
          checked={user.notifyContentUpdates}
          onChange={(v) => change('notifyContentUpdates', t('preferences.notify'))(v)}
        />
      </div>
    </Card>
  );
}
