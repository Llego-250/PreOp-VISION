import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/api/endpoints';
import { isApiError } from '@/api/errors';
import type { User } from '@/api/schemas';
import { Avatar, Badge, Button, Card, TextField } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { initials } from '@/lib/format';
import styles from './Settings.module.css';

interface ProfileForm {
  firstName: string;
  lastName: string;
  institution: string;
}

const fromUser = (user: User): ProfileForm => ({
  firstName: user.firstName,
  lastName: user.lastName,
  institution: user.institution,
});

export function ProfileCard({
  user,
  onStatus,
}: {
  user: User;
  onStatus: (message: string) => void;
}) {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation();
  const [form, setForm] = useState<ProfileForm>(() => fromUser(user));
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileForm, string>>>({});
  const [message, setMessage] = useState('');

  const dirty =
    form.firstName !== user.firstName ||
    form.lastName !== user.lastName ||
    form.institution !== user.institution;
  const fullName = user.displayName || `${user.firstName} ${user.lastName}`;

  const save = useMutation({
    mutationFn: (input: ProfileForm) => {
      const previousFull = `${user.firstName} ${user.lastName}`.trim();
      // Keep the display name in step with the name fields unless the user customised it elsewhere.
      const syncDisplayName = !user.displayName || user.displayName === previousFull;
      return authApi.updateMe({
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        institution: input.institution.trim(),
        ...(syncDisplayName
          ? { displayName: `${input.firstName.trim()} ${input.lastName.trim()}` }
          : {}),
      });
    },
    onSuccess: (updated) => {
      useSession.getState().setUser(updated);
      setForm(fromUser(updated));
      setMessage(t('profile.saved'));
      onStatus(t('profile.saved'));
    },
    onError: (error) => {
      const fields = isApiError(error) ? error.fieldErrors() : {};
      setErrors({
        firstName: fields.firstName,
        lastName: fields.lastName,
        institution: fields.institution,
      });
      setMessage(t('errors.generic'));
      onStatus(t('errors.generic'));
    },
  });

  const update = (key: keyof ProfileForm) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setMessage('');
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!form.firstName.trim()) next.firstName = t('profile.required');
    if (!form.lastName.trim()) next.lastName = t('profile.required');
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate(form);
  };

  return (
    <Card
      as="section"
      id="profile"
      className={styles.anchorTarget}
      aria-labelledby="settings-profile-heading"
    >
      <h2 id="settings-profile-heading" className="visually-hidden">
        {t('profile.heading')}
      </h2>
      <div className={styles.identity}>
        <Avatar initials={initials(user.firstName, user.lastName)} size="lg" />
        <div>
          <p className={styles.name}>{fullName}</p>
          {user.roles.map((role) => (
            <Badge key={role}>
              {tc(`roles.${role}` as 'roles.learner', { defaultValue: role })}
            </Badge>
          ))}
        </div>
      </div>
      <form onSubmit={onSubmit} noValidate>
        <div className={styles.fieldGrid}>
          <TextField
            label={t('profile.firstName')}
            value={form.firstName}
            onChange={(e) => update('firstName')(e.target.value)}
            error={errors.firstName}
            autoComplete="given-name"
            required
          />
          <TextField
            label={t('profile.lastName')}
            value={form.lastName}
            onChange={(e) => update('lastName')(e.target.value)}
            error={errors.lastName}
            autoComplete="family-name"
            required
          />
          <TextField
            label={t('profile.email')}
            value={user.email}
            readOnly
            aria-readonly="true"
            hint={t('profile.emailHint')}
            type="email"
          />
          <TextField
            label={t('profile.institution')}
            value={form.institution}
            placeholder={t('profile.institutionPlaceholder')}
            onChange={(e) => update('institution')(e.target.value)}
            error={errors.institution}
            autoComplete="organization"
          />
        </div>
        <div className={styles.formActions}>
          {message && <span className={styles.formStatus}>{message}</span>}
          <Button
            disabled={!dirty || save.isPending}
            onClick={() => {
              setForm(fromUser(user));
              setErrors({});
              setMessage('');
            }}
          >
            {t('profile.discard')}
          </Button>
          <Button type="submit" variant="primary" disabled={!dirty || save.isPending}>
            {save.isPending ? t('profile.saving') : t('profile.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
